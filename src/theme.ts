import { Platform, type ViewStyle } from 'react-native';

export const theme = {
  fonts: {
    regular: 'PlusJakartaSans_400Regular',
    medium: 'PlusJakartaSans_500Medium',
    semibold: 'PlusJakartaSans_600SemiBold',
    bold: 'PlusJakartaSans_700Bold',
  },
  colors: {
    bg: '#F8FAF8',
    surface: '#FFFFFF',
    surfaceMuted: '#F2F5F3',
    forest: '#0D2B1D',
    forestMid: '#17412D',
    emerald: '#2E6F56',
    lime: '#B8F230',
    limeSoft: '#EEFCD1',
    text: '#0F1A14',
    textSecondary: '#526058',
    textMuted: '#8A9690',
    border: '#E7ECE9',
    primary: '#0D2B1D',
    primaryLight: '#EEFCD1',
    primaryDark: '#0D2B1D',
    accent: '#D97706',
    accentLight: '#FEF3C7',
    success: '#16803C',
    successLight: '#DCFCE7',
    danger: '#DC2626',
    dangerLight: '#FEE2E2',
    missedBg: '#F2F5F3',
    missedText: '#8A9690',
  },
  spacing: {
    xs: 4,
    sm: 8,
    md: 12,
    lg: 16,
    xl: 24,
    xxl: 32,
  },
  radius: {
    sm: 10,
    md: 16,
    lg: 22,
    xl: 28,
    full: 999,
  },
  shadows: {
    card: Platform.select<ViewStyle>({
      ios: {
        shadowColor: '#0D2B1D',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.05,
        shadowRadius: 16,
      },
      android: {
        elevation: 2,
      },
      default: {},
    }) as ViewStyle,
    floating: Platform.select<ViewStyle>({
      ios: {
        shadowColor: '#0D2B1D',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.22,
        shadowRadius: 20,
      },
      android: {
        elevation: 8,
      },
      default: {},
    }) as ViewStyle,
  },
};
