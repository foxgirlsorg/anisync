<div align="center">

<img src="src/app/icon.svg" width="120" alt="AniSync logo" />

<h1>ANISYNC</h1>

**Keeps your MyAnimeList, AniList, Shikimori and AniLiberty lists in sync.**

[![Next.js](https://img.shields.io/badge/Next.js-16-de6161?style=flat-square&logo=nextdotjs&logoColor=white)](package.json)
[![React](https://img.shields.io/badge/React-19-de6161?style=flat-square&logo=react&logoColor=white)](package.json)
[![Docker](https://img.shields.io/badge/Docker-Compose-de6161?style=flat-square&logo=docker&logoColor=white)](docker-compose.yml)
[![Website](https://img.shields.io/badge/Website-foxgirls.org-de6161?style=flat-square)](https://foxgirls.org)
[![License](https://img.shields.io/badge/License-MIT-de6161?style=flat-square)](LICENSE)

</div>

---

AniSync copies your anime and manga lists between the services you use. Pick one connected account as the source and every other account becomes a destination. Titles are matched through the MyAnimeList id, which AniList and Shikimori expose on every entry, so no separate ID-mapping table is needed.

AniSync is not affiliated with or endorsed by MyAnimeList, AniList, Shikimori or AniLiberty.

## Features

- **Four services**: connect any combination of MyAnimeList, AniList, Shikimori and AniLiberty. Only the services the admin has configured are shown to users.
- **One source, many destinations**: any connected account can be the source, and you can switch it at any time.
- **Per-destination settings**: destructive import, ratings converted to a 0–10 scale with a rounding mode, comments, custom lists and tags, statuses, progress, dates, rewatch count and priority. Anime and manga are toggled independently.
- **Manual or automatic**: run a sync now, or let it run once every 24 hours.
- **Sync history** with created, updated and skipped counts per destination, and the reason each skipped title was skipped.
- **Admin panel**: overview and statistics, user management, provider credentials, and the settings below. The first account registered becomes the admin.
- **Sign in your way**: email and password, or optionally Logto single sign-on, with a switch for whether its emails are trusted.
- **Password reset by email** over your own SMTP server, with editable templates in English and Russian.
- **English and Russian** interface, with a built-in Terms of Service and Privacy Policy in both.
- **Account deletion** from the account page, confirmed with the password.
- **Works on phones**: a sidebar on desktop, a bottom tab bar on mobile.

## How it works

1. You connect your accounts. MyAnimeList, AniList and Shikimori use OAuth; AniLiberty uses a one-time code.
2. A sync reads the source list and converts each entry to a shared shape keyed by its MyAnimeList id.
3. Every enabled destination is compared against it, and titles are created, updated or skipped according to that destination's settings.
4. The result is saved to the sync history, including every skipped title and why.

## Quick start

```bash
cp .env.example .env
# edit .env: set JWT_SECRET and APP_URL at minimum
docker compose up -d --build
```

Open <http://localhost:3000>, register the first (admin) account, then go to **Admin → Integrations** and add OAuth credentials for the services you want. Each form shows the redirect URI to register with the provider.

| URL | What |
| --- | --- |
| <http://localhost:3000> | The web app |
| <http://localhost:3000/admin> | Admin panel (first account only) |

Docker starts the web app and a background worker that checks hourly for accounts due their 24-hour sync. Data lives in `./db` next to the repo, a bind mount rather than a named volume, so moving or renaming the folder never silently gives you an empty database.

### MariaDB

SQLite is the default. To use MariaDB instead:

```bash
# in .env: DB_PROVIDER=mysql
#          DATABASE_URL=mysql://anisync:<MARIADB_PASSWORD>@db:3306/anisync
docker compose --profile mariadb up -d --build
```

`DB_PROVIDER` is baked into the image at build time, so after changing it run `docker compose build` and then `docker compose up -d`. A container started with a different provider than it was built for exits with a clear error.

## Configuration

Provider credentials, SMTP, Logto and email templates are all set from the web UI, so `.env` only holds what the server needs to boot.

| Variable | Default | What it does |
| --- | --- | --- |
| `DB_PROVIDER` | `sqlite` | `sqlite` or `mysql` (MariaDB-compatible). Build-time for Docker |
| `DATABASE_URL` | `file:./dev.db` | Connection string matching `DB_PROVIDER`. See `.env.example` for each variant |
| `JWT_SECRET` | none | Required, at least 16 characters. Signs session cookies |
| `APP_URL` | `http://localhost:3000` | Public address, used to build OAuth redirect URIs |
| `LEGAL_OPERATOR_NAME` | unset | Who runs this instance, shown in the Terms and Privacy Policy |
| `LEGAL_CONTACT_EMAIL` | `contact@foxgirls.org` | Contact address shown in the Terms and Privacy Policy |
| `MARIADB_PASSWORD`, `MARIADB_ROOT_PASSWORD` | none | Only for the `db` service under `--profile mariadb` |

Generate a secret with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`.

## Development

```bash
npm install
cp .env.example .env
# set DATABASE_URL=file:./dev.db (the default targets Docker's bind mount)
npm run dev            # applies migrations and generates the Prisma client first
```

In a second terminal, run the scheduler if you want to try auto-sync:

```bash
npm run worker
```

Checks: `npm test`, `npm run lint` and `npx tsc --noEmit`.

## Project layout

| Path | Purpose |
| --- | --- |
| `src/app/(app)` | The signed-in app, admin pages, account, About, Terms and Privacy |
| `src/app/(landing)` | The public landing page |
| `src/app/api` | API routes |
| `src/lib/providers` | One client per service, mapped to a shared entry shape keyed by MyAnimeList id |
| `src/lib/sync/engine.ts` | Runs a sync across all enabled destinations |
| `src/worker/cron.ts` | The standalone scheduler process |
| `src/content/legal.ts` | Terms of Service and Privacy Policy text, English and Russian |
| `messages` | Interface translations |
| `prisma/schema.template.prisma` | The one schema, rendered for SQLite or MariaDB by `scripts/select-db.js` |

## Built with

[Next.js](https://nextjs.org/) and TypeScript, [HeroUI](https://www.heroui.com/) and Tailwind CSS, [Prisma](https://www.prisma.io/), [next-intl](https://next-intl.dev/), and `node-cron` for the worker.

## License

MIT. See [LICENSE](LICENSE).

Made by [foxgirls.org](https://foxgirls.org).
