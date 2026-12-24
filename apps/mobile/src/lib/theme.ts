// Anciana design tokens from the Figma file "Anciana": olive and cream palette, Zen Antique Soft
// wordmark. UI type is Nunito, chosen over the design's Roboto for a warmer feel.
// Large type and touch targets for older eyes.

export const colors = {
  background: '#FFFFFF',
  surface: '#FFFFFF',
  cream: '#FEFAE0',
  ink: '#283618',
  inkSoft: '#5A6150',
  black: '#000000',
  primary: '#283618',
  primaryInk: '#FFFEFE',
  olive: '#606C38',
  accent: '#D7342C',
  action: '#649AEA',
  tile: '#ECF1F9',
  good: '#2E7D4F',
  warn: '#B7791F',
  danger: '#B3261E',
  missed: '#F27676',
  line: '#283618',
  hairline: '#D9D4BE',
  chip: '#FEFAE0',
};

/** One fixed colour per domain, used across every chart (validated for colour-blind separation). */
export const DOMAIN_COLORS: Record<string, string> = {
  memory: '#4472C4',
  attention: '#ED7D31',
  executive: '#8E8E8E',
  language: '#E0A800',
  visual: '#5B9BD5',
};

export const fonts = {
  brand: 'ZenAntiqueSoft_400Regular',
  regular: 'Nunito_400Regular',
  medium: 'Nunito_600SemiBold',
  bold: 'Nunito_700Bold',
  black: 'Nunito_800ExtraBold',
};

export const radius = 20;

export function type(scale: number) {
  return {
    hero: 30 * scale,
    title: 25 * scale,
    body: 19 * scale,
    small: 16 * scale,
    tiny: 13 * scale,
  };
}

export const MIN_TOUCH = 56;
