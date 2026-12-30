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

- Postgres 17 with a persistent volume, no external port, and a memory limit of 512 MB.

### App, in Dokploy

- An application with the Docker provider. The first deployment sets its image.
- One replica (see [ADR 0001](adr/0001-postgres-and-better-auth-instead-of-supabase.md)) and a memory limit of 512 MB.
- Update configuration: order `stop-first`, failure action `rollback`. The site is briefly unavailable during a deployment, but two app containers never run together.
- A domain with HTTPS, a Let's Encrypt certificate and container port 3000. The image has its own health check.
- The variables listed in [.env.example](../.env.example). The server refuses to start when one is invalid, and names it in the log.
  - `APP_URL` is the public address, starting with `https://`.
  - `AUTH_SECRET` is generated for production only. Changing it signs everyone out.
  - `SMTP_URL` for Resend is `smtps://resend:API_KEY@smtp.resend.com:2465`. Many hosts block ports 25 and 465.

### Deployment access

Create a Dokploy member used only for deployments, with access to this project alone and the permissions to create services and use the API. Generate the token as that member: the token of an owner controls the whole server.

In GitHub, create the environment `production`, limit it to the branch `main`, and add the secret `DOKPLOY_TOKEN` to it. Then add these repository variables. Deployments are skipped until `DOKPLOY_APPLICATION_ID` exists, so add it last:

| Variable                 | Value                                       |
| ------------------------ | ------------------------------------------- |
| `DOKPLOY_URL`            | Address of Dokploy, without a final slash   |
| `SITE_URL`               | Same as `APP_URL`, without a final slash    |
| `DOKPLOY_APPLICATION_ID` | Last part of the application's Dokploy page |

After the first image is pushed, make the package public in its GitHub settings, so that the server can pull it without an account.

Secrets live only in Dokploy and GitHub.

## Roll back

In GitHub Actions, open the last good run on `main` and re-run its `deploy` job alone. When GitHub no longer offers it, set the image to the SHA wanted in Dokploy and deploy.

This does not undo migrations. The rule above is what makes the previous version work.

## Back up and restore

In Dokploy, add an S3 destination outside the server, then a daily backup of the database with a number of backups to keep. Each file is a compressed `pg_dump` archive.

Test a restore after the setup and after each major Postgres upgrade. Never test on the production database:

```bash
pnpm services
docker compose exec -T postgres createdb -U onyva restore_test
gunzip -c backup.sql.gz | docker compose exec -T postgres pg_restore -U onyva -d restore_test --no-owner --exit-on-error
docker compose exec -T postgres psql -U onyva -d restore_test -c "select count(*) from groups"
docker compose exec -T postgres dropdb -U onyva restore_test
```

The file holds personal data: delete it afterwards.

To recover production, stop the app, restore into a new empty database, check it, then point `DATABASE_URL` to it and start the app. The damaged database stays available until the new one is proven.
