# Onyva

A Group proposes Activities on a shared Calendar and its Members vote on whether they are coming.

## Where to look

- [GLOSSARY.md](GLOSSARY.md): the domain vocabulary. Read it before naming anything in code, tests, tickets or UI copy, and use its terms exactly.
- [docs/adr/](docs/adr/): decisions and their reasons. Read before changing the stack, hosting, authentication, access rules or realtime. When your work contradicts an ADR, say so and stop for a decision.
- [docs/deployment.md](docs/deployment.md): how production is deployed, rolled back and restored. Read it before writing a migration or changing the image.
- GitHub issue labelled `spec`: what v1 includes and excludes. Read it before starting a ticket.

## Rules the code cannot tell you

- **Access rules live in one server-side module.** Every read or write of Group data goes through it, and each rule has an integration test against a real Postgres that proves both the allowed and the refused case. The prototype enforced roles in the UI only; that was its worst flaw.
- **Every Group is isolated.** Scope each query by a Group the caller belongs to. A Demo Group follows the same rules as any other.
- **Times belong to the Group.** Store instants in UTC and display them in the Group's timezone, whatever the viewer's own.
- **French and English ship together.** Add UI copy in both languages in the same change. Code, comments, commits and docs are in English.
- **Migrations are generated.** Edit `src/server/db/schema.ts`, then run `pnpm db:generate --name <change>`. A migration already on `main` is never edited; add another.
- **Deprecated code is migrated, not silenced.** Lint rejects it and names the replacement. If you cannot migrate, say why next to the `eslint-disable`.
- **Repeated logic is shared.** At the third use, extract it to one module and migrate every existing copy in the same pull request.
- **Mobile first.** Check each screen at 375px before desktop.

## Workflow

- Tickets are GitHub issues. Pick one labelled `ready-for-agent` with no open blocker; `ready-for-human` and `needs-info` wait for William.
- One ticket, one short branch from `main`, one pull request that closes it. William merges.
- Commits follow Conventional Commits.
- Run every check listed in the README before opening a pull request.
- A ticket is done when each of its acceptance criteria is demonstrated and CI is green.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
