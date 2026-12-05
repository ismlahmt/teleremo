import React from 'react';
import { View, StyleSheet, Text, ScrollView, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RemoteButton } from '../components/RemoteButton';
import { sendCommand } from '../api/client';
import { useTheme } from '../theme/useTheme';
import { useTranslation } from '../i18n/useTranslation';

export const SystemScreen = () => {
  const { t } = useTranslation();
  const { isDark, colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();

  const isCompact = height - insets.top < 660;
  const isNarrow = width < 360;

  const handleCommand = async (endpoint: string) => {
    try {
      await sendCommand(`system/${endpoint}`);
    } catch (e) {
      // Hata yönetimi
    }
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={[
        styles.content,
        {
          paddingTop: Math.max(insets.top, 12) + 16,
          paddingBottom: 24,
          paddingHorizontal: isNarrow ? 16 : 24,
        },
      ]}
      showsVerticalScrollIndicator={false}
      bounces={false}
    >
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        style={[styles.headerTitle, { color: colors.text, fontSize: isCompact ? 24 : 28 }]}
      >
        {t('system.title')}
      </Text>
      <Text
        style={[
          styles.headerSubtitle,
          { color: colors.textMuted, marginBottom: isCompact ? 22 : 36 },
        ]}
      >
        {t('system.subtitle')}
      </Text>

      <View style={[styles.controlsContainer, { paddingHorizontal: isNarrow ? 6 : 20 }]}>
        <RemoteButton
          iconName="albums-outline"
          size={isCompact ? 'normal' : 'large'}
          label={t('system.switchApp')}
          onPress={() => handleCommand('alt_tab')}
          color={colors.accent}
          style={[
            styles.bigButton,
            {
              padding: isCompact ? 22 : 36,
              marginBottom: isCompact ? 14 : 20,
              backgroundColor: isDark ? 'rgba(16, 185, 129, 0.1)' : '#DFF5EC',
              borderColor: colors.accent,
              borderWidth: isDark ? 1 : 1.5,
            },
          ]}
        />

        <RemoteButton
          iconName="volume-mute"
          size={isCompact ? 'normal' : 'large'}
          label={t('system.mute')}
          onPress={() => handleCommand('mute')}
          color={colors.danger}
          style={[
            styles.bigButton,
            {
              padding: isCompact ? 22 : 36,
              marginBottom: isCompact ? 14 : 20,
              backgroundColor: isDark ? 'rgba(239, 68, 68, 0.1)' : '#FCE8E8',
              borderColor: colors.danger,
              borderWidth: isDark ? 1 : 1.5,
            },
          ]}
        />

        <View style={styles.row}>
          <RemoteButton
            iconName="volume-low"
            onPress={() => handleCommand('vol_down')}
            color={colors.text}
            style={[styles.flexBtn, { padding: isCompact ? 16 : 24 }]}
          />
          <RemoteButton
            iconName="volume-high"
            onPress={() => handleCommand('vol_up')}
            color={colors.text}
            style={[styles.flexBtn, { padding: isCompact ? 16 : 24 }]}
          />
        </View>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  headerTitle: {
    fontWeight: 'bold',
    textAlign: 'center',
  },
  headerSubtitle: {
    fontSize: 14,
    textAlign: 'center',
  },
  controlsContainer: {
    width: '100%',
  },
  bigButton: {
    borderRadius: 28,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  flexBtn: {
    flex: 1,
    marginHorizontal: 8,
  },
});
