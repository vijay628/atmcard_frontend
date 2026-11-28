// src/theme.ts
import { Platform } from 'react-native';

export const COLORS = {
  navy: '#002060',
  navyDark: '#001540',
  orange: '#f16623',
  orangeLight: '#fff3ec',
  bg: '#f4f6fa',
  surface: '#ffffff',
  border: '#e2e8f0',
  textPrimary: '#0f172a',
  textSecondary: '#64748b',
  success: '#15803d',
  successBg: '#dcfce7',
  warning: '#b45309',
  warningBg: '#fef3c7',
  danger: '#b91c1c',
  dangerBg: '#fee2e2',
  muted: '#475569',
  mutedBg: '#e2e8f0',
};

export const CARD_SHADOW = Platform.select({
  ios: {
    shadowColor: '#002060',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
  },
  android: {
    elevation: 4,
  },
  default: {
    shadowColor: '#002060',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
  },
});