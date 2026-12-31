# Onyva

Propose activities to your group on a shared calendar, and see at a glance who is coming.

**[Try the demo](https://onyva.wrosney.com/en)**: no account needed. You get a private group, already filled, and can switch between the point of view of an admin and of a member.

[![The home page: "Shall we go together?", a button to try the demo, and an example activity](docs/images/home.webp)](https://onyva.wrosney.com/en)

<p>
  <img src="docs/images/calendar.webp" width="49%" alt="The calendar on a phone: one poster per activity, with the number of people coming">
  <img src="docs/images/activity.webp" width="49%" alt="An activity on a phone: its place and cost, the vote buttons, and who is coming">
</p>

- **Propose** an activity: it is on the group's calendar at once.
- **Vote** yes, no or maybe: everyone sees it live.
- **Include everyone**: an admin votes for people who have no account.
- French and English, mobile first, installable on a phone.

It is the rebuild of a [prototype](https://github.com/william-rosney/onyva/tree/v0-prototype) made for one family. The [v1 spec](https://github.com/william-rosney/onyva/issues/24) lists what it includes and what it leaves out.

## Architecture

Production is two containers on a small shared server: the application and its database.

```mermaid
flowchart LR
  browser[Browser]
  subgraph app [Next.js container]
    pages[Pages and Server Actions]
    live[Live endpoint]
    auth[Better Auth]
    access[Access rules<br>src/server/access]
  end
  db[(Postgres)]
  browser -- reads and changes --> pages --> access --> db
  browser -- signs in --> auth --> db
  db -. NOTIFY .-> access
  access -.-> live
  live -. server-sent events .-> browser
```

Next.js 16, TypeScript, Tailwind CSS, Postgres with Drizzle, Better Auth, and next-intl for the two languages.

## Main decisions

- **One module holds every access rule.** All group data is read and written through [src/server/access](src/server/access). Each rule is tested against a real Postgres, for the allowed and the refused case.
- **Plain Postgres instead of Supabase.** Self-hosted Supabase needs more memory than the server can give. The cost: access rules and backups are ours to look after. See [ADR 0001](docs/adr/0001-postgres-and-better-auth-instead-of-supabase.md).
- **Live votes without another service.** Postgres `NOTIFY` tells the application that the votes or members of a group changed. The message holds only the group's id: each browser reads the group again, under the usual rules. This assumes a single application container.
- **A private demo for each visitor.** It goes through the same access rules as any other group. Only inviting people is disabled, and it is deleted after 24 hours.
- **Times belong to the group.** They are stored in UTC and shown in the group's timezone, wherever each person is.

## Run it locally

You need Node.js 22 or later, pnpm and Docker.

```bash
pnpm install
cp .env.example .env
pnpm services     # Postgres, and Mailpit to read outgoing emails on http://localhost:8026
pnpm db:migrate
pnpm dev          # http://localhost:3000
```

To sign in, use any email address and read the code in Mailpit. Google appears once its two variables are set, as described in `.env.example`.

## Check it

```bash
pnpm format:check && pnpm lint && pnpm typecheck
pnpm test               # unit tests
pnpm test:integration   # against a temporary database, needs `pnpm services`
pnpm build && pnpm test:e2e
```

The browser tests need Chromium once: `pnpm exec playwright install chromium`.

`scripts/check-image.sh` checks the production image, once built with `docker build -t onyva .`: `scripts/check-image.sh onyva`.

GitHub Actions runs all of these on every pull request.

## Deploy it

Merging to `main` deploys. [docs/deployment.md](docs/deployment.md) explains the setup, the rollback and the backups.

## Contribute

[AGENTS.md](AGENTS.md) holds the working rules, for people and coding agents alike. [GLOSSARY.md](GLOSSARY.md) defines the words used in the code.
