/**
 * Semantic design tokens  -  Sparrow Wallet–inspired palette (light gray surfaces,
 * charcoal text, sky-blue primary). Features unchanged; visuals only.
 */

const SPARROW_BLUE = '#6BB6E8';
const SPARROW_BLUE_DARK = '#4A9FD4';
const SPARROW_BLUE_SOFT = '#D8ECF8';
const SPARROW_BLUE_TEXT = '#1E5F85';

const colors = {
  light: {
    text: '#2B2B2B',
    tint: SPARROW_BLUE,

    background: '#F9F9F9',
    foreground: '#2B2B2B',

    card: '#FFFFFF',
    cardForeground: '#2B2B2B',

    primary: SPARROW_BLUE,
    primaryForeground: '#FFFFFF',

    secondary: '#F0F0F0',
    secondaryForeground: '#2B2B2B',

    muted: '#ECECEC',
    mutedForeground: '#6B6B6B',

    accent: SPARROW_BLUE_SOFT,
    accentForeground: SPARROW_BLUE_TEXT,

    destructive: '#C45C4E',
    destructiveForeground: '#FFFFFF',

    border: '#DCDCDC',
    input: '#D4D4D4',
  },
  dark: {
    text: '#E8E8E8',
    tint: SPARROW_BLUE,

    background: '#1C1C1C',
    foreground: '#ECECEC',

    card: '#2A2A2A',
    cardForeground: '#ECECEC',

    primary: SPARROW_BLUE,
    primaryForeground: '#0F1A22',

    secondary: '#363636',
    secondaryForeground: '#E0E0E0',

    muted: '#333333',
    mutedForeground: '#9A9A9A',

    accent: '#3A4F5E',
    accentForeground: '#A8D4F0',

    destructive: '#E07065',
    destructiveForeground: '#1A0F0E',

    border: '#404040',
    input: '#4A4A4A',
  },

  /** Sparrow-style modest corner radius (desktop-like, not bubbly). */
  radius: 8,
};

export default colors;