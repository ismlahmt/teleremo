import React from 'react';
import { createBottomTabNavigator, BottomTabBar } from '@react-navigation/bottom-tabs';
import { NavigationContainer, DarkTheme, DefaultTheme } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { useSelector } from 'react-redux';
import { RootState } from '../store';
import { AdBanner } from '../components/AdBanner';

import { MediaScreen } from '../screens/MediaScreen';
import { SystemScreen } from '../screens/SystemScreen';
import { SettingsScreen } from '../screens/SettingsScreen';
import { ModeSelectionScreen } from '../screens/ModeSelectionScreen';
import { TVRemoteScreen } from '../screens/TVRemoteScreen';
import { TVSettingsScreen } from '../screens/TVSettingsScreen';
import { useTheme } from '../theme/useTheme';
import { View } from 'react-native';
import { useTranslation } from '../i18n/useTranslation';

const Tab = createBottomTabNavigator();

const PCTabNavigator = () => {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <Tab.Navigator
      tabBar={(tabBarProps) => (
        <View style={{ backgroundColor: colors.surface }}>
          <AdBanner />
          <BottomTabBar {...tabBarProps} />
        </View>
      )}
      screenOptions={(props) => ({
        headerShown: false,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.tabBarBorder,
          elevation: 0,
        },
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarIcon: ({ focused, color, size }) => {
          let iconName: keyof typeof Ionicons.glyphMap = 'help';
          if (props.route.name === 'Medya') {
            iconName = focused ? 'play-circle' : 'play-circle-outline';
          } else if (props.route.name === 'Sistem') {
            iconName = focused ? 'desktop' : 'desktop-outline';
          } else if (props.route.name === 'Ayarlar') {
            iconName = focused ? 'settings' : 'settings-outline';
          }
          return <Ionicons name={iconName} size={size} color={color} />;
        },
      })}
    >
      <Tab.Screen name="Medya" component={MediaScreen} options={{ tabBarLabel: t('tabs.media') }} />
      <Tab.Screen name="Sistem" component={SystemScreen} options={{ tabBarLabel: t('tabs.system') }} />
      <Tab.Screen name="Ayarlar" component={SettingsScreen} options={{ tabBarLabel: t('tabs.settings') }} />
    </Tab.Navigator>
  );
};

const TVTabNavigator = () => {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <Tab.Navigator
      tabBar={(tabBarProps) => (
        <View style={{ backgroundColor: colors.surface }}>
          <AdBanner />
          <BottomTabBar {...tabBarProps} />
        </View>
      )}
      screenOptions={(props) => ({
        headerShown: false,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.tabBarBorder,
          elevation: 0,
        },
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarIcon: ({ focused, color, size }) => {
          let iconName: keyof typeof Ionicons.glyphMap = 'help';
          if (props.route.name === 'TV Kumanda') {
            iconName = focused ? 'tv' : 'tv-outline';
          } else if (props.route.name === 'Ayarlar') {
            iconName = focused ? 'settings' : 'settings-outline';
          }
          return <Ionicons name={iconName} size={size} color={color} />;
        },
      })}
    >
      <Tab.Screen name="TV Kumanda" component={TVRemoteScreen} options={{ tabBarLabel: t('tabs.tvRemote') }} />
      <Tab.Screen name="Ayarlar" component={TVSettingsScreen} options={{ tabBarLabel: t('tabs.settings') }} />
    </Tab.Navigator>
  );
};

export const AppNavigator = () => {
  const appMode = useSelector((state: RootState) => state.settings.appMode);
  const { isDark } = useTheme();

  return (
    <NavigationContainer theme={isDark ? DarkTheme : DefaultTheme}>
      {appMode === null ? (
        <ModeSelectionScreen />
      ) : (
        <View style={{ flex: 1 }}>
          {appMode === 'PC' ? <PCTabNavigator /> : <TVTabNavigator />}
        </View>
      )}
    </NavigationContainer>
  );
};
