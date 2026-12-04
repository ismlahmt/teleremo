import React, { useRef } from 'react';
import { View, StyleSheet, Text } from 'react-native';
import { RemoteButton } from '../components/RemoteButton';
import { sendCommand } from '../api/client';
import { useTheme } from '../theme/useTheme';
import { useTranslation } from '../i18n/useTranslation';

export const MediaScreen = () => {
  const { t } = useTranslation();
  const { isDark, colors } = useTheme();
  const intervalRef = useRef<any>(null);

  const handleCommand = async (endpoint: string) => {
    try {
      await sendCommand(`media/${endpoint}`);
    } catch (e) {
      // Hata yönetimi
    }
  };

  const startRepeatingCommand = (endpoint: string) => {
    handleCommand(endpoint);
    intervalRef.current = setInterval(() => {
      handleCommand(endpoint);
    }, 200);
  };

  const stopRepeatingCommand = () => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Text style={[styles.headerTitle, { color: colors.text, marginBottom: 30 }]}>{t('media.title')}</Text>

      {/* Üst Kısım: Uygulama İçi Ses */}
      <View style={styles.row}>
        <RemoteButton iconName="volume-medium-outline" label={t('media.volDown')} onPress={() => handleCommand('vol_down')} color={colors.text} style={styles.flexBtn} />
        <RemoteButton iconName="volume-mute-outline" label={t('media.mute')} onPress={() => handleCommand('mute')} color={colors.danger} style={styles.flexBtn} />
        <RemoteButton iconName="volume-high-outline" label={t('media.volUp')} onPress={() => handleCommand('vol_up')} color={colors.text} style={styles.flexBtn} />
      </View>
      <Text style={[styles.sectionLabel, { color: colors.textMuted }]}>{t('media.appVolume')}</Text>

      {/* Alt Kısım: Oynatma Kontrolleri */}
      <View style={styles.playbackContainer}>
        <RemoteButton
          iconName="play-back-outline"
          label={t('media.backward')}
          onPressIn={() => startRepeatingCommand('backward')}
          onPressOut={stopRepeatingCommand}
          color={colors.text}
          style={styles.playbackBtn}
        />
        <RemoteButton
          iconName="pause-circle-outline"
          size="large"
          onPress={() => handleCommand('play_pause')}
          color={colors.accent}
          style={[
            styles.playPauseBtn,
            {
              backgroundColor: isDark ? 'rgba(16, 185, 129, 0.15)' : '#DFF5EC',
              borderColor: colors.accent,
              borderWidth: isDark ? 1 : 1.5,
            },
          ]}
        />
        <RemoteButton
          iconName="play-forward-outline"
          label={t('media.forward')}
          onPressIn={() => startRepeatingCommand('forward')}
          onPressOut={stopRepeatingCommand}
          color={colors.text}
          style={styles.playbackBtn}
        />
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
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  flexBtn: {
    flex: 1,
    marginHorizontal: 8,
  },
  sectionLabel: {
    textAlign: 'center',
    marginBottom: 40,
    fontSize: 12,
  },
  playbackContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  playbackBtn: {
    flex: 1,
    marginHorizontal: 6,
    borderRadius: 16,
    padding: 12,
  },
  playPauseBtn: {
    flex: 1.5,
    aspectRatio: 1,
    marginHorizontal: 10,
    borderRadius: 100,
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
  },
});
