# 🍉 murkas.net

[English](README.md) · **Русский**

Личный сайт Муркаса, фурри-дизайнера и разработчика из Торонто 🇨🇦
Один код, два лица: уютный фурри-сайт и аккуратное портфолио дизайнера и разработчика.

**🌐 Фурри-сайт:** [murkas.net](https://murkas.net) · **💼 Портфолио:** [portfolio.murkas.net](https://portfolio.murkas.net)

![Astro](https://img.shields.io/badge/Astro-BC52EE?logo=astro&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Cloudflare Workers](https://img.shields.io/badge/Cloudflare_Workers-F38020?logo=cloudflare&logoColor=white)
![Telegram Bot](https://img.shields.io/badge/Managed_via-Telegram-26A5E4?logo=telegram&logoColor=white)
![Figma](https://img.shields.io/badge/Designed_in-Figma-F24E1E?logo=figma&logoColor=white)

## ✨ Что внутри

**murkas.net** - фурри-сторона

- 🍱 **Бенто-главная** 1-в-1 с макетом в Figma: «Привет, это», виниловый плеер «Мой вайб», соцсети, фурсьюты и «Где встретить»
- 🕐 **Карточка «Сейчас»**, которая знает, где я: пары, дорога, сон, конвенты, праздники, погода
- 📅 **Ивенты** - конвенты и местные встречи, прошедшие и будущие
- 🖼️ **Фото и арты** с фильтрами и просмотрщиком
- 📤 **Загрузки от посетителей**: любой может прислать фото или арт, а я одобряю каждое с телефона в Telegram
- 🦝 **Персонажи и фурсьюты** - страницы собираются из базы
- ⚙️ **Окно настроек**: язык, светлая / тёмная тема, звуки, меньше анимаций (и маленькая пасхалка 🐾)

**portfolio.murkas.net** - рабочая сторона

- 💼 Избранные работы, полный список проектов с фильтрами и подробные кейсы
- 💸 Страница с ценами на фриланс
- ⌨️ Быстрый поиск по `Ctrl K`
- 🔍 **Режим Inspect** в стиле Figma Dev Mode: кликаешь на любой элемент и видишь размеры, отступы, лейаут, цвета, типографику и готовый CSS
- 🌗 Свои тёмная и светлая арбузные темы

Обе стороны полностью на двух языках (английский и русский), и у обеих есть sitemap для Google и Яндекса.

## 🧰 Из чего сделано

- **[Astro](https://astro.build)** с `output: 'server'` - каждая страница рендерится на Worker, без тяжёлых фреймворков, только обычный TypeScript
- **Cloudflare**: Workers, D1 (база), R2 (файлы), KV (живые настройки), Turnstile (защита от спама)
- **Telegram-бот** - второй Worker, который работает вместо админки
- **Material 3** - дизайн-система живёт в Figma (*Murkas M3 Kit*)
- **[Rubik](https://fonts.google.com/specimen/Rubik)** через `@fontsource-variable/rubik`

## 🚀 Как запустить у себя

Понадобится **Node.js 22+**

```sh
npm install
npm run db:migrate:local   # создать таблицы в локальной базе
npm run db:seed:local      # по желанию: тестовые данные из src/data/mock.ts
npm run dev                # http://localhost:4321
```

| Команда              | Что делает                                       |
| :------------------- | :----------------------------------------------- |
| `npm run build`      | сборка в `./dist`                                |
| `npm run deploy`     | собрать и задеплоить Worker сайта                |
| `npm run dev:all`    | сайт и бот вместе, чтобы бот видел загрузки      |
| `npm run bot:dev`    | только бот, локально                             |
| `npm run bot:deploy` | задеплоить Worker бота                           |
| `npm run db:migrate` | применить миграции к настоящей базе              |

## 🗂️ Что где лежит

```text
src/
├── pages/
│   ├── index / events / photos / arts.astro
│   ├── characters/, fursuits/   # списки + страницы [id] из D1
│   ├── portfolio/               # главная, проекты, цены, кейсы [slug]
│   ├── ru/                      # русские версии всех страниц
│   ├── api/                     # health, events, upload/*
│   ├── media/, audio/           # файлы из R2
│   ├── sitemap.xml.ts           # карта сайта, своя для каждого домена
│   ├── robots.txt.ts
│   └── 404.astro
├── components/
│   ├── pages/                   # содержимое страниц (Home, Events, Photos, Arts), общее для en/ru
│   ├── characters/              # страницы персонажей и фурсьютов
│   ├── portfolio/               # всё для portfolio.murkas.net
│   ├── Page.astro               # обёртка: maintenance / «в работе» / содержимое
│   ├── Layout.astro             # <head>, верхняя панель, подвал
│   └── ...                      # карточки, просмотрщик, плитка загрузки, настройки, курсор
├── data/
│   ├── site.ts                  # значения по умолчанию: статусы страниц, соцсети, почта
│   ├── portfolio.ts             # проекты и тексты портфолио
│   ├── schedule.ts              # расписание пар для «Сейчас»
│   └── mock.ts                  # общие типы + тестовые данные для локальной базы
├── lib/                         # доступ к данным, логика «Сейчас», загрузки, праздники, погода
├── scripts/                     # JS в браузере: галереи, загрузки, диалоги, портфолио
├── i18n/ui.ts                   # все тексты (en / ru) и хелперы
├── styles/                      # токены из Figma, типографика M3, интерфейс
└── middleware.ts                # живые настройки + маршруты поддомена портфолио
bot/                             # Telegram-бот модерации (отдельный Worker)
migrations/                      # схема D1
```

## 🗄️ Бэкенд (Cloudflare)

Всё рендерится на Workers, поэтому изменения из базы и бота видны сразу, без пересборки. HTML кэшируется на 30 секунд.

| Binding    | Сервис  | Что там лежит                                                           |
| :--------- | :------ | :---------------------------------------------------------------------- |
| `DB`       | D1      | ивенты, фото, арты, люди, загрузки, персонажи, фурсьюты, важные даты     |
| `MEDIA`    | R2      | `pending/` → `media/` (опубликовано), `rejected/`, `audio/` для «Мой вайб» |
| `SETTINGS` | KV      | статус «Сейчас», maintenance, статусы страниц                           |
| `BOT`      | Service | Worker бота, ему приходят новые загрузки                                |

Первая настройка (один раз):

```sh
npx wrangler login
npx wrangler d1 create murkas-db              # database_id вставить в wrangler.jsonc
npx wrangler kv namespace create SETTINGS     # id вставить в wrangler.jsonc
npx wrangler r2 bucket create murkas-media
npm run db:migrate
```

API: `GET /api/health`, `GET /api/events`, `POST /api/upload/batch`, `PUT /api/upload/file`, `POST /api/upload/finish`, `POST /api/guestbook`, `POST /api/guestbook/like`, `POST /api/guestbook/view`

### 🌐 Домены

- `murkas.net` - фурри-сайт, русская версия под `/ru`
- `portfolio.murkas.net` - портфолио. `src/middleware.ts` тихо переписывает его адреса на `/portfolio/*` этого же Worker (`/projects` → `/portfolio/projects`, `/ru/x` → `/ru/portfolio/x`). У страниц портфолио canonical ведёт на поддомен, поэтому `murkas.net/portfolio` не считается дублем
- `/sitemap.xml` и `/robots.txt` собираются для каждого домена свои. Страницы «в работе» и режим maintenance в карту не попадают

### 🕐 Карточка «Сейчас»

Считается на каждый запрос в `src/lib/now-core.ts`, побеждает первое совпадение: ручной `/now` → короткие ивенты со временем (в дороге, на ивенте, еду домой) → сон → день конвента → канадский праздник → пары (в дороге, перерыв, на паре, обед, еду домой) → российский праздник → `/default`.

Пары и распорядок дня лежат в `src/data/schedule.ts` (каждый семестр добавляй туда новый), праздники считаются в `src/lib/holidays.ts`. Всё по времени Торонто.

### 📤 Загрузки

Посетители загружают фото и арты через плитку загрузки (или просто бросают файлы на страницу). Код: `src/components/UploadTile.astro`, `src/scripts/upload.ts`, `src/pages/api/upload/*`.

1. Браузер готовит файлы: фото перекодируются (длинная сторона 2560 или почти без потерь в режиме «Полное качество»), и заодно из них пропадают EXIF и геолокация. Арты сохраняют качество, у JPEG вырезаются метаданные.
2. `POST /api/upload/batch` проверяет Turnstile, поля, дневной лимит на IP (`/limit` в боте, по умолчанию 300) и свободное место в R2 (стоп на 90%).
3. `PUT /api/upload/file` для каждого файла → R2 `pending/`. Дубликаты отсеиваются по SHA-256.
4. `POST /api/upload/finish` → пачка уходит боту (service binding `BOT` → `BotRPC.notifyBatch`).
5. В боте: принять всё / отклонить всё с причиной / разобрать по одному (принять, заблюрить позже, отклонить, удалить, персонаж, категория, закрепить). Принятые файлы переезжают в `media/` и отдаются с `/media/<id>.<ext>` с долгим кэшем. Отклонённые лежат в `rejected/`, пока не почистишь их через `/rejected`.

Turnstile: создай виджет для `murkas.net`, публичный ключ положи в `TURNSTILE_SITE_KEY` в `wrangler.jsonc`, а секрет в `npx wrangler secret put TURNSTILE_SECRET`. Локально скопируй `.dev.vars.example` в `.dev.vars` (тестовые ключи Cloudflare, проверка всегда проходит).

### 🤖 Бот модерации (`bot/`)

Отдельный Worker (`murkas-bot`) на той же базе, KV и R2. Он заменяет админку: всем на сайте можно управлять из Telegram. Пользоваться могут только ID из `ADMIN_IDS` (`bot/wrangler.jsonc`), остальным бот молчит.

| Команда        | Что делает                                           |
| :------------- | :--------------------------------------------------- |
| `/status`      | что сейчас на сайте                                  |
| `/characters`  | персонажи и фурсьюты                                 |
| `/events`, `/addevent` | список, правка и добавление ивентов          |
| `/dates`       | важные даты (дни рождения, праздники)                |
| `/now`, `/default` | ручной статус «Сейчас» и статус по умолчанию     |
| `/pages`       | переключить страницы между готовыми ✅ и «в работе» 🚧 |
| `/maintenance` | закрыть или открыть весь сайт                        |
| `/pending`     | пачки загрузок, ждущие проверки                      |
| `/photos`, `/arts` | что опубликовано                                 |
| `/home`, `/hero` | фото на главной и картинка в «Привет, это»         |
| `/vibe`        | трек в «Мой вайб»                                    |
| `/rejected`    | отклонённые файлы: вернуть или удалить насовсем      |
| `/limit`       | сколько файлов один IP может загрузить за день       |
| `/cancel`      | отменить текущий шаг                                 |

Первый деплой:

```sh
npx wrangler secret put TG_BOT_TOKEN -c bot/wrangler.jsonc       # токен от @BotFather
npx wrangler secret put TG_WEBHOOK_SECRET -c bot/wrangler.jsonc  # любая длинная случайная строка
npm run bot:deploy
```

Потом один раз открой `https://murkas-bot.<account>.workers.dev/setup?key=<TG_WEBHOOK_SECRET>`: он подключит вебхук и меню команд.

Локально: скопируй `bot/.dev.vars.example` в `bot/.dev.vars` и запусти `npm run bot:dev`. База у него общая с `npm run dev`. С `TG_DRY=1` бот ничего не шлёт в Telegram, а печатает ответы в консоль.

## 🎨 Темы

Цвета живут в `src/styles/tokens.css` в виде CSS-переменных (`--md-primary`, `--md-surface`, …). Они приезжают прямиком из кита в Figma, так что **руками их не трогаем**: меняем в Figma и выгружаем заново.

Тема задаётся атрибутами на `<html>`:

| Атрибут      | Значения                         |
| :----------- | :------------------------------- |
| `data-theme` | `watermelon` 🍉 (пока только он) |
| `data-mode`  | `light` ☀️ / `dark` 🌙             |

Светлый или тёмный режим подхватывается из системы, а вручную его можно выбрать в окне настроек (шестерёнка в верхней панели). Выбор запоминается в `localStorage` под ключом `murkas-theme`. У портфолио свой выбор под ключом `pf-theme`.

## 🚧 Maintenance и недоделанные страницы

Переключаются из бота (`/maintenance`, `/pages`), хранятся в Cloudflare KV и срабатывают в течение минуты:

- maintenance закрывает весь сайт экраном «Сайт ненадолго закрыт»
- страница «в работе» показывает экран «Страница ещё в работе» вместо содержимого

В `src/data/site.ts` только значения по умолчанию, пока KV пустой.

## 🌍 Языки

Английский живёт на `/`, русский на `/ru/`. Все строки собраны в `src/i18n/ui.ts`: добавляешь ключ и в `en`, и в `ru`, а на странице зовёшь `useTranslations(lang)`. Тексты портфолио лежат рядом с проектами в `src/data/portfolio.ts`.

Страница 404 одна на оба языка. Сервер всегда отдаёт английскую, а крошечный скрипт сам переводит её на русский, если ты заблудился где-то в `/ru/...` 🐾

## 📜 Лицензия

© 2026 Муркас, все права защищены. Хочешь что-то использовать? Пиши на [furry@murkas.net](mailto:furry@murkas.net)

---

Сделано Муркасом
