import { and, eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, inject, it, vi } from "vitest";
import { ZodError } from "zod";
import { createDb } from "@/server/db/client";
import {
  activities,
  groups,
  invitations,
  members,
  sessions,
  takeoverLinks,
  users,
  verifications,
  votes,
} from "@/server/db/schema";
import {
  AccessDenied,
  addRepresentedMember,
  allowedChanges,
  allowedMemberChanges,
  allowsLeaving,
  allowsTakeoverLink,
  AlreadyMember,
  allowedVoters,
  cancelActivity,
  castVote,
  ChangeClosed,
  createGroup as startGroup,
  createInvitation,
  createTakeoverLink,
  deleteAccount,
  deleteExpiredDemos,
  deleteGroup,
  editActivity,
  followGroup,
  InvitationClosed,
  joinGroup,
  LastAdmin,
  leaveGroup,
  listActivities,
  listGroups,
  listGroupsWithoutSuccessor,
  listMembers,
  MemberGone,
  openDemoGroup,
  openInvitation,
  openTakeoverLink,
  proposeActivity,
  readActivity,
  readGroup,
  readInvitation,
  readTakeoverLink,
  removeMember,
  restoreActivity,
  revokeInvitation,
  revokeTakeoverLink,
  setRole,
  StartsInPast,
  takeOver,
  TakeoverClosed,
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
    followGroup(db, userId, groupId, {
      onChange: () => {},
      onRefused: () => {},
      onFailed: () => {},
    }),
  viewAs: (userId: string, groupId: string) => viewAs(db, userId, groupId, "member"),
  readInvitation: (userId: string, groupId: string) => readInvitation(db, userId, groupId),
  createInvitation: (userId: string, groupId: string) => createInvitation(db, userId, groupId),
  revokeInvitation: (userId: string, groupId: string) => revokeInvitation(db, userId, groupId),
  removeMember: (userId: string, groupId: string) =>
    removeMember(db, userId, groupId, other.member),
  setRole: (userId: string, groupId: string) => setRole(db, userId, groupId, other.member, "admin"),
  addRepresentedMember: (userId: string, groupId: string) =>
    addRepresentedMember(db, userId, groupId, "Rose"),
  readTakeoverLink: (userId: string, groupId: string) =>
    readTakeoverLink(db, userId, groupId, other.represented),
  createTakeoverLink: (userId: string, groupId: string) =>
    createTakeoverLink(db, userId, groupId, other.represented),
  revokeTakeoverLink: (userId: string, groupId: string) =>
    revokeTakeoverLink(db, userId, groupId, other.represented),
  leaveGroup: (userId: string, groupId: string) => leaveGroup(db, userId, groupId),
  deleteGroup: (userId: string, groupId: string) => deleteGroup(db, userId, groupId),
};

/**
 * Holds an Activity, so that a Vote stops halfway: after its first checks, before it is saved.
 * `during` runs meanwhile. Returns whether it ended before the Vote was let go.
 */
async function whileVoteWaits(
  group: typeof own,
  vote: () => Promise<void>,
  during: () => Promise<unknown>,
) {
  let voting!: Promise<PromiseSettledResult<void>[]>;
  let changing!: Promise<PromiseSettledResult<unknown>[]>;
  let endedFirst!: boolean;
  await db.transaction(async (tx) => {
    const [held] = await tx.execute<{ pid: number }>(sql`select pg_backend_pid() as pid
      from activities where id = ${group.activityId} for update`);
    voting = Promise.allSettled([vote()]);
    await vi.waitFor(async () => {
      const waiting = await db.execute(sql`select 1 from pg_stat_activity
        where ${held!.pid} = any(pg_blocking_pids(pid))`);
      expect(waiting.length).toBe(1);
    });
    changing = Promise.allSettled([during()]);
    endedFirst = await Promise.race([
      changing.then(() => true),
      new Promise<false>((resolve) => setTimeout(() => resolve(false), 300)),
    ]);
  });
  const [[voted], [changed]] = await Promise.all([voting, changing]);
  return { endedFirst, voted: voted!.status, changed: changed!.status };
}

/** Holds a Group until each change, started in this order, waits for it. Returns how they ended. */
async function afterHolding(groupId: string, changes: (() => Promise<unknown>)[]) {
  const started: Promise<PromiseSettledResult<unknown>[]>[] = [];
  await db.transaction(async (tx) => {
    await tx.execute(sql`select 1 from groups where id = ${groupId} for update`);
    for (const change of changes) {
      started.push(Promise.allSettled([change()]));
      await vi.waitFor(async () => {
        const waiting = await db.execute(sql`select 1 from pg_stat_activity
          where datname = current_database() and wait_event_type = 'Lock'`);
        expect(waiting.length).toBe(started.length);
      });
    }
  });
  return (await Promise.all(started)).flat();
}

async function contentsOf(groupId: string) {
  return {
    members: await db.select().from(members).where(eq(members.groupId, groupId)),
    activities: await db.select().from(activities).where(eq(activities.groupId, groupId)),
    votes: await db.select().from(votes).where(eq(votes.groupId, groupId)),
    invitations: await db.select().from(invitations).where(eq(invitations.groupId, groupId)),
    takeoverLinks: await db.select().from(takeoverLinks).where(eq(takeoverLinks.groupId, groupId)),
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
      endsAt: inHours(75),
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
      votes: [{ memberId: group.member, name: "Someone", answer: "maybe" }],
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

  it("may have an end, which editing changes or clears", async () => {
    const group = await createGroup();
    const args = [group.memberUser, group.groupId] as const;
    const endsAt = inHours(51);
    const { id } = await proposeActivity(db, ...args, { ...dinner, endsAt });
    expect(await readActivity(db, ...args, id)).toMatchObject({ endsAt });

    const later = inHours(100);
    await editActivity(db, ...args, id, { ...dinner, endsAt: later });
    expect(await readActivity(db, ...args, id)).toMatchObject({ endsAt: later });
    await editActivity(db, ...args, id, dinner);
    expect(await readActivity(db, ...args, id)).toMatchObject({ endsAt: null });
  });

  it("ignores an end that an older version left before the start", async () => {
    const group = await createGroup();
    const args = [group.memberUser, group.groupId] as const;
    await db
      .update(activities)
      .set({ endsAt: inHours(1) })
      .where(eq(activities.id, group.activityId));
    expect(await readActivity(db, ...args, group.activityId)).toMatchObject({ endsAt: null });
    expect(await listActivities(db, ...args)).toMatchObject([{ endsAt: null }]);
  });

  it("refuses an end that is not after the start", async () => {
    const group = await createGroup();
    const args = [group.memberUser, group.groupId] as const;
    const before = await read(group);
    for (const endsAt of [dinner.startsAt, inHours(47)]) {
      const input = { ...dinner, endsAt };
      await expect(proposeActivity(db, ...args, input)).rejects.toThrow(ZodError);
      await expect(editActivity(db, ...args, group.activityId, input)).rejects.toThrow(ZodError);
    }
    expect(await read(group)).toEqual(before);
    expect(await listActivities(db, ...args)).toHaveLength(1);
  });

  it("closes at the start, even when the end is still to come", async () => {
    const group = await createGroup();
    const args = [group.memberUser, group.groupId, group.activityId] as const;
    await editActivity(db, ...args, { ...dinner, endsAt: inHours(72) });
    await start(group);
    for (const change of Object.values(changes)) {
      await expect(change(...args)).rejects.toThrow(ChangeClosed);
    }
    const vote = { activityId: group.activityId, memberId: group.member, answer: "yes" } as const;
    await expect(castVote(db, group.memberUser, group.groupId, vote)).rejects.toThrow(VotingClosed);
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
    expect(activity?.votes).toMatchObject([{ memberId: group.member, answer: "no" }]);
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
    const [onChange, onRefused, onFailed] = [vi.fn(), vi.fn(), vi.fn()];
    const stop = await followGroup(db, userId, groupId, { onChange, onRefused, onFailed });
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

  it("refuses a Former Member as soon as they are removed", async () => {
    const group = await createGroup();
    const former = await follow(group.memberUser, group.groupId);
    await removeMember(db, group.adminUser, group.groupId, group.member);
    await vi.waitFor(() => expect(former.onRefused).toHaveBeenCalled());
    expect(former.onChange).not.toHaveBeenCalled();
    former.stop();
  });

  it("tells the others about each change of the Members", async () => {
    const group = await createGroup();
    const { adminUser, groupId } = group;
    const { onChange, stop } = await follow(group.memberUser, groupId);
    let token = "";
    const changes = {
      add: () => addRepresentedMember(db, adminUser, groupId, "Rose"),
      promote: () => setRole(db, adminUser, groupId, group.member, "admin"),
      demote: () => setRole(db, adminUser, groupId, group.member, "member"),
      link: async () => {
        await createTakeoverLink(db, adminUser, groupId, group.represented);
        ({ token } = (await readTakeoverLink(db, adminUser, groupId, group.represented))!);
      },
      takeOver: async () => takeOver(db, await createUser(), token),
      remove: () => removeMember(db, adminUser, groupId, group.represented),
    };
    for (const [name, change] of Object.entries(changes)) {
      onChange.mockClear();
      await change();
      await vi.waitFor(() => expect(onChange, name).toHaveBeenCalledTimes(1));
    }
    stop();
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
    const ends = list.flatMap(({ startsAt, endsAt }) => (endsAt ? [{ startsAt, endsAt }] : []));
    expect(ends.length).toBeGreaterThan(0);
    expect(ends.length).toBeLessThan(list.length);
    expect(ends.every(({ startsAt, endsAt }) => endsAt > startsAt)).toBe(true);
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
      takeoverLinks: [],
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

describe("removing a Member", () => {
  const remove = (group: typeof own, memberId: string, userId = group.adminUser) =>
    removeMember(db, userId, group.groupId, memberId);
  const idsIn = async (group: typeof own) =>
    (await listMembers(db, group.adminUser, group.groupId)).map(({ id }) => id).sort();

  it("ends their access at once, and takes them off the list of Members", async () => {
    const group = await createGroup();
    await remove(group, group.member);
    expect(await idsIn(group)).toEqual([group.admin, group.represented].sort());
    expect(await listGroups(db, group.memberUser)).toEqual([]);
    for (const run of Object.values(operations)) {
      await expect(run(group.memberUser, group.groupId)).rejects.toThrow(AccessDenied);
    }
  });

  it("keeps their Activities, with their name, for the Admins to manage", async () => {
    const group = await createGroup();
    await remove(group, group.member);
    const [activity] = await listActivities(db, group.adminUser, group.groupId);
    expect(activity).toMatchObject({
      id: group.activityId,
      proposedBy: { id: group.member, name: "Someone" },
    });
    await editActivity(db, group.adminUser, group.groupId, group.activityId, dinner);
    await expect(
      editActivity(db, group.memberUser, group.groupId, group.activityId, dinner),
    ).rejects.toThrow(AccessDenied);
  });

  it("deletes their upcoming Votes, and still counts the past ones", async () => {
    const group = await createGroup();
    const { id: past } = await proposeActivity(db, group.adminUser, group.groupId, dinner);
    const { id: cancelled } = await proposeActivity(db, group.adminUser, group.groupId, dinner);
    for (const activityId of [group.activityId, past, cancelled]) {
      for (const [userId, memberId] of [
        [group.memberUser, group.member],
        [group.adminUser, group.admin],
      ] as const) {
        await castVote(db, userId, group.groupId, { activityId, memberId, answer: "yes" });
      }
    }
    await cancelActivity(db, group.adminUser, group.groupId, cancelled);
    await db
      .update(activities)
      .set({ startsAt: inHours(-1) })
      .where(eq(activities.id, past));

    await remove(group, group.member);
    for (const { id, votes } of await listActivities(db, group.adminUser, group.groupId)) {
      const voters = id === past ? [group.admin, group.member] : [group.admin];
      expect(votes.map(({ memberId }) => memberId).sort()).toEqual(voters.sort());
      expect((await readActivity(db, group.adminUser, group.groupId, id)).votes).toEqual(votes);
    }
    // They keep their name there, but are nobody one could vote for or wait for.
    const { votes } = await readActivity(db, group.adminUser, group.groupId, past);
    expect(votes).toContainEqual({ memberId: group.member, name: "Someone", answer: "yes" });
    expect(await idsIn(group)).not.toContain(group.member);
  });

  it("cannot leave behind a Vote cast at the same moment", async () => {
    const group = await createGroup();
    const vote = { activityId: group.activityId, memberId: group.member, answer: "yes" } as const;
    const { changed } = await whileVoteWaits(
      group,
      () => castVote(db, group.memberUser, group.groupId, vote),
      () => remove(group, group.member),
    );
    expect(changed).toBe("fulfilled");
    expect((await contentsOf(group.groupId)).votes).toEqual([]);
  });

  it("also removes a Represented Member, whom nobody votes for any more", async () => {
    const group = await createGroup();
    await remove(group, group.represented);
    expect(await idsIn(group)).toEqual([group.admin, group.member].sort());
    await expect(
      castVote(db, group.adminUser, group.groupId, {
        activityId: group.activityId,
        memberId: group.represented,
        answer: "yes",
      }),
    ).rejects.toThrow(AccessDenied);
  });

  it("is refused to a Member", async () => {
    const group = await createGroup();
    const before = await contentsOf(group.groupId);
    for (const id of [group.member, group.admin, group.represented]) {
      await expect(remove(group, id, group.memberUser)).rejects.toThrow(AccessDenied);
    }
    expect(await contentsOf(group.groupId)).toEqual(before);
  });

  it("finds nobody in another Group, twice, or with an unknown id", async () => {
    const group = await createGroup();
    await remove(group, group.member);
    const before = [await contentsOf(group.groupId), await contentsOf(other.groupId)];
    for (const id of [other.member, group.member, crypto.randomUUID(), "not-an-id"]) {
      await expect(remove(group, id)).rejects.toThrow(MemberGone);
    }
    expect([await contentsOf(group.groupId), await contentsOf(other.groupId)]).toEqual(before);
  });

  it("is not how an Admin leaves, and never removes the last one", async () => {
    const group = await createGroup();
    await expect(remove(group, group.admin)).rejects.toThrow(LastAdmin);
    await createMember(group.groupId, { userId: await createUser(), role: "admin" });
    await expect(remove(group, group.admin)).rejects.toThrow(AccessDenied);
    expect((await readGroup(db, group.adminUser, group.groupId)).me.role).toBe("admin");
  });

  it("lets them come back to the same place with a valid Invitation, as a Member", async () => {
    const group = await createGroup();
    const userId = await createUser();
    const second = await createMember(group.groupId, { userId, role: "admin" });
    const { id } = await proposeActivity(db, userId, group.groupId, dinner);
    await createInvitation(db, group.adminUser, group.groupId);
    const { token } = (await readInvitation(db, group.adminUser, group.groupId))!;
    await remove(group, second);

    expect((await openInvitation(db, userId, token)).isMember).toBe(false);
    await Promise.all([1, 2, 3].map(() => joinGroup(db, userId, token, "Ada")));
    expect((await readGroup(db, userId, group.groupId)).me).toEqual({ id: second, role: "member" });
    const activity = await readActivity(db, userId, group.groupId, id);
    expect(activity.proposedBy).toEqual({ id: second, name: "Ada" });
    expect((await idsIn(group)).length).toBe(4);
  });
});

describe("removing an Admin", () => {
  const offer = async (group: typeof own) => {
    await createTakeoverLink(db, group.adminUser, group.groupId, group.represented);
    const link = await readTakeoverLink(db, group.adminUser, group.groupId, group.represented);
    return link!.token;
  };

  it("closes every Takeover Link of the Group, as they may have copied one", async () => {
    const [group, elsewhere] = [await createGroup(), await createGroup()];
    const [token, untouched] = [await offer(group), await offer(elsewhere)];
    await setRole(db, group.adminUser, group.groupId, group.member, "admin");
    await removeMember(db, group.adminUser, group.groupId, group.member);
    await expect(takeOver(db, group.memberUser, token)).rejects.toThrow(TakeoverClosed);
    await expect(openTakeoverLink(db, null, token)).rejects.toThrow(TakeoverClosed);
    await expect(openTakeoverLink(db, null, untouched)).resolves.toBeDefined();
    // The Admin who stays can offer the place again.
    await expect(openTakeoverLink(db, null, await offer(group))).resolves.toBeDefined();
  });

  it("is what closes them: removing a Member who is not one does not", async () => {
    const group = await createGroup();
    const token = await offer(group);
    await removeMember(db, group.adminUser, group.groupId, group.member);
    await expect(openTakeoverLink(db, null, token)).resolves.toBeDefined();
  });
});

/** Makes a started Activity, as nobody can propose one in the past, with a Vote of the Member. */
async function createPastActivity(group: typeof own) {
  const { groupId, member } = group;
  const [past] = await db
    .insert(activities)
    .values({ groupId, proposedBy: member, title: "Hike", startsAt: inHours(-2) })
    .returning({ id: activities.id });
  await db.insert(votes).values({ groupId, activityId: past!.id, memberId: member, answer: "yes" });
  return past!.id;
}

const voteOnDinner = (group: typeof own, userId: string, memberId: string) =>
  castVote(db, userId, group.groupId, { activityId: group.activityId, memberId, answer: "yes" });

describe("leaving a Group", () => {
  it("removes the upcoming Votes, and keeps the Activities and the past Votes", async () => {
    const group = await createGroup();
    const pastId = await createPastActivity(group);
    await voteOnDinner(group, group.memberUser, group.member);
    await voteOnDinner(group, group.adminUser, group.admin);

    await leaveGroup(db, group.memberUser, group.groupId);

    await expect(readGroup(db, group.memberUser, group.groupId)).rejects.toThrow(AccessDenied);
    const everyone = await listMembers(db, group.adminUser, group.groupId);
    expect(everyone.map(({ id }) => id)).not.toContain(group.member);
    const upcoming = await readActivity(db, group.adminUser, group.groupId, group.activityId);
    expect(upcoming.proposedBy).toEqual({ id: group.member, name: "Someone" });
    expect(upcoming.votes.map(({ memberId }) => memberId)).toEqual([group.admin]);
    const past = await readActivity(db, group.adminUser, group.groupId, pastId);
    expect(past.votes).toEqual([{ memberId: group.member, name: "Someone", answer: "yes" }]);
  });

  it("only concerns the Group they leave", async () => {
    const [group, elsewhere] = [await createGroup(), await createGroup()];
    await createMember(elsewhere.groupId, { userId: group.memberUser });
    await leaveGroup(db, group.memberUser, group.groupId);
    const left = await listGroups(db, group.memberUser);
    expect(left.map(({ id }) => id)).toEqual([elsewhere.groupId]);
  });

  it("is refused to the last Admin until they name a successor", async () => {
    const group = await createGroup();
    const before = await contentsOf(group.groupId);
    await expect(leaveGroup(db, group.adminUser, group.groupId)).rejects.toThrow(LastAdmin);
    expect(await contentsOf(group.groupId)).toEqual(before);

    await setRole(db, group.adminUser, group.groupId, group.member, "admin");
    await leaveGroup(db, group.adminUser, group.groupId);
    await expect(readGroup(db, group.adminUser, group.groupId)).rejects.toThrow(AccessDenied);
    await expect(leaveGroup(db, group.memberUser, group.groupId)).rejects.toThrow(LastAdmin);
  });

  it("keeps one Admin when the last two leave at the same moment", async () => {
    const group = await createGroup();
    await setRole(db, group.adminUser, group.groupId, group.member, "admin");
    const results = await Promise.allSettled(
      [group.adminUser, group.memberUser].map((userId) => leaveGroup(db, userId, group.groupId)),
    );
    expect(results.map(({ status }) => status).sort()).toEqual(["fulfilled", "rejected"]);
  });

  it("closes every Takeover Link when an Admin leaves, as they may have copied one", async () => {
    const group = await createGroup();
    await setRole(db, group.adminUser, group.groupId, group.member, "admin");
    await createTakeoverLink(db, group.adminUser, group.groupId, group.represented);
    const link = await readTakeoverLink(db, group.adminUser, group.groupId, group.represented);
    await leaveGroup(db, group.adminUser, group.groupId);
    await expect(takeOver(db, group.adminUser, link!.token)).rejects.toThrow(TakeoverClosed);
  });

  it("deletes a Demo Group, which only its visitor could reach, so they can open another", async () => {
    const userId = await createUser({ isAnonymous: true });
    const open = () =>
      openDemoGroup(
        db,
        { userId, sessionExpiresAt: inHours(24) },
        { locale: "en", timezone: "Europe/Paris" },
      );
    const { groupId } = await open();
    await leaveGroup(db, userId, groupId);
    expect(await db.$count(groups, eq(groups.id, groupId))).toBe(0);
    const next = await open();
    expect(next.groupId).not.toBe(groupId);
    await expect(readGroup(db, userId, next.groupId)).resolves.toBeDefined();
  });

  it("is offered only where the server accepts it", () => {
    const admin = { id: "a", role: "admin", canBeAdmin: true } as const;
    const second = { id: "b", role: "admin", canBeAdmin: true } as const;
    const member = { id: "c", role: "member", canBeAdmin: true } as const;
    expect(allowsLeaving(member, [admin, member])).toBe(true);
    expect(allowsLeaving(admin, [admin, member])).toBe(false);
    expect(allowsLeaving(admin, [admin, second])).toBe(true);
  });
});

describe("deleting a Group", () => {
  it("lets an Admin delete it with all it holds, and no other Group", async () => {
    const group = await createGroup();
    await voteOnDinner(group, group.memberUser, group.member);
    await createInvitation(db, group.adminUser, group.groupId);
    await createTakeoverLink(db, group.adminUser, group.groupId, group.represented);
    const before = await contentsOf(other.groupId);

    await deleteGroup(db, group.adminUser, group.groupId);

    for (const userId of [group.adminUser, group.memberUser]) {
      await expect(readGroup(db, userId, group.groupId)).rejects.toThrow(AccessDenied);
      expect(await listGroups(db, userId)).toEqual([]);
    }
    expect(Object.values(await contentsOf(group.groupId)).flat()).toEqual([]);
    expect(await contentsOf(other.groupId)).toEqual(before);
  });

  it("goes through while someone joins, who then finds the Invitation closed", async () => {
    const group = await createGroup();
    const { groupId, adminUser } = group;
    await createInvitation(db, adminUser, groupId);
    const { token } = (await readInvitation(db, adminUser, groupId))!;
    const guest = await createUser();
    const [deleted, joined] = await afterHolding(groupId, [
      () => deleteGroup(db, adminUser, groupId),
      () => joinGroup(db, guest, token, "Ada"),
    ]);
    expect(deleted!.status).toBe("fulfilled");
    expect(joined).toMatchObject({ reason: { name: "InvitationClosed" } });
  });

  it("is refused to a Member", async () => {
    const group = await createGroup();
    const before = await contentsOf(group.groupId);
    await expect(deleteGroup(db, group.memberUser, group.groupId)).rejects.toThrow(AccessDenied);
    expect(await contentsOf(group.groupId)).toEqual(before);
  });
});

describe("deleting an account", () => {
  it("erases the name and the email, and keeps the Activities and the past Votes", async () => {
    const email = `${crypto.randomUUID()}@example.com`;
    const group = await createGroup();
    const { memberUser } = group;
    await db.update(users).set({ name: "Grace", email }).where(eq(users.id, memberUser));
    await db.update(members).set({ name: "Grace" }).where(eq(members.id, group.member));
    await db.insert(sessions).values({ userId: memberUser, token: email, expiresAt: inHours(1) });
    await db
      .insert(verifications)
      .values({ identifier: `sign-in-otp-${email}`, value: "hash", expiresAt: inHours(1) });
    const pastId = await createPastActivity(group);
    await voteOnDinner(group, memberUser, group.member);

    await deleteAccount(db, memberUser);

    expect(await db.$count(users, eq(users.id, memberUser))).toBe(0);
    expect(await db.$count(sessions, eq(sessions.userId, memberUser))).toBe(0);
    expect(
      await db.$count(verifications, eq(verifications.identifier, `sign-in-otp-${email}`)),
    ).toBe(0);
    expect(JSON.stringify(await contentsOf(group.groupId))).not.toContain("Grace");
    const everyone = await listMembers(db, group.adminUser, group.groupId);
    expect(everyone.map(({ id }) => id)).not.toContain(group.member);
    const upcoming = await readActivity(db, group.adminUser, group.groupId, group.activityId);
    expect(upcoming).toMatchObject({ proposedBy: { id: group.member, name: null }, votes: [] });
    const past = await readActivity(db, group.adminUser, group.groupId, pastId);
    expect(past.votes).toEqual([{ memberId: group.member, name: null, answer: "yes" }]);
  });

  it("also erases the name left in a Group they had already left", async () => {
    const group = await createGroup();
    await leaveGroup(db, group.memberUser, group.groupId);
    const leftAt = async () =>
      (await contentsOf(group.groupId)).members.find(({ id }) => id === group.member)!.leftAt;
    const before = await leftAt();
    await deleteAccount(db, group.memberUser);
    const activity = await readActivity(db, group.adminUser, group.groupId, group.activityId);
    expect(activity.proposedBy.name).toBeNull();
    expect(await leftAt()).toEqual(before);
  });

  it("is refused to the last Admin of any Group, and then changes nothing anywhere", async () => {
    const [group, elsewhere] = [await createGroup(), await createGroup()];
    await createMember(elsewhere.groupId, { userId: group.adminUser });
    const contents = () => Promise.all([group, elsewhere].map((g) => contentsOf(g.groupId)));
    const before = await contents();
    expect(await listGroupsWithoutSuccessor(db, group.adminUser)).toEqual([
      { id: group.groupId, name: "Cousins" },
    ]);
    await expect(deleteAccount(db, group.adminUser)).rejects.toThrow(LastAdmin);
    expect(await contents()).toEqual(before);

    await setRole(db, group.adminUser, group.groupId, group.member, "admin");
    expect(await listGroupsWithoutSuccessor(db, group.adminUser)).toEqual([]);
    await deleteAccount(db, group.adminUser);
    expect(await db.$count(users, eq(users.id, group.adminUser))).toBe(0);
  });

  it("is possible once the Group is deleted", async () => {
    const group = await createGroup();
    await deleteGroup(db, group.adminUser, group.groupId);
    await expect(deleteAccount(db, group.adminUser)).resolves.toBeUndefined();
  });

  it("keeps one Admin when the last two delete their account at the same moment", async () => {
    const [group, second] = [await createGroup(), await createGroup()];
    await setRole(db, group.adminUser, group.groupId, group.member, "admin");
    // They share a second Group, which must not make them wait for each other forever.
    for (const userId of [group.adminUser, group.memberUser]) {
      await createMember(second.groupId, { userId });
    }
    const results = await Promise.allSettled(
      [group.adminUser, group.memberUser].map((userId) => deleteAccount(db, userId)),
    );
    const refused = results.filter((result) => result.status === "rejected");
    expect(refused.map(({ reason }) => (reason as Error).name)).toEqual(["LastAdmin"]);
  });

  it("never leaves behind a Group created at the same moment", async () => {
    const { groupId, memberUser } = await createGroup();
    const input = { name: "Climbers", timezone: "Europe/Paris", memberName: "Ada" };
    // The account waits for its first Group while the second is created.
    let created!: { id: string };
    const deletion = await db.transaction(async (tx) => {
      await tx.execute(sql`select 1 from groups where id = ${groupId} for update`);
      const deleting = Promise.allSettled([deleteAccount(db, memberUser)]);
      await vi.waitFor(async () => {
        const waiting = await db.execute(sql`select 1 from pg_stat_activity
          where datname = current_database() and wait_event_type = 'Lock'`);
        expect(waiting.length).toBe(1);
      });
      created = await startGroup(db, memberUser, input);
      return { deleting };
    });
    expect((await deletion.deleting)[0]!.status).toBe("rejected");
    expect((await readGroup(db, memberUser, created.id)).me.role).toBe("admin");
    await expect(readGroup(db, memberUser, groupId)).resolves.toBeDefined();
  });

  it("is refused without an account", async () => {
    const visitor = await createUser({ isAnonymous: true });
    await expect(deleteAccount(db, visitor)).rejects.toThrow(AccessDenied);
    await expect(listGroupsWithoutSuccessor(db, visitor)).rejects.toThrow(AccessDenied);
    await expect(deleteAccount(db, crypto.randomUUID())).rejects.toThrow(AccessDenied);
    expect(await db.$count(users, eq(users.id, visitor))).toBe(1);
  });
});

describe("changing the role of a Member", () => {
  const rolesIn = async (group: typeof own) =>
    new Map((await listMembers(db, group.memberUser, group.groupId)).map((m) => [m.id, m.role]));

  it("lets an Admin promote a Member, who can then demote them", async () => {
    const group = await createGroup();
    await setRole(db, group.adminUser, group.groupId, group.member, "admin");
    expect((await rolesIn(group)).get(group.member)).toBe("admin");
    await setRole(db, group.memberUser, group.groupId, group.admin, "member");
    expect((await rolesIn(group)).get(group.admin)).toBe("member");
    await expect(createInvitation(db, group.adminUser, group.groupId)).rejects.toThrow(
      AccessDenied,
    );
  });

  it("closes every Takeover Link of the Group when an Admin loses the role or gives it up", async () => {
    const group = await createGroup();
    const offer = async () => {
      await createTakeoverLink(db, group.adminUser, group.groupId, group.represented);
      return (await readTakeoverLink(db, group.adminUser, group.groupId, group.represented))!.token;
    };
    const beforePromotion = await offer();
    await setRole(db, group.adminUser, group.groupId, group.member, "admin");
    await expect(openTakeoverLink(db, null, beforePromotion)).resolves.toBeDefined();
    await setRole(db, group.adminUser, group.groupId, group.member, "member");
    await expect(openTakeoverLink(db, null, beforePromotion)).rejects.toThrow(TakeoverClosed);

    const beforeStepDown = await offer();
    await setRole(db, group.adminUser, group.groupId, group.member, "admin");
    await setRole(db, group.adminUser, group.groupId, group.admin, "member");
    await expect(openTakeoverLink(db, null, beforeStepDown)).rejects.toThrow(TakeoverClosed);
  });

  it("is refused to a Member, even for themselves", async () => {
    const group = await createGroup();
    const before = await contentsOf(group.groupId);
    const attempts = [
      [group.member, "admin"],
      [group.admin, "member"],
      [group.represented, "admin"],
    ] as const;
    for (const [id, role] of attempts) {
      await expect(setRole(db, group.memberUser, group.groupId, id, role)).rejects.toThrow(
        AccessDenied,
      );
    }
    expect(await contentsOf(group.groupId)).toEqual(before);
  });

  it("never makes an Admin of someone without an account", async () => {
    const group = await createGroup();
    const noAccount = await createMember(group.groupId);
    for (const id of [group.represented, noAccount]) {
      await expect(setRole(db, group.adminUser, group.groupId, id, "admin")).rejects.toThrow(
        AccessDenied,
      );
    }
    const visitor = await createUser({ isAnonymous: true });
    const { groupId } = await openDemoGroup(
      db,
      { userId: visitor, sessionExpiresAt: inHours(24) },
      { locale: "en", timezone: "UTC" },
    );
    const rose = (await listMembers(db, visitor, groupId)).find((m) => m.isRepresented)!;
    await expect(setRole(db, visitor, groupId, rose.id, "admin")).rejects.toThrow(AccessDenied);
  });

  it("finds nobody in another Group, once removed, or with an unknown id", async () => {
    const group = await createGroup();
    await removeMember(db, group.adminUser, group.groupId, group.member);
    const before = await contentsOf(other.groupId);
    for (const id of [other.member, group.member, crypto.randomUUID(), "not-an-id"]) {
      await expect(setRole(db, group.adminUser, group.groupId, id, "admin")).rejects.toThrow(
        MemberGone,
      );
    }
    expect(await contentsOf(other.groupId)).toEqual(before);
  });

  it("refuses to demote the last Admin, and does not count one without an account", async () => {
    const group = await createGroup();
    const demote = () => setRole(db, group.adminUser, group.groupId, group.admin, "member");
    await expect(demote()).rejects.toThrow(LastAdmin);
    await createMember(group.groupId, { role: "admin" });
    await expect(demote()).rejects.toThrow(LastAdmin);
    const former = await createMember(group.groupId, { userId: await createUser(), role: "admin" });
    await removeMember(db, group.adminUser, group.groupId, former);
    await expect(demote()).rejects.toThrow(LastAdmin);
    expect((await rolesIn(group)).get(group.admin)).toBe("admin");
    await createMember(group.groupId, { userId: await createUser(), role: "admin" });
    await demote();
    expect((await rolesIn(group)).get(group.admin)).toBe("member");
  });

  const twoAdmins = async () => {
    const group = await createGroup();
    await setRole(db, group.adminUser, group.groupId, group.member, "admin");
    return group;
  };
  const demote = (group: typeof own, userId: string, id: string) =>
    setRole(db, userId, group.groupId, id, "member");
  const remove = (group: typeof own, userId: string, id: string) =>
    removeMember(db, userId, group.groupId, id);
  const duels = {
    "demote each other": (group: typeof own) => [
      demote(group, group.adminUser, group.member),
      demote(group, group.memberUser, group.admin),
    ],
    "both step down": (group: typeof own) => [
      demote(group, group.adminUser, group.admin),
      demote(group, group.memberUser, group.member),
    ],
    "remove each other": (group: typeof own) => [
      remove(group, group.adminUser, group.member),
      remove(group, group.memberUser, group.admin),
    ],
    "remove and demote each other": (group: typeof own) => [
      remove(group, group.adminUser, group.member),
      demote(group, group.memberUser, group.admin),
    ],
  };

  it.each(Object.entries(duels))(
    "keeps exactly one of two Admins who %s at the same moment",
    async (_name, duel) => {
      for (let round = 0; round < 15; round++) {
        const group = await twoAdmins();
        const results = await Promise.allSettled(duel(group));
        expect(results.map(({ status }) => status).sort()).toEqual(["fulfilled", "rejected"]);
        const { members } = await contentsOf(group.groupId);
        const admins = members.filter(({ role, leftAt }) => role === "admin" && !leftAt);
        expect(admins.length).toBe(1);
      }
    },
  );

  it("follows the same rules in a Demo Group, where View as keeps working", async () => {
    const userId = await createUser({ isAnonymous: true });
    const { groupId } = await openDemoGroup(
      db,
      { userId, sessionExpiresAt: inHours(24) },
      { locale: "en", timezone: "UTC" },
    );
    const everyone = await listMembers(db, userId, groupId);
    const named = (name: string) => everyone.find((member) => member.name === name)!.id;
    await setRole(db, userId, groupId, named("Karim"), "admin");
    await setRole(db, userId, groupId, named("Karim"), "member");
    await setRole(db, userId, groupId, named("Léa"), "member");
    await removeMember(db, userId, groupId, named("Tom"));
    await expect(setRole(db, userId, groupId, named("You"), "member")).rejects.toThrow(LastAdmin);
    await expect(removeMember(db, userId, groupId, named("You"))).rejects.toThrow(LastAdmin);

    // It only shows another point of view, so it may leave the demo without an Admin.
    await viewAs(db, userId, groupId, "member");
    await expect(setRole(db, userId, groupId, named("Karim"), "admin")).rejects.toThrow(
      AccessDenied,
    );
    await expect(removeMember(db, userId, groupId, named("Karim"))).rejects.toThrow(AccessDenied);
    await viewAs(db, userId, groupId, "admin");
    await setRole(db, userId, groupId, named("Karim"), "admin");
  });
});

describe("offering a change of a Member", () => {
  const me = { id: "me", role: "admin", canBeAdmin: true } as const;
  const member = { id: "member", role: "member", canBeAdmin: true } as const;
  const represented = { id: "represented", role: "member", canBeAdmin: false } as const;
  const admin = { id: "admin", role: "admin", canBeAdmin: true } as const;
  const everyone = [me, member, represented];

  it("offers an Admin only what the server accepts", () => {
    expect(allowedMemberChanges(me, member, everyone)).toEqual(["promote", "remove"]);
    expect(allowedMemberChanges(me, represented, everyone)).toEqual(["remove"]);
    expect(allowedMemberChanges(me, me, everyone)).toEqual([]);
    expect(allowedMemberChanges(me, me, [...everyone, admin])).toEqual(["demote"]);
    const noAccount = { ...admin, canBeAdmin: false };
    expect(allowedMemberChanges(me, me, [...everyone, noAccount])).toEqual([]);
    expect(allowedMemberChanges(me, admin, [...everyone, admin])).toEqual(["demote", "remove"]);
  });

  it("offers a Member nothing", () => {
    for (const target of everyone) {
      expect(allowedMemberChanges({ id: "member", role: "member" }, target, everyone)).toEqual([]);
    }
  });
});

describe("adding a Represented Member", () => {
  it("takes only a name from an Admin, who can then vote for them", async () => {
    const group = await createGroup();
    const { id } = await addRepresentedMember(db, group.adminUser, group.groupId, " Rose ");
    const added = (await listMembers(db, group.memberUser, group.groupId)).find((m) => m.id === id);
    expect(added).toEqual({
      id,
      name: "Rose",
      role: "member",
      isRepresented: true,
      canBeAdmin: false,
    });
    const vote = { activityId: group.activityId, memberId: id, answer: "yes" } as const;
    await castVote(db, group.adminUser, group.groupId, vote);
  });

  it("is refused to a Member, and without a name", async () => {
    const group = await createGroup();
    const before = await contentsOf(group.groupId);
    await expect(addRepresentedMember(db, group.memberUser, group.groupId, "Rose")).rejects.toThrow(
      AccessDenied,
    );
    for (const name of [" ", "a".repeat(61)]) {
      await expect(
        addRepresentedMember(db, group.adminUser, group.groupId, name),
      ).rejects.toThrow();
    }
    expect(await contentsOf(group.groupId)).toEqual(before);
  });
});

describe("taking over the place of a Represented Member", () => {
  const manage = { readTakeoverLink, createTakeoverLink, revokeTakeoverLink };

  async function linkTo(group: typeof own, memberId = group.represented) {
    await createTakeoverLink(db, group.adminUser, group.groupId, memberId);
    return (await readTakeoverLink(db, group.adminUser, group.groupId, memberId))!;
  }
  const voteForThem = (group: typeof own, userId = group.adminUser, answer = "yes" as const) =>
    castVote(db, userId, group.groupId, {
      activityId: group.activityId,
      memberId: group.represented,
      answer,
    });

  /** The link is refused to a stranger, signed in or not, and gives them nothing. */
  async function expectClosed(token: string) {
    const stranger = await createUser();
    await expect(openTakeoverLink(db, null, token)).rejects.toThrow(TakeoverClosed);
    await expect(openTakeoverLink(db, stranger, token)).rejects.toThrow(TakeoverClosed);
    await expect(takeOver(db, stranger, token)).rejects.toThrow(TakeoverClosed);
    expect(await listGroups(db, stranger)).toEqual([]);
  }

  it("gives the place and its Votes, past and upcoming, to the person who uses the link", async () => {
    const group = await createGroup();
    const { id: past } = await proposeActivity(db, group.adminUser, group.groupId, dinner);
    await voteForThem(group);
    await castVote(db, group.adminUser, group.groupId, {
      activityId: past,
      memberId: group.represented,
      answer: "no",
    });
    await db
      .update(activities)
      .set({ startsAt: inHours(-1) })
      .where(eq(activities.id, past));
    const { token } = await linkTo(group);
    const userId = await createUser();
    const place = { groupId: group.groupId, groupName: "Cousins", memberName: "Someone" };
    expect(await openTakeoverLink(db, null, token)).toEqual({ ...place, isMember: false });
    expect(await openTakeoverLink(db, userId, token)).toEqual({ ...place, isMember: false });
    expect(await takeOver(db, userId, token)).toEqual({ groupId: group.groupId });

    expect((await readGroup(db, userId, group.groupId)).me).toEqual({
      id: group.represented,
      role: "member",
    });
    const theirs = (await listMembers(db, userId, group.groupId)).find(
      ({ id }) => id === group.represented,
    );
    expect(theirs).toMatchObject({ name: "Someone", isRepresented: false });
    const votes = new Map(
      (await listActivities(db, userId, group.groupId)).map(({ id, votes }) => [id, votes]),
    );
    expect(votes.get(group.activityId)).toMatchObject([
      { memberId: group.represented, answer: "yes" },
    ]);
    expect(votes.get(past)).toMatchObject([{ memberId: group.represented, answer: "no" }]);
  });

  it("ends the Votes of Admins for them, who now vote themselves", async () => {
    const group = await createGroup();
    await voteForThem(group);
    const { token } = await linkTo(group);
    const userId = await createUser();
    await takeOver(db, userId, token);
    await expect(voteForThem(group)).rejects.toThrow(AccessDenied);
    await expect(voteForThem(group, userId)).resolves.toBeUndefined();
  });

  it("cannot be followed by a Vote that an Admin was casting at the same moment", async () => {
    const group = await createGroup();
    const { token } = await linkTo(group);
    const userId = await createUser();
    const { endedFirst, voted, changed } = await whileVoteWaits(
      group,
      () => voteForThem(group),
      () => takeOver(db, userId, token),
    );
    expect(changed).toBe("fulfilled");
    // Either the Vote was saved first, or it was refused.
    expect(voted).toBe(endedFirst ? "rejected" : "fulfilled");
    await expect(voteForThem(group)).rejects.toThrow(AccessDenied);
  });

  it("works once, even when several people use the link at the same moment", async () => {
    for (let round = 0; round < 10; round++) {
      const group = await createGroup();
      const { token } = await linkTo(group);
      const people = await Promise.all([1, 2, 3].map(() => createUser()));
      const results = await Promise.allSettled(people.map((userId) => takeOver(db, userId, token)));
      const refusals = results.filter((result) => result.status === "rejected");
      expect(refusals.length).toBe(2);
      for (const { reason } of refusals) expect(reason).toBeInstanceOf(TakeoverClosed);
      const arrived = (await Promise.all(people.map((userId) => listGroups(db, userId)))).flat();
      expect(arrived.length).toBe(1);
      await expectClosed(token);
    }
  });

  it("is refused to someone who is already a Member, and the link stays usable", async () => {
    const group = await createGroup();
    const { token } = await linkTo(group);
    const before = await contentsOf(group.groupId);
    expect((await openTakeoverLink(db, group.memberUser, token)).isMember).toBe(true);
    for (const userId of [group.memberUser, group.adminUser]) {
      await expect(takeOver(db, userId, token)).rejects.toThrow(AlreadyMember);
    }
    expect(await contentsOf(group.groupId)).toEqual(before);
    await takeOver(db, await createUser(), token);
  });

  it("lets a Former Member of the Group come back by it", async () => {
    const group = await createGroup();
    const { token } = await linkTo(group);
    await removeMember(db, group.adminUser, group.groupId, group.member);
    expect((await openTakeoverLink(db, group.memberUser, token)).isMember).toBe(false);
    await takeOver(db, group.memberUser, token);
    expect((await readGroup(db, group.memberUser, group.groupId)).me.id).toBe(group.represented);
    expect((await listMembers(db, group.memberUser, group.groupId)).length).toBe(2);
  });

  it("gives a Former Member their Activities back, to manage from the new place", async () => {
    const group = await createGroup();
    const { id: adminsOwn } = await proposeActivity(db, group.adminUser, group.groupId, dinner);
    const { id: rose } = await addRepresentedMember(db, group.adminUser, group.groupId, "Rose");
    const { token } = await linkTo(group, rose);
    await removeMember(db, group.adminUser, group.groupId, group.member);
    await takeOver(db, group.memberUser, token);

    const read = (id: string) => readActivity(db, group.memberUser, group.groupId, id);
    expect((await read(group.activityId)).proposedBy).toEqual({ id: rose, name: "Rose" });
    await editActivity(db, group.memberUser, group.groupId, group.activityId, dinner);
    await cancelActivity(db, group.memberUser, group.groupId, group.activityId);
    expect((await read(adminsOwn)).proposedBy.id).toBe(group.admin);
    await expect(cancelActivity(db, group.memberUser, group.groupId, adminsOwn)).rejects.toThrow(
      AccessDenied,
    );
    // Nothing of the old place is left, so the account has a single name in the Group.
    expect(await db.$count(members, eq(members.userId, group.memberUser))).toBe(1);
  });

  it("counts a Former Member once on each past Activity, by the Vote of the new place", async () => {
    const group = await createGroup();
    const { id: only } = await proposeActivity(db, group.adminUser, group.groupId, dinner);
    const { id: both } = await proposeActivity(db, group.adminUser, group.groupId, dinner);
    const vote = (userId: string, activityId: string, memberId: string, answer: "yes" | "no") =>
      castVote(db, userId, group.groupId, { activityId, memberId, answer });
    await vote(group.memberUser, only, group.member, "yes");
    await vote(group.memberUser, both, group.member, "yes");
    await vote(group.adminUser, both, group.represented, "no");
    await db
      .update(activities)
      .set({ startsAt: inHours(-1) })
      .where(eq(activities.groupId, group.groupId));
    const { token } = await linkTo(group);
    await removeMember(db, group.adminUser, group.groupId, group.member);
    await takeOver(db, group.memberUser, token);

    const votesOf = async (id: string) =>
      (await readActivity(db, group.adminUser, group.groupId, id)).votes;
    expect(await votesOf(only)).toMatchObject([{ memberId: group.represented, answer: "yes" }]);
    expect(await votesOf(both)).toMatchObject([{ memberId: group.represented, answer: "no" }]);
  });

  it("is refused without an account", async () => {
    const group = await createGroup();
    const { token } = await linkTo(group);
    const before = await contentsOf(group.groupId);
    for (const caller of [await createUser({ isAnonymous: true }), crypto.randomUUID()]) {
      await expect(takeOver(db, caller, token)).rejects.toThrow(AccessDenied);
    }
    expect(await contentsOf(group.groupId)).toEqual(before);
  });

  it("gives an Admin a link that lasts 7 days, then lets them revoke it", async () => {
    const group = await createGroup();
    const read = () => readTakeoverLink(db, group.adminUser, group.groupId, group.represented);
    expect(await read()).toBeNull();
    const { token, expiresAt } = await linkTo(group);
    expect(token).toMatch(/^[\w-]{32}$/);
    expect(Math.abs(expiresAt.getTime() - inHours(7 * 24).getTime())).toBeLessThan(HOUR + 60_000);
    await revokeTakeoverLink(db, group.adminUser, group.groupId, group.represented);
    expect(await read()).toBeNull();
    await expectClosed(token);
  });

  it("refuses a link that has expired, was replaced, or never existed", async () => {
    const group = await createGroup();
    const { token: expired } = await linkTo(group);
    await db
      .update(takeoverLinks)
      .set({ expiresAt: inHours(-1) })
      .where(eq(takeoverLinks.token, expired));
    expect(
      await readTakeoverLink(db, group.adminUser, group.groupId, group.represented),
    ).toBeNull();
    await expectClosed(expired);

    const { token: replaced } = await linkTo(group);
    const { token: current } = await linkTo(group);
    await expectClosed(expired);
    await expectClosed(replaced);
    await expectClosed("unknown");
    await expect(openTakeoverLink(db, null, current)).resolves.toMatchObject({ isMember: false });
  });

  it("closes the link of a Represented Member who is removed, and not that of another", async () => {
    const group = await createGroup();
    const second = await addRepresentedMember(db, group.adminUser, group.groupId, "Rose");
    const { token } = await linkTo(group);
    const { token: untouched } = await linkTo(group, second.id);
    await removeMember(db, group.adminUser, group.groupId, group.represented);
    await expectClosed(token);
    expect((await openTakeoverLink(db, null, untouched)).memberName).toBe("Rose");
  });

  it.each(Object.entries(manage))("is not for a Member to offer (%s)", async (_name, run) => {
    const group = await createGroup();
    await linkTo(group);
    const before = await contentsOf(group.groupId);
    await expect(run(db, group.memberUser, group.groupId, group.represented)).rejects.toThrow(
      AccessDenied,
    );
    expect(await contentsOf(group.groupId)).toEqual(before);
  });

  it.each(Object.entries(manage))(
    "is only for the Represented Members of the Group (%s)",
    async (_name, run) => {
      const group = await createGroup();
      const before = [await contentsOf(group.groupId), await contentsOf(other.groupId)];
      await expect(run(db, group.adminUser, group.groupId, group.member)).rejects.toThrow(
        AccessDenied,
      );
      for (const id of [other.represented, crypto.randomUUID(), "not-an-id"]) {
        await expect(run(db, group.adminUser, group.groupId, id)).rejects.toThrow(MemberGone);
      }
      expect([await contentsOf(group.groupId), await contentsOf(other.groupId)]).toEqual(before);
    },
  );

  it("is refused in a Demo Group, even to its Admin, and a link to one opens nothing", async () => {
    const visitor = await createUser({ isAnonymous: true });
    const { groupId } = await openDemoGroup(
      db,
      { userId: visitor, sessionExpiresAt: inHours(24) },
      { locale: "en", timezone: "UTC" },
    );
    // Adding one is part of the demo. Only the link would bring somebody into it.
    const { id: memberId } = await addRepresentedMember(db, visitor, groupId, "Paul");
    for (const run of Object.values(manage)) {
      await expect(run(db, visitor, groupId, memberId)).rejects.toThrow(AccessDenied);
    }
    const token = crypto.randomUUID();
    await db.insert(takeoverLinks).values({ groupId, memberId, token, expiresAt: inHours(1) });
    await expectClosed(token);
  });

  it("is offered only where the server accepts it", () => {
    const [real, demo] = [{ expiresAt: null }, { expiresAt: inHours(1) }];
    const [represented, member] = [{ isRepresented: true }, { isRepresented: false }];
    expect(allowsTakeoverLink({ role: "admin" }, real, represented)).toBe(true);
    expect(allowsTakeoverLink({ role: "admin" }, real, member)).toBe(false);
    expect(allowsTakeoverLink({ role: "admin" }, demo, represented)).toBe(false);
    expect(allowsTakeoverLink({ role: "member" }, real, represented)).toBe(false);
  });
});

describe("the database itself", () => {
  it("refuses a Member without a name, unless their account was deleted", async () => {
    const values = { groupId: own.groupId, name: null };
    await expect(createMember(own.groupId, values)).rejects.toThrow();
    await expect(
      createMember(own.groupId, { ...values, userId: await createUser(), leftAt: new Date() }),
    ).rejects.toThrow();
  });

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
