import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { AppLanguage } from '../i18n/translations';
import { ThemeMode } from '../theme/colors';
import { TVProtocol } from '../api/tv/types';
import { PersistedSettings } from './storage';

export type AppMode = 'PC' | 'TV' | null;

interface SettingsState {
  serverIp: string;
  savedTokens: Record<string, string>; // IP -> Token eşleşmesi
  appMode: AppMode;
  tvIp: string;
  tvProtocol: TVProtocol | '';
  language: AppLanguage;
  theme: ThemeMode;
}

const initialState: SettingsState = {
  serverIp: '',
  savedTokens: {},
  appMode: null,
  tvIp: '',
  tvProtocol: '',
  language: 'en',
  theme: 'light',
};

const settingsSlice = createSlice({
  name: 'settings',
  initialState,
  reducers: {
    hydrateSettings: (state, action: PayloadAction<PersistedSettings>) => {
      const p = action.payload;
      if (p.language) state.language = p.language;
      if (p.theme) state.theme = p.theme;
      if (p.serverIp !== undefined) state.serverIp = p.serverIp;
      if (p.savedTokens) state.savedTokens = p.savedTokens;
      if (p.tvIp !== undefined) state.tvIp = p.tvIp;
      if (p.tvProtocol !== undefined) state.tvProtocol = p.tvProtocol;
    },
    setServerIp: (state, action: PayloadAction<string>) => {
      state.serverIp = action.payload;
    },
    saveToken: (state, action: PayloadAction<{ip: string, token: string}>) => {
      state.savedTokens[action.payload.ip] = action.payload.token;
    },
    setAppMode: (state, action: PayloadAction<AppMode>) => {
      state.appMode = action.payload;
    },
    setTvIp: (state, action: PayloadAction<string>) => {
      state.tvIp = action.payload;
    },
    setTvProtocol: (state, action: PayloadAction<TVProtocol | ''>) => {
      state.tvProtocol = action.payload;
    },
    setLanguage: (state, action: PayloadAction<AppLanguage>) => {
      state.language = action.payload;
    },
    setTheme: (state, action: PayloadAction<ThemeMode>) => {
      state.theme = action.payload;
    },
  },
});

export const { hydrateSettings, setServerIp, saveToken, setAppMode, setTvIp, setTvProtocol, setLanguage, setTheme } = settingsSlice.actions;
export default settingsSlice.reducer;
