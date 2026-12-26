// Генерирует src/styles/tokens-season.css: для каждой сезонной темы своя цветовая схема Material 3.
// Запуск: npm i --no-save @material/material-color-utilities esbuild && node scripts/season-tokens.mjs
// (пакет Google импортирует без расширений, поэтому сначала собираем его esbuild'ом)
import { writeFileSync } from 'node:fs';
import { build } from 'esbuild';

const out = await build({
  stdin: { contents: 'export { TonalPalette, hexFromArgb } from "@material/material-color-utilities"', resolveDir: '.' },
  bundle: true, format: 'esm', write: false,
});
const { TonalPalette, hexFromArgb } = await import('data:text/javascript,' + encodeURIComponent(out.outputFiles[0].text));

// [тон HCT, насыщенность]: primary, secondary, tertiary, нейтральный фон
const THEMES = {
  newyear: [[25, 80], [150, 60], [85, 70], [155, 12]],
  winter: [[262, 62], [235, 45], [200, 45], [250, 16]],
  spring: [[352, 62], [145, 48], [118, 55], [350, 14]],
  summer: [[25, 75], [150, 55], [92, 75], [85, 16]],
  autumn: [[48, 70], [30, 42], [88, 55], [58, 18]],
  valentine: [[8, 82], [350, 52], [330, 45], [5, 20]],
  halloween: [[55, 82], [305, 55], [118, 62], [308, 18]],
  canada: [[27, 92], [25, 45], [55, 30], [25, 5]],
  party: [[310, 68], [250, 55], [95, 72], [305, 16]],
};

// Тоны повторяют арбузную тему из tokens.css, чтобы кнопки и карточки выглядели так же
// роль: [палитра, тон в светлой, тон в тёмной]
const ROLES = {
  primary: ['p', 40, 80], 'on-primary': ['p', 100, 20], 'primary-container': ['p', 49, 64], 'on-primary-container': ['p', 99, 13],
  secondary: ['s', 39, 80], 'on-secondary': ['s', 100, 20], 'secondary-container': ['s', 49, 60], 'on-secondary-container': ['s', 98, 12],
  tertiary: ['t', 40, 94], 'on-tertiary': ['t', 100, 20], 'tertiary-container': ['t', 85, 85], 'on-tertiary-container': ['t', 28, 28],
  background: ['n', 97, 7], 'on-background': ['nv', 12, 90], surface: ['n', 95, 7], 'on-surface': ['n', 10, 90],
  'surface-variant': ['nv', 90, 30], 'on-surface-variant': ['nv', 30, 80], 'surface-dim': ['n', 85, 7], 'surface-bright': ['n', 97, 26],
  'surface-container-lowest': ['n', 100, 4], 'surface-container-low': ['n', 93, 11], 'surface-container': ['n', 91, 13],
  'surface-container-high': ['n', 89, 18], 'surface-container-highest': ['n', 87, 23],
  'surface-tint': ['p', 40, 80], outline: ['nv', 50, 61], 'outline-variant': ['nv', 80, 32],
  'inverse-surface': ['n', 20, 90], 'inverse-on-surface': ['n', 95, 20], 'inverse-primary': ['p', 80, 40],
  seed: ['n', 10, 80], 'on-seed': ['n', 100, 20], 'seed-container': ['n', 12, 12], 'on-seed-container': ['n', 57, 57],
  'primary-fixed': ['p', 90, 90], 'primary-fixed-dim': ['p', 80, 80], 'on-primary-fixed': ['p', 10, 10], 'on-primary-fixed-variant': ['p', 30, 30],
  'on-secondary-fixed': ['s', 11, 11],
  'tertiary-fixed': ['t', 90, 90], 'tertiary-fixed-dim': ['t', 80, 80], 'on-tertiary-fixed': ['t', 10, 10], 'on-tertiary-fixed-variant': ['t', 30, 30],
};

let css = '/* Сгенерировано scripts/season-tokens.mjs - схемы Material 3 для сезонных тем. Руками не править. */\n';
for (const [name, spec] of Object.entries(THEMES)) {
  const [p, s, t, n] = spec.map(([h, c]) => TonalPalette.fromHueAndChroma(h, c));
  const palettes = { p, s, t, n, nv: TonalPalette.fromHueAndChroma(spec[3][0], spec[3][1] + 8) };
  for (const [i, mode] of ['light', 'dark'].entries()) {
    css += `\nhtml[data-season="${name}"][data-mode="${mode}"]:not([data-backdrop="off"]) {\n`;
    for (const [role, [pal, ...tones]] of Object.entries(ROLES)) css += `  --md-${role}: ${hexFromArgb(palettes[pal].tone(tones[i]))};\n`;
    css += '}\n';
  }
}
writeFileSync('src/styles/tokens-season.css', css);
