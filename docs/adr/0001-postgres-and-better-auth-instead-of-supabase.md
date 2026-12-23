# Plain Postgres and Better Auth instead of Supabase

The prototype ran on hosted Supabase. V1 must run on a small, shared VPS that also hosts other applications, and self-hosted Supabase needs [at least 4 GB of RAM](https://supabase.com/docs/guides/self-hosting/docker) for itself. We use Postgres, Drizzle and Better Auth instead, so production is two containers: the Next.js app and its database.

## Considered Options

- **Self-hosted Supabase**: exceeds the memory we can give it, and brings many services to patch and back up.
- **Supabase Cloud, free plan**: pauses projects with low activity and has no automatic backups. Hosting on our own server is also a goal of the project.
- **The full stack of our app boilerplate** (Redis, BullMQ, MinIO, tRPC): solves problems this application does not have.

## Consequences

- Row Level Security no longer protects the data. Access rules move to one server-side module and are tested against a real Postgres.
- Live Votes use Postgres `LISTEN`/`NOTIFY` streamed to the browser with server-sent events. This assumes a single app container.
- Backups, upgrades and email delivery are ours to operate.
