export const Colors = {
  // Base backgrounds — deep navy-black rather than neutral black, so glass
  // surfaces have something with actual depth to sit on top of.
  background: '#0B1120',
  backgroundAlt: '#0F172A',

  // Glass surfaces — layered ON TOP of BlurView to give the frosted panels
  // real "density" instead of looking like plain clear glass.
  surface: 'rgba(255, 255, 255, 0.06)',
  surfaceElevated: 'rgba(255, 255, 255, 0.10)',
  border: 'rgba(255, 255, 255, 0.10)',
  borderLight: 'rgba(255, 255, 255, 0.20)', // used on top edges to fake a light catch

  // Accents
  primary: '#A855F7', // neon purple
  primaryDim: 'rgba(168, 85, 247, 0.16)',
  secondary: '#38BDF8', // electric blue
  secondaryDim: 'rgba(56, 189, 248, 0.16)',

  // Text
  textPrimary: '#F8FAFC',
  textSecondary: '#94A3B8',
  textMuted: '#64748B',

  // Attendance status colors — used for calendar dots/backgrounds later
  success: '#34D399', // taught
  successDim: 'rgba(52, 211, 153, 0.16)',
  warning: '#FBBF24', // skipped
  warningDim: 'rgba(251, 191, 36, 0.16)',
  danger: '#F87171', // cancelled
  dangerDim: 'rgba(248, 113, 113, 0.16)',
} as const;

export const Fonts = {
  // Space Grotesk: reserved for big numbers and headlines — gives stat
  // figures a technical, premium character instead of default system type.
  displayMedium: 'SpaceGrotesk_500Medium',
  displaySemibold: 'SpaceGrotesk_600SemiBold',
  displayBold: 'SpaceGrotesk_700Bold',
  // Inter: everything else (labels, body copy, UI chrome) — built for
  // legibility at small sizes.
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
} as const;

export const Spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 40 } as const;
export const Radius = { sm: 12, md: 16, lg: 20, xl: 28, full: 999 } as const;

// Blur intensity is 1–100. Cards stay lighter so text keeps contrast; the
// tab bar can go heavier since nothing needs to be read through it.
export const Blur = { card: 35, tabBar: 55 } as const;

// Swap this for your local currency symbol (e.g. '৳', '£', '€') — every
// money value in the app reads from this one constant.
export const CURRENCY_SYMBOL = '$';
