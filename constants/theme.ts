export const Colors = {
  // Warm Evening Study Desk — espresso-charcoal ramp tinted toward paper & ink
  background: '#12110F',
  surface: '#1B1917',
  surfaceElevated: '#24211D',
  surfaceSunken: '#151311',
  border: 'rgba(239, 233, 222, 0.09)',
  borderSubtle: 'rgba(239, 233, 222, 0.055)',
  highlightTop: 'rgba(255, 248, 236, 0.11)',

  // Brand — chalkboard sage-emerald (grounded education + ledger accent)
  primary: '#3F9E78',
  primaryPressed: '#348565',
  primarySurface: 'rgba(63, 158, 120, 0.14)',

  // Warm brass secondary accent — reserved for ledger highlights / pending warmth
  brass: '#C99A55',
  brassSurface: 'rgba(201, 154, 85, 0.14)',

  // Text — warm ivory ramp
  textPrimary: '#EFE9DE',
  textSecondary: '#B2A99B',
  textTertiary: '#8A8174',

  // Attendance statuses — four distinct hues harmonized to the warm ramp
  statusTaught: '#4CC38A',
  statusTaughtSurface: 'rgba(76, 195, 138, 0.15)',
  statusStudentCancelled: '#49B5B8',
  statusStudentCancelledSurface: 'rgba(73, 181, 184, 0.15)',
  statusTeacherCancelled: '#E55D5B',
  statusTeacherCancelledSurface: 'rgba(229, 93, 91, 0.15)',
  statusMutualSkipped: '#D89F45',
  statusMutualSkippedSurface: 'rgba(216, 159, 69, 0.15)',
} as const;

// Desaturated warm-ramp equivalents of the 6 stored student/group accent colors
// so avatars harmonize with espresso-charcoal without changing Firestore values.
export const AVATAR_PALETTE_MAP: Record<string, string> = {
  '#A855F7': '#6B5A8E', // muted plum
  '#38BDF8': '#3D6E85', // muted slate blue
  '#34D399': '#2E7259', // muted forest sage
  '#FBBF24': '#987236', // muted antique brass
  '#F472B6': '#8E556B', // muted rosewood
  '#FB923C': '#9A5F3D', // muted terracotta
};

export const AVATAR_FALLBACK_COLOR = '#3F6A5B';

export function resolveAvatarColor(storedHex?: string | null): string {
  if (!storedHex) return AVATAR_FALLBACK_COLOR;
  const normalized = storedHex.toUpperCase();
  return AVATAR_PALETTE_MAP[normalized] ?? storedHex;
}

export const Fonts = {
  // Interface family: Inter
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
  // Editorial display serif: Newsreader (main titles & hero earnings figure)
  serifMedium: 'Newsreader_500Medium',
  serifSemiBold: 'Newsreader_600SemiBold',
  // Ledger monospace: IBM Plex Mono (dates, rates, chart axes, receipt meta)
  mono: 'IBMPlexMono_400Regular',
  monoMedium: 'IBMPlexMono_500Medium',
} as const;

export const Typography = {
  // Editorial serif display reserved for the main hero ledger figure
  display: {
    fontFamily: Fonts.serifSemiBold,
    fontSize: 40,
    lineHeight: 46,
    letterSpacing: -0.6,
    color: Colors.textPrimary,
    fontVariant: ['tabular-nums'] as ('tabular-nums')[],
  },
  // Editorial serif title for key top-level screen titles
  titleSerif: {
    fontFamily: Fonts.serifMedium,
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: -0.3,
    color: Colors.textPrimary,
  },
  h1: { fontFamily: Fonts.semibold, fontSize: 21, lineHeight: 27, color: Colors.textPrimary },
  h2: { fontFamily: Fonts.semibold, fontSize: 15, lineHeight: 20, color: Colors.textPrimary },
  body: { fontFamily: Fonts.regular, fontSize: 15, lineHeight: 22, color: Colors.textPrimary },
  bodyMedium: { fontFamily: Fonts.medium, fontSize: 15, lineHeight: 22, color: Colors.textPrimary },
  caption: { fontFamily: Fonts.regular, fontSize: 13, lineHeight: 18, color: Colors.textSecondary },
  micro: { fontFamily: Fonts.regular, fontSize: 12, lineHeight: 16, color: Colors.textTertiary },
  mono: {
    fontFamily: Fonts.monoMedium,
    fontSize: 12,
    lineHeight: 16,
    color: Colors.textSecondary,
    fontVariant: ['tabular-nums'] as ('tabular-nums')[],
  },
} as const;

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  page: 20,
  xl: 24,
  xxl: 32,
  xxxl: 40,
  huge: 48,
} as const;

export const Radius = {
  sm: 8,
  md: 12,
  lg: 16,
  full: 999,
} as const;

export const Elevation = {
  card: {
    shadowColor: '#000000',
    shadowOpacity: 0.24,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
} as const;

export const Motion = {
  duration: 240,
  transitionFast: 150,
  slideOffset: 8,
} as const;

export const CURRENCY_SYMBOL = '$';
