# Onyva

A Group proposes Activities on a shared Calendar and its Members vote on whether they are coming.

## State of the repo

The code on `main` is the Supabase prototype (tag `v0-prototype`) until the foundation ticket replaces it. Treat it as evidence of past behaviour: copy from it only what still fits the v1 spec. Its hosted database no longer exists.

Delete this section in the pull request that completes the foundation ticket.

## Where to look

- [GLOSSARY.md](GLOSSARY.md): the domain vocabulary. Read it before naming anything in code, tests, tickets or UI copy, and use its terms exactly.
- [docs/adr/](docs/adr/): decisions and their reasons. Read before changing the stack, hosting, authentication, access rules or realtime. When your work contradicts an ADR, say so and stop for a decision.
- GitHub issue labelled `spec`: what v1 includes and excludes. Read it before starting a ticket.

## Rules the code cannot tell you

- **Access rules live in one server-side module.** Every read or write of Group data goes through it, and each rule has an integration test against a real Postgres that proves both the allowed and the refused case. The prototype enforced roles in the UI only; that was its worst flaw.
- **Every Group is isolated.** Scope each query by a Group the caller belongs to. A Demo Group follows the same rules as any other.
- **Times belong to the Group.** Store instants in UTC and display them in the Group's timezone, whatever the viewer's own.
- **French and English ship together.** Add UI copy in both languages in the same change. Code, comments, commits and docs are in English.
- **Mobile first.** Check each screen at 375px before desktop.

## Workflow

- Tickets are GitHub issues. Pick one labelled `ready-for-agent` with no open blocker; `ready-for-human` and `needs-info` wait for William.
- One ticket, one short branch from `main`, one pull request that closes it. William merges.
- Commits follow Conventional Commits.
- A ticket is done when each of its acceptance criteria is demonstrated and CI is green.
