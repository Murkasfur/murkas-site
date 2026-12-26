# 🍉 murkas.net

**English** · [Русский](README.ru.md)

Personal site of Murkas, a furry designer and developer from Toronto 🇨🇦
One codebase, two faces: a cozy fursona site and a clean design & dev portfolio.

**🌐 Fursona site:** [murkas.net](https://murkas.net) · **💼 Portfolio:** [portfolio.murkas.net](https://portfolio.murkas.net)

![Astro](https://img.shields.io/badge/Astro-BC52EE?logo=astro&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Cloudflare Workers](https://img.shields.io/badge/Cloudflare_Workers-F38020?logo=cloudflare&logoColor=white)
![Telegram Bot](https://img.shields.io/badge/Managed_via-Telegram-26A5E4?logo=telegram&logoColor=white)
![Figma](https://img.shields.io/badge/Designed_in-Figma-F24E1E?logo=figma&logoColor=white)

## ✨ What's inside

**murkas.net** - the fursona side

- 🍱 **Bento home** built 1:1 from the Figma mockup: hero, "My vibe" vinyl player, socials, fursuits and "Where to meet"
- 🕐 **"Now" card** that knows where I am: classes, commute, sleep, cons, holidays, weather
- 📅 **Events** - cons and local meets, past and upcoming
- 🖼️ **Photos and art** galleries with filters and a lightbox
- 📤 **Uploads from visitors**: anyone can send photos or art, and I approve each one from my phone in Telegram
- 🦝 **Characters and fursuits** pages, filled from the database
- ⚙️ **Settings sheet**: language, light / dark, sounds, reduced motion (and a little easter egg 🐾)

**portfolio.murkas.net** - the work side

- 💼 Selected work, a full project list with filters and detailed case studies
- 💸 Pricing page for freelance work
- ⌨️ `Ctrl K` quick search
- 🔍 **Inspect mode** in the style of Figma Dev Mode: click any element to see its size, spacing, layout, colors, typography and ready-to-copy CSS
- 🌗 Its own dark and light watermelon themes

Both sides are fully bilingual (English and Russian) and get a sitemap for Google and Yandex.

## 🧰 Stack

- **[Astro](https://astro.build)** with `output: 'server'` - every page renders on a Worker, no heavy frontend framework, just vanilla TypeScript
- **Cloudflare**: Workers, D1 (database), R2 (files), KV (live settings), Turnstile (anti-spam)
- **Telegram bot** - a second Worker that works as the admin panel
- **Material 3** - the design system lives in Figma (*Murkas M3 Kit*)
- **[Rubik](https://fonts.google.com/specimen/Rubik)** via `@fontsource-variable/rubik`

## 🚀 Run it locally

You'll need **Node.js 22+**

```sh
npm install
npm run db:migrate:local   # create tables in the local database
npm run db:seed:local      # optional: test data from src/data/mock.ts
npm run dev                # http://localhost:4321
```

| Command            | What it does                                     |
| :----------------- | :----------------------------------------------- |
| `npm run build`    | build into `./dist`                              |
| `npm run deploy`   | build and deploy the site Worker                 |
| `npm run dev:all`  | site and bot together, so the bot sees uploads   |
| `npm run bot:dev`  | only the bot, locally                            |
| `npm run bot:deploy` | deploy the bot Worker                          |
| `npm run db:migrate` | apply migrations to the real database          |

## 🗂️ What lives where

```text
src/
├── pages/
│   ├── index / events / photos / arts.astro
│   ├── characters/, fursuits/   # list pages + [id] pages from D1
│   ├── portfolio/               # home, projects, pricing, [slug] case studies
│   ├── ru/                      # Russian versions of all pages
│   ├── api/                     # health, events, upload/*
│   ├── media/, audio/           # files from R2
│   ├── sitemap.xml.ts           # sitemap, different for each domain
│   ├── robots.txt.ts
│   └── 404.astro
├── components/
│   ├── pages/                   # page bodies (Home, Events, Photos, Arts), shared by en/ru
│   ├── characters/              # character and fursuit pages
│   ├── portfolio/               # everything for portfolio.murkas.net
│   ├── Page.astro               # wrapper: maintenance / work in progress / content
│   ├── Layout.astro             # <head>, top bar, footer
│   └── ...                      # cards, lightbox, upload tile, settings sheet, cursor
├── data/
│   ├── site.ts                  # defaults: page statuses, socials, email
│   ├── portfolio.ts             # portfolio projects and texts
│   ├── schedule.ts              # class schedule for the "Now" card
│   └── mock.ts                  # shared types + test data for the local seed
├── lib/                         # data access, "Now" logic, uploads, holidays, weather
├── scripts/                     # client-side JS: galleries, uploads, dialogs, portfolio
├── i18n/ui.ts                   # all strings (en / ru) + helpers
├── styles/                      # tokens from Figma, M3 type scale, UI
└── middleware.ts                # live settings + portfolio subdomain routing
bot/                             # Telegram moderation bot (separate Worker)
migrations/                      # D1 schema
```

## 🗄️ Backend (Cloudflare)

Everything renders on Workers, so changes from the database or the bot show up right away, with no rebuild. HTML is cached for 30 seconds.

| Binding    | Service | What lives there                                                        |
| :--------- | :------ | :---------------------------------------------------------------------- |
| `DB`       | D1      | events, photos, art, people, uploads, characters, fursuits, special dates |
| `MEDIA`    | R2      | `pending/` → `media/` (published), `rejected/`, `audio/` for "My vibe"  |
| `SETTINGS` | KV      | "Now" status, maintenance switch, page statuses                         |
| `BOT`      | Service | the bot Worker, gets notified about new uploads                         |

First-time setup (once):

```sh
npx wrangler login
npx wrangler d1 create murkas-db              # copy database_id into wrangler.jsonc
npx wrangler kv namespace create SETTINGS     # copy id into wrangler.jsonc
npx wrangler r2 bucket create murkas-media
npm run db:migrate
```

API: `GET /api/health`, `GET /api/events`, `POST /api/upload/batch`, `PUT /api/upload/file`, `POST /api/upload/finish`, `POST /api/guestbook`, `POST /api/guestbook/like`, `POST /api/guestbook/view`

### 🌐 Domains

- `murkas.net` - the fursona site, Russian version under `/ru`
- `portfolio.murkas.net` - the portfolio. `src/middleware.ts` quietly rewrites its addresses to `/portfolio/*` of the same Worker (`/projects` → `/portfolio/projects`, `/ru/x` → `/ru/portfolio/x`). Portfolio pages point their canonical link to the subdomain, so `murkas.net/portfolio` doesn't count as a duplicate
- `/sitemap.xml` and `/robots.txt` are built per domain. Pages "in progress" and maintenance mode are left out of the sitemap

### 🕐 The "Now" card

Worked out on every request by `src/lib/now-core.ts`, first match wins: manual `/now` → short events with a time (on the way, at the event, heading home) → sleep → con day → Canadian holiday → classes (on the way, break, in class, lunch, heading home) → Russian holiday → `/default`.

Classes and the daily routine live in `src/data/schedule.ts` (add a new term there every semester), holidays are calculated in `src/lib/holidays.ts`. Everything is in Toronto time.

### 📤 Uploads

Visitors upload photos and art from the upload tile (or by dropping files anywhere on the page). Code: `src/components/UploadTile.astro`, `src/scripts/upload.ts`, `src/pages/api/upload/*`.

1. The browser prepares the files: photos get re-encoded (long side 2560, or almost lossless in "Full quality"), which also strips EXIF and location data. Art keeps its quality; JPEG metadata is cut out.
2. `POST /api/upload/batch` checks Turnstile, the fields, the per-IP daily limit (`/limit` in the bot, 300 by default) and free space in R2 (stops at 90%).
3. `PUT /api/upload/file` for each file → R2 `pending/`. Duplicates are skipped by SHA-256.
4. `POST /api/upload/finish` → the bot gets the batch (service binding `BOT` → `BotRPC.notifyBatch`).
5. In the bot: accept all / reject all with a reason / go one by one (accept, blur later, reject, delete, character, category, pin). Accepted files move to `media/` and are served from `/media/<id>.<ext>` with a long cache. Rejected ones sit in `rejected/` until you clean them up with `/rejected`.

Turnstile: create a widget for `murkas.net`, put its site key into `TURNSTILE_SITE_KEY` in `wrangler.jsonc` and the secret into `npx wrangler secret put TURNSTILE_SECRET`. Locally, copy `.dev.vars.example` to `.dev.vars` (Cloudflare's test keys, the check always passes).

### 🤖 Moderation bot (`bot/`)

A separate Worker (`murkas-bot`) on the same database, KV and R2. It replaces an admin panel: everything on the site is managed from Telegram. Only the IDs in `ADMIN_IDS` (`bot/wrangler.jsonc`) can use it; everyone else gets silence.

| Command        | What it does                                         |
| :------------- | :--------------------------------------------------- |
| `/status`      | what's on the site right now                         |
| `/characters`  | characters and fursuits                              |
| `/events`, `/addevent` | list, edit and add events                    |
| `/dates`       | special dates (birthdays, holidays)                  |
| `/now`, `/default` | manual "Now" status and the fallback one         |
| `/pages`       | toggle pages between ready ✅ and "in progress" 🚧    |
| `/maintenance` | close or open the whole site                         |
| `/pending`     | upload batches waiting for review                    |
| `/photos`, `/arts` | what's published                                 |
| `/home`, `/hero` | photos on the home page and the hero picture       |
| `/vibe`        | the track in "My vibe"                               |
| `/rejected`    | rejected files: restore or delete for good           |
| `/limit`       | how many files one IP can upload per day             |
| `/cancel`      | cancel the current step                              |

First deploy:

```sh
npx wrangler secret put TG_BOT_TOKEN -c bot/wrangler.jsonc       # token from @BotFather
npx wrangler secret put TG_WEBHOOK_SECRET -c bot/wrangler.jsonc  # any long random string
npm run bot:deploy
```

Then open `https://murkas-bot.<account>.workers.dev/setup?key=<TG_WEBHOOK_SECRET>` once: it connects the webhook and the command menu.

Locally: copy `bot/.dev.vars.example` to `bot/.dev.vars` and run `npm run bot:dev`. It shares the local database with `npm run dev`. With `TG_DRY=1` the bot doesn't send anything to Telegram and prints its replies to the console instead.

## 🎨 Themes

Colors live in `src/styles/tokens.css` as CSS variables (`--md-primary`, `--md-surface`, …). They come straight from the Figma kit, so **hands off**: change them in Figma and re-export.

The theme is set with attributes on `<html>`:

| Attribute    | Values                                 |
| :----------- | :------------------------------------- |
| `data-theme` | `watermelon` 🍉 (the only one for now) |
| `data-mode`  | `light` ☀️ / `dark` 🌙                   |

Light or dark follows the system, and you can pick one in the settings sheet (the gear in the top bar). It's remembered in `localStorage` under `murkas-theme`. The portfolio keeps its own choice under `pf-theme`.

## 🚧 Maintenance and unfinished pages

Toggled from the bot (`/maintenance`, `/pages`) and stored in Cloudflare KV, live within a minute:

- maintenance closes the whole site with the "closed for a bit" screen
- a page "in progress" shows the "page in progress" screen instead of its content

`src/data/site.ts` only has the defaults, used while KV is empty.

## 🌍 Languages

English lives at `/`, Russian at `/ru/`. All strings are in `src/i18n/ui.ts`: add a key to both `en` and `ru`, then call `useTranslations(lang)` on the page. Portfolio texts live next to the projects in `src/data/portfolio.ts`.

There's one 404 page for both languages. The server always sends the English one, and a tiny script translates it to Russian if you got lost somewhere under `/ru/...` 🐾

## 📜 License

© 2026 Murkas, all rights reserved. Want to use something? Write to [furry@murkas.net](mailto:furry@murkas.net)

---

Made by Murkas
