/// <reference types="astro/client" />

declare namespace App {
  interface Locals {
    /** Живые настройки из KV, кладёт src/middleware.ts */
    settings?: import('./lib/settings-core').Settings;
    /** Префикс ссылок портфолио: '' на portfolio.murkas.net, '/portfolio' на murkas.net */
    pfBase?: string;
    /** Кто зашёл в админку (проверено через Cloudflare Access), кладёт src/middleware.ts */
    admin?: { email: string };
  }
}
