import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  foreignKey,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

const instant = () => timestamp({ withTimezone: true });

// --- Accounts and sessions, in the shape Better Auth expects ---

export const users = pgTable("users", {
  id: uuid().primaryKey().defaultRandom(),
  name: text().notNull(),
  email: text().notNull().unique(),
  emailVerified: boolean().notNull().default(false),
  image: text(),
  /** True for a demo visitor, who has a session but no account. */
  isAnonymous: boolean().default(false),
  createdAt: instant().notNull().defaultNow(),
  updatedAt: instant().notNull().defaultNow(),
});

export const sessions = pgTable(
  "sessions",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    token: text().notNull().unique(),
    expiresAt: instant().notNull(),
    ipAddress: text(),
    userAgent: text(),
    createdAt: instant().notNull().defaultNow(),
    updatedAt: instant().notNull().defaultNow(),
  },
  (t) => [index().on(t.userId)],
);

export const accounts = pgTable(
  "accounts",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    accountId: text().notNull(),
    providerId: text().notNull(),
    accessToken: text(),
    refreshToken: text(),
    idToken: text(),
    accessTokenExpiresAt: instant(),
    refreshTokenExpiresAt: instant(),
    scope: text(),
    password: text(),
    createdAt: instant().notNull().defaultNow(),
    updatedAt: instant().notNull().defaultNow(),
  },
  (t) => [index().on(t.userId)],
);

export const verifications = pgTable(
  "verifications",
  {
    id: uuid().primaryKey().defaultRandom(),
    identifier: text().notNull(),
    value: text().notNull(),
    expiresAt: instant().notNull(),
    createdAt: instant().notNull().defaultNow(),
    updatedAt: instant().notNull().defaultNow(),
  },
  (t) => [index().on(t.identifier)],
);

export const rateLimits = pgTable("rate_limits", {
  id: uuid().primaryKey().defaultRandom(),
  key: text().notNull().unique(),
  count: integer().notNull(),
  /** Milliseconds since the epoch. */
  lastRequest: bigint({ mode: "number" }).notNull(),
});

// --- Groups. Read and write these only through `src/server/access`. ---

export const groups = pgTable(
  "groups",
  {
    id: uuid().primaryKey().defaultRandom(),
    name: text().notNull(),
    /** IANA name, such as "Europe/Paris". Every time in the Group is displayed in it. */
    timezone: text().notNull(),
    createdAt: instant().notNull().defaultNow(),
    /** Set only on a Demo Group: the visitor it was made for. Unique, so each has at most one. */
    demoVisitorId: uuid()
      .unique()
      .references(() => users.id),
    /** Set only on a Demo Group, which nobody can reach from this instant on. */
    expiresAt: instant(),
  },
  (t) => [
    check("groups_demo_expires", sql`(${t.demoVisitorId} is null) = (${t.expiresAt} is null)`),
  ],
);

export const memberRole = pgEnum("member_role", ["admin", "member"]);

export const members = pgTable(
  "members",
  {
    id: uuid().primaryKey().defaultRandom(),
    groupId: uuid()
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    /**
     * Null for a Represented Member and for the fictional Members of a Demo Group. A Former Member
     * keeps theirs, to find the name an account left behind and the place they may come back to.
     * Deleting the account clears it.
     */
    userId: uuid().references(() => users.id),
    /** Null only on a Former Member who deleted their account: nothing may tell who they were. */
    name: text(),
    role: memberRole().notNull().default("member"),
    /** True for a Represented Member, whose Votes an Admin casts. */
    isRepresented: boolean().notNull().default(false),
    createdAt: instant().notNull().defaultNow(),
    /** Set only on a Former Member. The row stays, as their Activities point to it. */
    leftAt: instant(),
  },
  (t) => [
    unique().on(t.groupId, t.userId),
    unique().on(t.id, t.groupId),
    index().on(t.userId),
    check(
      "members_represented_no_account",
      sql`not (${t.isRepresented} and ${t.userId} is not null)`,
    ),
    check("members_represented_not_admin", sql`not (${t.isRepresented} and ${t.role} = 'admin')`),
    check(
      "members_name_kept",
      sql`${t.name} is not null or (${t.leftAt} is not null and ${t.userId} is null)`,
    ),
  ],
);

/** The one link that lets people join a Group. Replacing it or revoking it forgets the previous one. */
export const invitations = pgTable("invitations", {
  groupId: uuid()
    .primaryKey()
    .references(() => groups.id, { onDelete: "cascade" }),
  /** The secret part of the link. Kept readable, so that an Admin can copy the link again. */
  token: text().notNull().unique(),
  expiresAt: instant().notNull(),
  createdAt: instant().notNull().defaultNow(),
});

/** The Takeover Link, which gives the place of one Represented Member to whoever uses it first. */
export const takeoverLinks = pgTable(
  "takeover_links",
  {
    memberId: uuid().primaryKey(),
    groupId: uuid().notNull(),
    /** The secret part of the link. Kept readable, so that an Admin can copy the link again. */
    token: text().notNull().unique(),
    expiresAt: instant().notNull(),
    createdAt: instant().notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      columns: [t.memberId, t.groupId],
      foreignColumns: [members.id, members.groupId],
    }).onDelete("cascade"),
  ],
);

/** The drawing that stands for an Activity on the Calendar. "generic" suits anything. */
export const activityIllustration = pgEnum("activity_illustration", [
  "generic",
  "hike",
  "games",
  "meal",
  "climbing",
  "cinema",
  "museum",
  "picnic",
  "concert",
  "beach",
  "bike",
  "sport",
  "coffee",
  "party",
  "travel",
]);

export const activities = pgTable(
  "activities",
  {
    id: uuid().primaryKey().defaultRandom(),
    groupId: uuid()
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    proposedBy: uuid().notNull(),
    title: text().notNull(),
    description: text(),
    startsAt: instant().notNull(),
    /** Null when nobody said how long it lasts. */
    endsAt: instant(),
    place: text(),
    link: text(),
    /** Cost per person, in euro cents. */
    costCents: integer(),
    travelMinutes: integer(),
    illustration: activityIllustration().notNull().default("generic"),
    cancelledAt: instant(),
    createdAt: instant().notNull().defaultNow(),
  },
  (t) => [
    // The composite keys make it impossible to mix two Groups in one row.
    foreignKey({
      columns: [t.proposedBy, t.groupId],
      foreignColumns: [members.id, members.groupId],
    }),
    unique().on(t.id, t.groupId),
    index().on(t.groupId, t.startsAt),
  ],
);

export const voteAnswer = pgEnum("vote_answer", ["yes", "no", "maybe"]);

export const votes = pgTable(
  "votes",
  {
    groupId: uuid().notNull(),
    activityId: uuid().notNull(),
    memberId: uuid().notNull(),
    answer: voteAnswer().notNull(),
    updatedAt: instant().notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.activityId, t.memberId] }),
    foreignKey({
      columns: [t.activityId, t.groupId],
      foreignColumns: [activities.id, activities.groupId],
    }).onDelete("cascade"),
    foreignKey({
      columns: [t.memberId, t.groupId],
      foreignColumns: [members.id, members.groupId],
    }).onDelete("cascade"),
    index().on(t.memberId),
  ],
);
