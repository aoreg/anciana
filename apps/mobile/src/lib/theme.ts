// Designed for older eyes: warm, high-contrast colours, large type, big touch targets.

export const colors = {
  background: '#F7F3EC',
  surface: '#FFFFFF',
  ink: '#1D2433',
  inkSoft: '#4A5266',
  primary: '#2F5D8C',
  primaryInk: '#FFFFFF',
  accent: '#C8743A',
  good: '#2E7D4F',
  warn: '#B7791F',
  danger: '#B3261E',
  line: '#E2DACD',
  chip: '#EEE7DA',
};

export const DOMAIN_COLORS: Record<string, string> = {
  memory: '#2F5D8C',
  attention: '#C8743A',
  executive: '#2E7D4F',
  language: '#7B4BA0',
  visual: '#A23B5C',
};

export const radius = 18;

export function type(scale: number) {
  return {
    hero: 34 * scale,
    title: 26 * scale,
    body: 21 * scale,
    small: 17 * scale,
  };
}

export const MIN_TOUCH = 64;
