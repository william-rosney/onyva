# Deployment

Production is two containers run by Dokploy: the app and its Postgres database.

## What a merge to `main` does

1. GitHub Actions runs the checks, builds the image and pushes it to `ghcr.io/william-rosney/onyva`, tagged with the commit SHA. The server never builds.
2. When every job has passed, `scripts/deploy.sh` gives that image to Dokploy and asks it to deploy.
3. The container applies the migrations, then starts the server. If a migration fails, the container stops before serving and Swarm puts the previous version back.
4. The job succeeds once `/api/health` answers with the new commit SHA, and fails after five minutes otherwise.

A migration runs while the previous version may still be needed. **Each migration must leave the database usable by the version before it**: add in one release, remove in a later one.

## Set it up

### Database, in Dokploy

- Postgres 17, with the image `postgres:17-alpine`: Dokploy offers a later version by default. It creates the persistent volume itself.
- No external port.
- A memory limit of 512 MB, which Dokploy expects in bytes: `536870912`.

### App, in Dokploy

- An application with the Docker provider. The first deployment sets its image.
- One replica (see [ADR 0001](adr/0001-postgres-and-better-auth-instead-of-supabase.md)) and a memory limit of 512 MB, also `536870912`.
- Update configuration: order `stop-first`, failure action `rollback`. The site is briefly unavailable during a deployment, but two app containers never run together.
- A domain with HTTPS, a Let's Encrypt certificate and container port 3000. The image has its own health check.
- The variables listed in [.env.example](../.env.example). The server refuses to start when one is invalid, and names it in the log.
  - `APP_URL` is the public address, starting with `https://`.
  - `AUTH_SECRET` is generated for production only. Changing it signs everyone out.
  - `SMTP_URL` for Resend is `smtps://resend:API_KEY@smtp.resend.com:2465`. Many hosts block ports 25 and 465.

### Check it on the live site

- **Visitor addresses.** The sign-in and demo limits count visitors by the `x-forwarded-for` header. The proxy must replace the one a visitor sends, and pass on their real address: otherwise everyone shares one limit, or anyone can avoid it.
- **Live Votes.** A Vote must appear in a second browser without a reload, which proves that the proxy does not hold the event stream back.
- **Installation.** Install Onyva on an Android phone and on an iPhone, then sign in inside the application with a code and with Google. The tests only imitate these phones.

### Deployment access

Create a Dokploy member used only for deployments, with access to this project alone and the permissions to create services and use the API. Generate the token as that member: the token of an owner controls the whole server.

In GitHub, create the environment `production` and limit it to the branch `main`. Then, in this order:

1. Merge to `main` once, so that the image exists. The `deploy` job is skipped.
2. Make the package `onyva` public in its GitHub settings, so that the server can pull it without an account.
3. Add two secrets to the environment: `DOKPLOY_TOKEN`, and `DOKPLOY_URL`, the address of Dokploy without a final slash.
4. Add two repository variables: `SITE_URL`, the same address as `APP_URL` without a final slash, and `DOKPLOY_APPLICATION_ID`, the last part of the application's page in Dokploy.
5. Re-run all the jobs of the last run on `main`. This is the first deployment.

Secrets live only in Dokploy and GitHub.

## Roll back

In GitHub Actions, open the last good run on `main` and re-run its `deploy` job alone. When GitHub no longer offers it, set the image to the SHA wanted in Dokploy and deploy.

Do this after a failed deployment too. Swarm has put the previous version back, but Dokploy still remembers the failed image and would try it again at the next deployment, such as after a change of variable.

The job only proves that the site answers with that version. When the version was already running, read the log in Dokploy as well. A rollback does not undo migrations. The rule above is what makes the previous version work.

## Back up and restore

In Dokploy, add an S3 destination outside the server, then a daily backup of the database that keeps the latest 14. The privacy page states this number: change both together. Each file is a compressed `pg_dump` archive.

Test a restore after the setup and after each major Postgres upgrade. Never test on the production database:

```bash
pnpm services
docker compose exec -T postgres createdb -U onyva restore_test
gunzip -c backup.sql.gz | docker compose exec -T postgres pg_restore -U onyva -d restore_test --no-owner --exit-on-error
docker compose exec -T postgres psql -U onyva -d restore_test -c "select count(*) from groups"
docker compose exec -T postgres dropdb -U onyva restore_test
```

The file holds personal data: delete it afterwards.

To recover production, keep the damaged database until the new one is proven:

1. Stop the app in Dokploy.
2. On the server, with `DB` as the name of the database container:

   ```bash
   docker exec "$DB" createdb -U USER onyva_restored
   gunzip -c backup.sql.gz | docker exec -i "$DB" pg_restore -U USER -d onyva_restored --no-owner --exit-on-error
   ```

3. Point `DATABASE_URL` to `onyva_restored`, start the app and check the site.
4. **Change the database name in the daily backup, then run it once.** It would otherwise keep saving the damaged database.
