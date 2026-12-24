import { and, eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, inject, it, vi } from "vitest";
import { createDb } from "@/server/db/client";
import {
  activities,
  groups,
  invitations,
  members,
  sessions,
  users,
  votes,
} from "@/server/db/schema";
import {
  AccessDenied,
  allowedChanges,
  allowedVoters,
  cancelActivity,
  castVote,
  ChangeClosed,
  createGroup as startGroup,
  createInvitation,
  deleteExpiredDemos,
  editActivity,
  followGroup,
  InvitationClosed,
  joinGroup,
  listActivities,
  listGroups,
  listMembers,
  openDemoGroup,
  openInvitation,
  proposeActivity,
  readActivity,
  readGroup,
  readInvitation,
  restoreActivity,
  revokeInvitation,
  StartsInPast,
  viewAs,
  VotingClosed,
} from ".";

const db = createDb(inject("databaseUrl"));
afterAll(() => db.$client.end());

const HOUR = 60 * 60 * 1000;
const inHours = (hours: number) => new Date(Date.now() + hours * HOUR);
const dinner = { title: "Dinner", startsAt: inHours(48) };

async function createUser(values: Partial<typeof users.$inferInsert> = {}) {
  const email = `${crypto.randomUUID()}@example.com`;
  const [user] = await db
    .insert(users)
    .values({ name: "Someone", email, ...values })
    .returning();
  return user!.id;
}

async function createMember(groupId: string, values: Partial<typeof members.$inferInsert> = {}) {
  const [member] = await db
    .insert(members)
    .values({ groupId, name: "Someone", ...values })
    .returning();
  return member!.id;
}

/** A Group with an Admin, a Member, a Represented Member and one Activity to come. */
async function createGroup() {
  const [group] = await db
    .insert(groups)
    .values({ name: "Cousins", timezone: "Europe/Paris" })
    .returning();
  const groupId = group!.id;
  const [adminUser, memberUser] = [await createUser(), await createUser()];
  const admin = await createMember(groupId, { userId: adminUser, role: "admin" });
  const member = await createMember(groupId, { userId: memberUser });
  const represented = await createMember(groupId, { isRepresented: true });
  const { id: activityId } = await proposeActivity(db, memberUser, groupId, dinner);
  return { groupId, adminUser, memberUser, admin, member, represented, activityId };
}

let own: Awaited<ReturnType<typeof createGroup>>;
let other: Awaited<ReturnType<typeof createGroup>>;
beforeAll(async () => {
  [own, other] = await Promise.all([createGroup(), createGroup()]);
});

const operations = {
  readGroup: (userId: string, groupId: string) => readGroup(db, userId, groupId),
  listMembers: (userId: string, groupId: string) => listMembers(db, userId, groupId),
  listActivities: (userId: string, groupId: string) => listActivities(db, userId, groupId),
  readActivity: (userId: string, groupId: string) =>
    readActivity(db, userId, groupId, other.activityId),
  proposeActivity: (userId: string, groupId: string) =>
    proposeActivity(db, userId, groupId, dinner),
  editActivity: (userId: string, groupId: string) =>
    editActivity(db, userId, groupId, other.activityId, dinner),
  cancelActivity: (userId: string, groupId: string) =>
    cancelActivity(db, userId, groupId, other.activityId),
  restoreActivity: (userId: string, groupId: string) =>
    restoreActivity(db, userId, groupId, other.activityId),
  castVote: (userId: string, groupId: string) =>
    castVote(db, userId, groupId, {
      activityId: other.activityId,
      memberId: other.member,
      answer: "yes",
    }),
  followGroup: (userId: string, groupId: string) =>
    followGroup(db, userId, groupId, { onChange: () => {}, onRefused: () => {} }),
  viewAs: (userId: string, groupId: string) => viewAs(db, userId, groupId, "member"),
  readInvitation: (userId: string, groupId: string) => readInvitation(db, userId, groupId),
  createInvitation: (userId: string, groupId: string) => createInvitation(db, userId, groupId),
  revokeInvitation: (userId: string, groupId: string) => revokeInvitation(db, userId, groupId),
};

async function contentsOf(groupId: string) {
  return {
    members: await db.select().from(members).where(eq(members.groupId, groupId)),
    activities: await db.select().from(activities).where(eq(activities.groupId, groupId)),
    votes: await db.select().from(votes).where(eq(votes.groupId, groupId)),
    invitations: await db.select().from(invitations).where(eq(invitations.groupId, groupId)),
  };
}

describe("belonging to a Group", () => {
  it.each(Object.entries(operations))("%s refuses a non-Member", async (_name, run) => {
    const before = await contentsOf(other.groupId);
    const callers = [own.adminUser, await createUser(), crypto.randomUUID()];
    for (const caller of callers) {
      await expect(run(caller, other.groupId)).rejects.toThrow(AccessDenied);
    }
    expect(await contentsOf(other.groupId)).toEqual(before);
  });

  it.each(Object.entries(operations))("%s refuses an unknown Group", async (_name, run) => {
    for (const groupId of [crypto.randomUUID(), "not-an-id"]) {
      await expect(run(own.adminUser, groupId)).rejects.toThrow(AccessDenied);
    }
  });

  it("lets a Member read their own Group, and only that one", async () => {
    expect(await readGroup(db, own.memberUser, own.groupId)).toMatchObject({
      id: own.groupId,
      timezone: "Europe/Paris",
      me: { id: own.member, role: "member" },
    });
    const memberIds = (await listMembers(db, own.memberUser, own.groupId)).map(({ id }) => id);
    expect(memberIds.sort()).toEqual([own.admin, own.member, own.represented].sort());
    const list = await listActivities(db, own.memberUser, own.groupId);
    expect(list.map(({ id }) => id)).toEqual([own.activityId]);
  });
});

describe("reading one Activity", () => {
  it("gives a Member all its details and its Votes", async () => {
    const group = await createGroup();
    const details = {
      title: "Concert",
      description: "A quartet",
      startsAt: inHours(72),
      place: "The Basement",
      link: "https://example.com/",
      costCents: 3200,
      travelMinutes: 40,
      illustration: "concert" as const,
    };
    const { id } = await proposeActivity(db, group.memberUser, group.groupId, details);
    await castVote(db, group.memberUser, group.groupId, {
      activityId: id,
      memberId: group.member,
      answer: "maybe",
    });
    expect(await readActivity(db, group.adminUser, group.groupId, id)).toEqual({
      ...details,
      id,
      cancelledAt: null,
      proposedBy: { id: group.member, name: "Someone" },
      votes: [{ memberId: group.member, answer: "maybe" }],
    });
  });

  it("refuses an Activity of another Group, and an unknown one", async () => {
    for (const id of [other.activityId, crypto.randomUUID(), "not-an-id"]) {
      await expect(readActivity(db, own.memberUser, own.groupId, id)).rejects.toThrow(AccessDenied);
    }
  });
});

describe("proposing an Activity", () => {
  it("records the caller as the one who proposes", async () => {
    const group = await createGroup();
    const { id } = await proposeActivity(db, group.adminUser, group.groupId, dinner);
    const list = await listActivities(db, group.memberUser, group.groupId);
    expect(list.find((activity) => activity.id === id)?.proposedBy.id).toBe(group.admin);
  });

  it("refuses a link that could run code", async () => {
    const input = { ...dinner, link: "javascript:alert(1)" };
    await expect(proposeActivity(db, own.memberUser, own.groupId, input)).rejects.toThrow();
  });
});

describe("managing an Activity", () => {
  const read = (group: typeof own) =>
    readActivity(db, group.adminUser, group.groupId, group.activityId);
  const start = (group: typeof own) =>
    db
      .update(activities)
      .set({ startsAt: inHours(-1) })
      .where(eq(activities.id, group.activityId));
  const changes = {
    edit: (userId: string, groupId: string, activityId: string) =>
      editActivity(db, userId, groupId, activityId, { ...dinner, title: "Late dinner" }),
    cancel: (userId: string, groupId: string, activityId: string) =>
      cancelActivity(db, userId, groupId, activityId),
    restore: (userId: string, groupId: string, activityId: string) =>
      restoreActivity(db, userId, groupId, activityId),
  };

  it.each(["memberUser", "adminUser"] as const)(
    "lets its author and an Admin edit, cancel and restore it (%s)",
    async (caller) => {
      const group = await createGroup(); // Its Activity is proposed by the Member.
      const args = [group[caller], group.groupId, group.activityId] as const;
      await changes.edit(...args);
      expect(await read(group)).toMatchObject({
        title: "Late dinner",
        proposedBy: { id: group.member },
      });
      await changes.cancel(...args);
      expect((await read(group)).cancelledAt).toBeInstanceOf(Date);
      await changes.restore(...args);
      expect((await read(group)).cancelledAt).toBeNull();
    },
  );

  it.each(Object.entries(changes))("refuses another Member (%s)", async (change, run) => {
    const group = await createGroup();
    if (change === "restore") {
      await changes.cancel(group.adminUser, group.groupId, group.activityId);
    }
    const before = await contentsOf(group.groupId);
    const stranger = await createUser();
    await createMember(group.groupId, { userId: stranger });
    await expect(run(stranger, group.groupId, group.activityId)).rejects.toThrow(AccessDenied);
    expect((await contentsOf(group.groupId)).activities).toEqual(before.activities);
  });

  it.each(Object.entries(changes))(
    "refuses an Activity of another Group, and an unknown one (%s)",
    async (_change, run) => {
      const before = await contentsOf(other.groupId);
      for (const id of [other.activityId, crypto.randomUUID(), "not-an-id"]) {
        await expect(run(own.adminUser, own.groupId, id)).rejects.toThrow(AccessDenied);
      }
      expect(await contentsOf(other.groupId)).toEqual(before);
    },
  );

  it.each(Object.entries(changes))("is over once it has started (%s)", async (change, run) => {
    const group = await createGroup();
    if (change === "restore") {
      await changes.cancel(group.adminUser, group.groupId, group.activityId);
    }
    await start(group);
    const late = run(group.adminUser, group.groupId, group.activityId);
    await expect(late).rejects.toThrow(ChangeClosed);
  });

  it("only allows restoring a Cancelled Activity, and only that one", async () => {
    const group = await createGroup();
    const args = [group.memberUser, group.groupId, group.activityId] as const;
    await expect(changes.restore(...args)).rejects.toThrow(ChangeClosed);
    await changes.cancel(...args);
    await expect(changes.edit(...args)).rejects.toThrow(ChangeClosed);
    await expect(changes.cancel(...args)).rejects.toThrow(ChangeClosed);
  });

  it("clears the details left empty, and keeps the Votes", async () => {
    const group = await createGroup();
    const args = [group.memberUser, group.groupId, group.activityId] as const;
    await editActivity(db, ...args, { ...dinner, place: "Home", costCents: 500, travelMinutes: 5 });
    await castVote(db, group.memberUser, group.groupId, {
      activityId: group.activityId,
      memberId: group.member,
      answer: "yes",
    });
    await editActivity(db, ...args, { ...dinner, startsAt: inHours(96), place: "" });
    expect(await read(group)).toMatchObject({
      place: null,
      costCents: null,
      travelMinutes: null,
      votes: [{ memberId: group.member, answer: "yes" }],
    });
  });

  it("closes the Votes when cancelled, keeps them, and opens them again when restored", async () => {
    const group = await createGroup();
    const args = [group.memberUser, group.groupId, group.activityId] as const;
    const vote = (answer: "yes" | "no") =>
      castVote(db, group.memberUser, group.groupId, {
        activityId: group.activityId,
        memberId: group.member,
        answer,
      });
    await vote("yes");
    await cancelActivity(db, ...args);
    await expect(vote("no")).rejects.toThrow(VotingClosed);
    const list = await listActivities(db, group.memberUser, group.groupId);
    expect(list).toMatchObject([{ id: group.activityId, votes: [{ answer: "yes" }] }]);
    await restoreActivity(db, ...args);
    await vote("no");
    expect((await read(group)).votes).toMatchObject([{ answer: "no" }]);
  });

  it("refuses a date in the past", async () => {
    const group = await createGroup();
    const past = { ...dinner, startsAt: inHours(-1) };
    await expect(proposeActivity(db, group.memberUser, group.groupId, past)).rejects.toThrow(
      StartsInPast,
    );
    await expect(
      editActivity(db, group.memberUser, group.groupId, group.activityId, past),
    ).rejects.toThrow(StartsInPast);
  });

  it("offers each Member only what the server accepts from them", () => {
    const activity = { proposedBy: { id: "author" }, startsAt: inHours(1), cancelledAt: null };
    const author = { id: "author", role: "member" } as const;
    expect(allowedChanges(author, activity)).toEqual(["edit", "cancel"]);
    expect(allowedChanges({ id: "x", role: "admin" }, activity)).toEqual(["edit", "cancel"]);
    expect(allowedChanges({ id: "x", role: "member" }, activity)).toEqual([]);
    expect(allowedChanges(author, { ...activity, cancelledAt: new Date() })).toEqual(["restore"]);
    expect(allowedChanges(author, { ...activity, startsAt: inHours(-1) })).toEqual([]);
  });
});

describe("voting", () => {
  const vote = (
    group: typeof own,
    userId: string,
    memberId: string,
    activityId = group.activityId,
    answer: "yes" | "no" = "yes",
  ) => castVote(db, userId, group.groupId, { activityId, memberId, answer });

  it("lets a Member vote, then change their mind", async () => {
    const group = await createGroup();
    await vote(group, group.memberUser, group.member);
    await vote(group, group.memberUser, group.member, group.activityId, "no");
    const [activity] = await listActivities(db, group.memberUser, group.groupId);
    expect(activity?.votes).toEqual([{ memberId: group.member, answer: "no" }]);
  });

  it("lets an Admin vote for a Represented Member", async () => {
    await expect(vote(own, own.adminUser, own.represented)).resolves.toBeUndefined();
  });

  it("refuses an Admin voting for a Member who has an account", async () => {
    await expect(vote(own, own.adminUser, own.member)).rejects.toThrow(AccessDenied);
  });

  it("refuses a Member voting for anyone else", async () => {
    await expect(vote(own, own.memberUser, own.represented)).rejects.toThrow(AccessDenied);
    await expect(vote(own, own.memberUser, own.admin)).rejects.toThrow(AccessDenied);
  });

  it("refuses an Activity or a Represented Member of another Group", async () => {
    const wrongActivity = vote(own, own.memberUser, own.member, other.activityId);
    await expect(wrongActivity).rejects.toThrow(AccessDenied);
    await expect(vote(own, own.adminUser, other.represented)).rejects.toThrow(AccessDenied);
  });

  it("is closed once the Activity has started or is Cancelled", async () => {
    const group = await createGroup();
    const started = await proposeActivity(db, group.memberUser, group.groupId, dinner);
    await db
      .update(activities)
      .set({ startsAt: inHours(-1) })
      .where(eq(activities.id, started.id));
    await expect(vote(group, group.memberUser, group.member, started.id)).rejects.toThrow(
      VotingClosed,
    );
    await db
      .update(activities)
      .set({ cancelledAt: new Date() })
      .where(eq(activities.id, group.activityId));
    await expect(vote(group, group.memberUser, group.member)).rejects.toThrow(VotingClosed);
  });
});

describe("offering a Vote", () => {
  const activity = { startsAt: inHours(1), cancelledAt: null };
  const [me, represented, someone] = [
    { id: "me", isRepresented: false },
    { id: "represented", isRepresented: true },
    { id: "someone", isRepresented: false },
  ];
  const everyone = [me, represented, someone];

  it("offers each Member only what the server accepts from them", () => {
    expect(allowedVoters({ id: "me", role: "member" }, activity, everyone)).toEqual([me]);
    expect(allowedVoters({ id: "me", role: "admin" }, activity, everyone)).toEqual([
      me,
      represented,
    ]);
  });

  it("offers nothing once the Activity has started or is Cancelled", () => {
    const admin = { id: "me", role: "admin" } as const;
    const started = { ...activity, startsAt: inHours(-1) };
    const cancelled = { ...activity, cancelledAt: new Date() };
    expect(allowedVoters(admin, started, everyone)).toEqual([]);
    expect(allowedVoters(admin, cancelled, everyone)).toEqual([]);
  });
});

describe("following a Group live", () => {
  /** Follows a Group, past the call that every follower gets at the start. */
  async function follow(userId: string, groupId: string) {
    const [onChange, onRefused] = [vi.fn(), vi.fn()];
    const stop = await followGroup(db, userId, groupId, { onChange, onRefused });
    await vi.waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));
    onChange.mockClear();
    return { onChange, onRefused, stop };
  }
  const vote = (group: typeof own) =>
    castVote(db, group.memberUser, group.groupId, {
      activityId: group.activityId,
      memberId: group.member,
      answer: "yes",
    });

  it("tells the Members of the Group about a Vote, and nobody else", async () => {
    const [group, elsewhere] = [await createGroup(), await createGroup()];
    const members = [
      await follow(group.adminUser, group.groupId),
      await follow(group.memberUser, group.groupId),
    ];
    const outsider = await follow(elsewhere.adminUser, elsewhere.groupId);

    await vote(group);
    for (const { onChange } of members) {
      await vi.waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));
    }
    // Signals arrive in order, so once this one is here the first would be too.
    await vote(elsewhere);
    await vi.waitFor(() => expect(outsider.onChange).toHaveBeenCalled());
    expect(outsider.onChange).toHaveBeenCalledTimes(1);
    for (const { onChange } of members) expect(onChange).toHaveBeenCalledTimes(1);
    for (const { stop } of [...members, outsider]) stop();
  });

  it("refuses someone who is no longer a Member, at the next change", async () => {
    const group = await createGroup();
    const former = await follow(group.adminUser, group.groupId);
    await db.delete(members).where(eq(members.id, group.admin));
    await vote(group);
    await vi.waitFor(() => expect(former.onRefused).toHaveBeenCalled());
    expect(former.onChange).not.toHaveBeenCalled();
    former.stop();
  });

  it("stops when asked", async () => {
    const group = await createGroup();
    const [stopped, other] = [
      await follow(group.adminUser, group.groupId),
      await follow(group.memberUser, group.groupId),
    ];
    stopped.stop();
    await vote(group);
    await vi.waitFor(() => expect(other.onChange).toHaveBeenCalled());
    expect(stopped.onChange).not.toHaveBeenCalled();
    other.stop();
  });

  it("catches up after losing its connection to the database", async () => {
    const group = await createGroup();
    const follower = await follow(group.adminUser, group.groupId);
    await db.execute(sql`select pg_terminate_backend(pid) from pg_stat_activity
      where datname = current_database() and query ilike 'listen %'`);
    await vi.waitFor(() => expect(follower.onChange).toHaveBeenCalled(), 5000);
    follower.onChange.mockClear();
    await vote(group);
    await vi.waitFor(() => expect(follower.onChange).toHaveBeenCalledTimes(1));
    follower.stop();
  });
});

describe("Demo Groups", () => {
  const options = { locale: "en", timezone: "Asia/Tokyo" } as const;

  async function openDemo(sessionExpiresAt = inHours(24)) {
    const userId = await createUser({ isAnonymous: true });
    const { groupId } = await openDemoGroup(db, { userId, sessionExpiresAt }, options);
    return { userId, groupId };
  }

  it("is prefilled around today, with the visitor as Admin", async () => {
    const { userId, groupId } = await openDemo();
    expect(await readGroup(db, userId, groupId)).toMatchObject({
      timezone: "Asia/Tokyo",
      me: { role: "admin" },
    });
    expect((await listMembers(db, userId, groupId)).length).toBeGreaterThan(3);

    const list = await listActivities(db, userId, groupId);
    const starts = list.map(({ startsAt }) => startsAt.getTime());
    expect(Math.min(...starts)).toBeLessThan(Date.now());
    expect(Math.max(...starts)).toBeGreaterThan(Date.now());
    expect(Math.max(...starts.map((s) => Math.abs(s - Date.now())))).toBeLessThan(15 * 24 * HOUR);
    expect(list.some(({ cancelledAt }) => cancelledAt)).toBe(true);
    expect(list.every(({ votes }) => votes.length > 0)).toBe(true);
  });

  it("gives one visitor one Demo Group, even when asked twice at once", async () => {
    const userId = await createUser({ isAnonymous: true });
    const visitor = { userId, sessionExpiresAt: inHours(24) };
    const opened = await Promise.all([1, 2, 3].map(() => openDemoGroup(db, visitor, options)));
    expect(new Set(opened.map(({ groupId }) => groupId)).size).toBe(1);
  });

  it("keeps two visitors apart", async () => {
    const [first, second] = [await openDemo(), await openDemo()];
    expect(first.groupId).not.toBe(second.groupId);
    for (const run of Object.values(operations)) {
      await expect(run(first.userId, second.groupId)).rejects.toThrow(AccessDenied);
      await expect(run(second.userId, first.groupId)).rejects.toThrow(AccessDenied);
    }
  });

  it("is refused to someone with an account", async () => {
    const visitor = { userId: await createUser(), sessionExpiresAt: inHours(24) };
    await expect(openDemoGroup(db, visitor, options)).rejects.toThrow(AccessDenied);
  });

  it("is refused to its own visitor once expired, even before it is deleted", async () => {
    const { userId, groupId } = await openDemo(inHours(-1));
    for (const run of Object.values(operations)) {
      await expect(run(userId, groupId)).rejects.toThrow(AccessDenied);
    }
  });

  it("lets its visitor change role, which changes what the server allows", async () => {
    const { userId, groupId } = await openDemo();
    const list = await listActivities(db, userId, groupId);
    const picnic = list.find(({ title }) => title === "Picnic by the water")!; // Karim's.
    const everyone = await listMembers(db, userId, groupId);
    const represented = everyone.find(({ isRepresented }) => isRepresented)!;
    const manage = async () => {
      await editActivity(db, userId, groupId, picnic.id, dinner);
      await cancelActivity(db, userId, groupId, picnic.id);
      await restoreActivity(db, userId, groupId, picnic.id);
    };
    const voteForRepresented = () =>
      castVote(db, userId, groupId, {
        activityId: picnic.id,
        memberId: represented.id,
        answer: "yes",
      });

    await viewAs(db, userId, groupId, "member");
    expect((await readGroup(db, userId, groupId)).me.role).toBe("member");
    const before = await contentsOf(groupId);
    await expect(manage()).rejects.toThrow(AccessDenied);
    await expect(voteForRepresented()).rejects.toThrow(AccessDenied);
    expect(await contentsOf(groupId)).toEqual(before);

    await viewAs(db, userId, groupId, "admin");
    await expect(manage()).resolves.toBeUndefined();
    await expect(voteForRepresented()).resolves.toBeUndefined();
  });

  it("changes the role of its visitor only", async () => {
    const { userId, groupId } = await openDemo();
    const rolesOfOthers = async () =>
      (await contentsOf(groupId)).members
        .filter((member) => member.userId !== userId)
        .map(({ id, role }) => [id, role])
        .sort();
    const before = await rolesOfOthers();
    await viewAs(db, userId, groupId, "member");
    expect(await rolesOfOthers()).toEqual(before);
  });

  it("is the only kind of Group where someone can change role this way", async () => {
    const group = await createGroup();
    const before = await contentsOf(group.groupId);
    for (const userId of [group.adminUser, group.memberUser]) {
      for (const role of ["admin", "member"] as const) {
        await expect(viewAs(db, userId, group.groupId, role)).rejects.toThrow(AccessDenied);
      }
    }
    expect(await contentsOf(group.groupId)).toEqual(before);

    // Nor can a Member of a Demo Group who is not its visitor.
    const { groupId } = await openDemo();
    const guest = await createUser();
    await createMember(groupId, { userId: guest });
    await expect(viewAs(db, guest, groupId, "admin")).rejects.toThrow(AccessDenied);
  });

  it("is deleted after 24 hours with its session, and nothing else is", async () => {
    const [old, recent] = [await openDemo(), await openDemo()];
    const oldAccount = await createUser({ createdAt: inHours(-48) });
    for (const { userId } of [old, recent]) {
      const token = crypto.randomUUID();
      await db.insert(sessions).values({ userId, token, expiresAt: inHours(24) });
    }
    await db
      .update(users)
      .set({ createdAt: inHours(-24.1) })
      .where(eq(users.id, old.userId));
    await db
      .update(users)
      .set({ createdAt: inHours(-23.9) })
      .where(eq(users.id, recent.userId));

    expect(await deleteExpiredDemos(db)).toBe(1);

    const left = (table: typeof sessions | typeof members, userId: string) =>
      db.$count(table, eq(table.userId, userId));
    expect(await db.$count(users, eq(users.id, old.userId))).toBe(0);
    expect(await left(sessions, old.userId)).toBe(0);
    expect(await db.$count(groups, eq(groups.id, old.groupId))).toBe(0);
    expect(await contentsOf(old.groupId)).toEqual({
      members: [],
      activities: [],
      votes: [],
      invitations: [],
    });

    expect(await left(sessions, recent.userId)).toBe(1);
    expect((await listActivities(db, recent.userId, recent.groupId)).length).toBeGreaterThan(0);
    expect(await db.$count(users, eq(users.id, oldAccount))).toBe(1);
  });
});

describe("creating a Group", () => {
  const input = { name: "Climbers", timezone: "America/New_York", memberName: "Ada" };

  it("makes the caller its only Member, as Admin, in the chosen timezone", async () => {
    const userId = await createUser();
    const { id } = await startGroup(db, userId, input);
    expect(await readGroup(db, userId, id)).toMatchObject({
      name: "Climbers",
      timezone: "America/New_York",
      expiresAt: null,
      me: { role: "admin" },
    });
    expect(await listMembers(db, userId, id)).toMatchObject([{ name: "Ada", role: "admin" }]);
  });

  it("is refused without an account", async () => {
    const count = await db.$count(groups, eq(groups.name, "Refused"));
    for (const caller of [await createUser({ isAnonymous: true }), crypto.randomUUID()]) {
      await expect(startGroup(db, caller, { ...input, name: "Refused" })).rejects.toThrow(
        AccessDenied,
      );
    }
    expect(await db.$count(groups, eq(groups.name, "Refused"))).toBe(count);
  });

  it("refuses an empty name and an unknown timezone", async () => {
    const userId = await createUser();
    for (const wrong of [{ name: " " }, { memberName: "" }, { timezone: "Europe/Atlantis" }]) {
      await expect(startGroup(db, userId, { ...input, ...wrong })).rejects.toThrow();
    }
    expect(await listGroups(db, userId)).toEqual([]);
  });
});

describe("listing one's Groups", () => {
  it("gives each person theirs only, with their role", async () => {
    const [first, second] = [await createGroup(), await createGroup()];
    await createMember(second.groupId, { userId: first.adminUser });
    const list = await listGroups(db, first.adminUser);
    expect(new Map(list.map(({ id, role }) => [id, role]))).toEqual(
      new Map([
        [first.groupId, "admin"],
        [second.groupId, "member"],
      ]),
    );
    expect(await listGroups(db, await createUser())).toEqual([]);
  });

  it("is refused without an account", async () => {
    const visitor = await createUser({ isAnonymous: true });
    await expect(listGroups(db, visitor)).rejects.toThrow(AccessDenied);
  });
});

describe("inviting", () => {
  const manage = { readInvitation, createInvitation, revokeInvitation };

  async function invite(group: typeof own) {
    await createInvitation(db, group.adminUser, group.groupId);
    return (await readInvitation(db, group.adminUser, group.groupId))!;
  }
  const expire = (groupId: string) =>
    db
      .update(invitations)
      .set({ expiresAt: inHours(-1) })
      .where(eq(invitations.groupId, groupId));

  /** The link is refused to a stranger, signed in or not, and lets nobody in. */
  async function expectClosed(token: string) {
    const stranger = await createUser();
    await expect(openInvitation(db, null, token)).rejects.toThrow(InvitationClosed);
    await expect(openInvitation(db, stranger, token)).rejects.toThrow(InvitationClosed);
    await expect(joinGroup(db, stranger, token, "Ada")).rejects.toThrow(InvitationClosed);
    expect(await listGroups(db, stranger)).toEqual([]);
  }

  it("gives an Admin a link that lasts 7 days, then lets them revoke it", async () => {
    const group = await createGroup();
    expect(await readInvitation(db, group.adminUser, group.groupId)).toBeNull();
    const { token, expiresAt } = await invite(group);
    expect(token).toMatch(/^[\w-]{32}$/);
    expect(Math.abs(expiresAt.getTime() - inHours(7 * 24).getTime())).toBeLessThan(HOUR + 60_000);
    await revokeInvitation(db, group.adminUser, group.groupId);
    expect(await readInvitation(db, group.adminUser, group.groupId)).toBeNull();
    await expectClosed(token);
  });

  it.each(Object.entries(manage))("is refused to a Member (%s)", async (_name, run) => {
    const group = await createGroup();
    await invite(group);
    const before = await contentsOf(group.groupId);
    await expect(run(db, group.memberUser, group.groupId)).rejects.toThrow(AccessDenied);
    expect(await contentsOf(group.groupId)).toEqual(before);
  });

  it("is refused in a Demo Group, even to its Admin, and a link to one opens nothing", async () => {
    const userId = await createUser({ isAnonymous: true });
    const visitor = { userId, sessionExpiresAt: inHours(24) };
    const { groupId } = await openDemoGroup(db, visitor, { locale: "en", timezone: "UTC" });
    for (const run of Object.values(manage)) {
      await expect(run(db, userId, groupId)).rejects.toThrow(AccessDenied);
    }
    expect((await contentsOf(groupId)).invitations).toEqual([]);

    const token = crypto.randomUUID();
    await db.insert(invitations).values({ groupId, token, expiresAt: inHours(1) });
    await expectClosed(token);
  });

  it("lets several people join with the same link, as Members", async () => {
    const group = await createGroup();
    const { token } = await invite(group);
    for (const name of ["Ada", "Grace"]) {
      const userId = await createUser();
      expect(await openInvitation(db, null, token)).toEqual({
        groupId: group.groupId,
        groupName: "Cousins",
        isMember: false,
      });
      expect(await joinGroup(db, userId, token, ` ${name} `)).toEqual({ groupId: group.groupId });
      expect((await readGroup(db, userId, group.groupId)).me.role).toBe("member");
      expect((await openInvitation(db, userId, token)).isMember).toBe(true);
    }
    const names = (await listMembers(db, group.adminUser, group.groupId)).map(({ name }) => name);
    expect(names).toEqual(expect.arrayContaining(["Ada", "Grace"]));
  });

  it("changes nothing for someone who is already a Member, even when asked twice at once", async () => {
    const group = await createGroup();
    const { token } = await invite(group);
    const before = await contentsOf(group.groupId);
    await joinGroup(db, group.adminUser, token, "Another name");
    expect(await contentsOf(group.groupId)).toEqual(before);

    const userId = await createUser();
    await Promise.all([1, 2, 3].map(() => joinGroup(db, userId, token, "Ada")));
    expect(await db.$count(members, eq(members.userId, userId))).toBe(1);
  });

  it("refuses to join without an account, or without a name", async () => {
    const group = await createGroup();
    const { token } = await invite(group);
    const before = await contentsOf(group.groupId);
    const visitor = await createUser({ isAnonymous: true });
    await expect(joinGroup(db, visitor, token, "Ada")).rejects.toThrow(AccessDenied);
    await expect(joinGroup(db, await createUser(), token, " ")).rejects.toThrow();
    expect(await contentsOf(group.groupId)).toEqual(before);
  });

  it("refuses a link that has expired, was replaced, or never existed", async () => {
    const group = await createGroup();
    const { token: expired } = await invite(group);
    await expire(group.groupId);
    expect(await readInvitation(db, group.adminUser, group.groupId)).toBeNull();
    await expectClosed(expired);

    const { token: replaced } = await invite(group);
    const { token: current } = await invite(group);
    await expectClosed(expired);
    await expectClosed(replaced);
    await expectClosed("unknown");
    await expect(openInvitation(db, null, current)).resolves.toMatchObject({ isMember: false });
  });
});

describe("the database itself", () => {
  it("refuses a Vote that mixes two Groups", async () => {
    const mixed = db.insert(votes).values({
      groupId: own.groupId,
      activityId: other.activityId,
      memberId: own.member,
      answer: "yes",
    });
    await expect(mixed).rejects.toThrow();
    const found = and(eq(votes.activityId, other.activityId), eq(votes.memberId, own.member));
    expect(await db.$count(votes, found)).toBe(0);
  });
});
