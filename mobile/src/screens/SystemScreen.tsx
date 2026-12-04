import React from 'react';
import { View, StyleSheet, Text } from 'react-native';
import { RemoteButton } from '../components/RemoteButton';
import { sendCommand } from '../api/client';
import { useTheme } from '../theme/useTheme';
import { useTranslation } from '../i18n/useTranslation';

export const SystemScreen = () => {
  const { t } = useTranslation();
  const { isDark, colors } = useTheme();

  const handleCommand = async (endpoint: string) => {
    try {
      await sendCommand(`system/${endpoint}`);
    } catch (e) {
      // Hata yönetimi
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Text style={[styles.headerTitle, { color: colors.text }]}>{t('system.title')}</Text>
      <Text style={[styles.headerSubtitle, { color: colors.textMuted }]}>{t('system.subtitle')}</Text>

      <View style={styles.controlsContainer}>
        <RemoteButton
          iconName="albums-outline"
          size="large"
          label={t('system.switchApp')}
          onPress={() => handleCommand('alt_tab')}
          color={colors.accent}
          style={[
            styles.bigButton,
            {
              backgroundColor: isDark ? 'rgba(16, 185, 129, 0.1)' : '#DFF5EC',
              borderColor: colors.accent,
              borderWidth: isDark ? 1 : 1.5,
            },
          ]}
        />

        <RemoteButton
          iconName="volume-mute"
          size="large"
          label={t('system.mute')}
          onPress={() => handleCommand('mute')}
          color={colors.danger}
          style={[
            styles.bigButton,
            {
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
            style={styles.flexBtn}
          />
          <RemoteButton
            iconName="volume-high"
            onPress={() => handleCommand('vol_up')}
            color={colors.text}
            style={styles.flexBtn}
          />
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 24,
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: 'bold',
    textAlign: 'center',
  },
  headerSubtitle: {
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 40,
  },
  controlsContainer: {
    paddingHorizontal: 20,
  },
  bigButton: {
    padding: 40,
    marginBottom: 20,
    borderRadius: 30,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  flexBtn: {
    flex: 1,
    marginHorizontal: 8,
    padding: 24,
  },
});
