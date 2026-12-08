import { configureStore } from '@reduxjs/toolkit';
import settingsReducer from './settingsSlice';
import { savePersistedSettings } from './storage';

export const store = configureStore({
  reducer: {
    settings: settingsReducer,
  },
});

let lastSavedSnapshot = '';
let persistenceEnabled = false;

export const enableSettingsPersistence = () => {
  persistenceEnabled = true;
};

store.subscribe(() => {
  if (!persistenceEnabled) return;
  const { language, theme, serverIp, savedTokens, tvIp, tvProtocol } = store.getState().settings;
  const payload = { language, theme, serverIp, savedTokens, tvIp, tvProtocol };
  const serialized = JSON.stringify(payload);
  if (serialized !== lastSavedSnapshot) {
    lastSavedSnapshot = serialized;
    savePersistedSettings(payload);
  }
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
