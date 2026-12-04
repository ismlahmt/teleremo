import { useSelector } from 'react-redux';
import { RootState } from '../store';
import { getThemeColors } from './colors';

export const useTheme = () => {
  const theme = useSelector((state: RootState) => state.settings.theme);
  const isDark = theme === 'dark';
  const themeColors = getThemeColors(theme);

  return {
    theme,
    isDark,
    colors: themeColors,
  };
};
