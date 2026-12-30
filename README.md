# Onyva

Propose activities to your group on a shared calendar, and see at a glance who is coming.

Onyva is being rebuilt from a [prototype](https://github.com/william-rosney/onyva/tree/v0-prototype) made for one family. The foundation is in place; the [v1 spec](https://github.com/william-rosney/onyva/issues/24) lists what comes next.

## Stack

Next.js 16, TypeScript, Tailwind CSS, Postgres with Drizzle, Better Auth, and next-intl for French and English. [docs/adr](docs/adr) explains the choices that are not obvious.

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
