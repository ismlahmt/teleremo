export type ThemeMode = 'light' | 'dark';

export interface ThemeColors {
  background: string;
  surface: string;
  surfaceHighlight: string;
  surfaceSubtle: string;
  modalCard: string;
  modalOverlay: string;
  border: string;
  borderStrong: string;
  primary: string;
  primaryDark: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  accent: string;
  accentText: string;
  danger: string;
  tabBarBorder: string;
  glassButtonBg: string;
  glassButtonBorder: string;
  pinBoxBg: string;
  numpadText: string;
  handleBar: string;
  shadowColor: string;
}

export const lightColors: ThemeColors = {
  background: '#E9EEF5',
  surface: '#F4F7FB',
  surfaceHighlight: '#E2E8F0',
  surfaceSubtle: 'rgba(15, 23, 42, 0.05)',
  modalCard: '#F4F7FB',
  modalOverlay: 'rgba(15, 23, 42, 0.48)',
  border: 'rgba(15, 23, 42, 0.09)',
  borderStrong: 'rgba(15, 23, 42, 0.16)',
  primary: '#2563EB',
  primaryDark: '#1D4ED8',
  text: '#0F172A',
  textSecondary: '#334155',
  textMuted: '#64748B',
  accent: '#10B981',
  accentText: '#059669',
  danger: '#EF4444',
  tabBarBorder: 'rgba(15, 23, 42, 0.09)',
  glassButtonBg: '#F4F7FB',
  glassButtonBorder: 'rgba(15, 23, 42, 0.10)',
  pinBoxBg: '#E6ECF4',
  numpadText: '#1E293B',
  handleBar: 'rgba(15, 23, 42, 0.18)',
  shadowColor: '#0F172A',
};

export const darkColors: ThemeColors = {
  background: '#0F172A',
  surface: '#1E293B',
  surfaceHighlight: '#334155',
  surfaceSubtle: 'rgba(255, 255, 255, 0.04)',
  modalCard: '#1E293B',
  modalOverlay: 'rgba(0, 0, 0, 0.75)',
  border: 'rgba(255, 255, 255, 0.06)',
  borderStrong: 'rgba(255, 255, 255, 0.12)',
  primary: '#3B82F6',
  primaryDark: '#2563EB',
  text: '#F8FAFC',
  textSecondary: '#CBD5E1',
  textMuted: '#94A3B8',
  accent: '#10B981',
  accentText: '#10B981',
  danger: '#EF4444',
  tabBarBorder: 'rgba(255, 255, 255, 0.05)',
  glassButtonBg: 'rgba(30, 41, 59, 0.4)',
  glassButtonBorder: 'rgba(255, 255, 255, 0.08)',
  pinBoxBg: 'rgba(255, 255, 255, 0.04)',
  numpadText: '#E2E8F0',
  handleBar: 'rgba(255, 255, 255, 0.15)',
  shadowColor: '#000000',
};

export const colors = lightColors;

export const getThemeColors = (mode: ThemeMode): ThemeColors =>
  mode === 'dark' ? darkColors : lightColors;
