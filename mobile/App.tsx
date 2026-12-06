import React, { useEffect, useState } from 'react';
import { Provider } from 'react-redux';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import mobileAds from 'react-native-google-mobile-ads';
import { store, enableSettingsPersistence } from './src/store';
import { hydrateSettings } from './src/store/settingsSlice';
import { loadPersistedSettings } from './src/store/storage';
import { AppNavigator } from './src/navigation/AppNavigator';
import { useTheme } from './src/theme/useTheme';

const AppContent = () => {
  const { isDark } = useTheme();
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      mobileAds()
        .initialize()
        .catch(() => {});
    } catch {
      // Desteklenmeyen ortamlarda başlangıcı engellemez
    }
  }, []);

  useEffect(() => {
    let active = true;
    const safetyTimer = setTimeout(() => {
      if (!active) return;
      enableSettingsPersistence();
      setHydrated(true);
    }, 400);

    loadPersistedSettings()
      .then((saved) => {
        if (!active) return;
        store.dispatch(hydrateSettings(saved));
      })
      .catch(() => {})
      .finally(() => {
        clearTimeout(safetyTimer);
        if (!active) return;
        enableSettingsPersistence();
        setHydrated(true);
      });

    return () => {
      active = false;
      clearTimeout(safetyTimer);
    };
  }, []);

  if (!hydrated) {
    return <View style={{ flex: 1, backgroundColor: '#E9EEF5' }} />;
  }

  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <AppNavigator />
    </>
  );
};

export default function App() {
  return (
    <SafeAreaProvider>
      <Provider store={store}>
        <AppContent />
      </Provider>
    </SafeAreaProvider>
  );
}
