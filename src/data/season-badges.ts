// Украшения на логотипе для сезонных тем, собранные из фигур Murkas M3 Kit (макет: Figma «11 · Фон (сайт)»).
// Деталь: [фигура, цвет (роль --md-* или white), центр x, центр y, ширина, высота, поворот°] в поле 100x100.
import type { M3Shape } from './m3-shapes';
import type { BackdropTheme } from '../lib/backdrop-core';

export type BadgePart = [M3Shape, string, number, number, number, number, number];

export const SEASON_BADGES: Record<BackdropTheme, BadgePart[]> = {
  // новогодняя шапочка: конус, меховой край и помпон
  newyear: [
    ['triangle', 'primary-container', 52, 46, 84, 80, 16],
    ['square', 'white', 46, 80, 88, 26, -4],
    ['circle', 'white', 80, 20, 30, 30, 0],
  ],
  winter: [
    ['clover8', 'primary-container', 50, 50, 86, 86, 0],
    ['circle', 'white', 50, 50, 28, 28, 0],
  ],
  spring: [
    ['flower', 'primary-container', 50, 50, 90, 90, 0],
    ['circle', 'tertiary-fixed', 50, 50, 30, 30, 0],
  ],
  summer: [
    ['verySunny', 'tertiary-fixed-dim', 50, 50, 92, 92, 0],
    ['circle', 'primary-container', 50, 50, 36, 36, 0],
  ],
  autumn: [
    ['fan', 'primary-container', 44, 54, 76, 76, -20],
    ['fan', 'tertiary-fixed-dim', 68, 40, 48, 48, 70],
  ],
  valentine: [
    ['heart', 'primary-container', 44, 54, 76, 76, -12],
    ['heart', 'primary-fixed-dim', 76, 28, 42, 42, 16],
  ],
  halloween: [
    ['ghost', 'inverse-surface', 50, 50, 90, 90, -8],
    ['circle', 'surface', 38, 40, 16, 20, 0],
    ['circle', 'surface', 62, 37, 16, 20, 0],
  ],
  canada: [
    ['boom', 'primary-container', 50, 50, 96, 96, 0],
    ['circle', 'white', 50, 50, 30, 30, 0],
  ],
  // праздничный колпак
  party: [
    ['triangle', 'primary-container', 50, 58, 78, 82, 8],
    ['circle', 'tertiary-fixed-dim', 56, 18, 30, 30, 0],
  ],
};
