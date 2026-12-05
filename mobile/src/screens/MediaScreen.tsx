import React, { useRef } from 'react';
import { View, StyleSheet, Text, ScrollView, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RemoteButton } from '../components/RemoteButton';
import { sendCommand } from '../api/client';
import { useTheme } from '../theme/useTheme';
import { useTranslation } from '../i18n/useTranslation';

export const MediaScreen = () => {
  const { t } = useTranslation();
  const { isDark, colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const intervalRef = useRef<any>(null);

  const isCompact = height - insets.top < 640;
  const isNarrow = width < 360;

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
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={[
        styles.content,
        {
          paddingTop: Math.max(insets.top, 12) + 16,
          paddingBottom: 24,
          paddingHorizontal: isNarrow ? 14 : 24,
        },
      ]}
      showsVerticalScrollIndicator={false}
      bounces={false}
    >
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        style={[
          styles.headerTitle,
          {
            color: colors.text,
            fontSize: isCompact ? 24 : 28,
            marginBottom: isCompact ? 20 : 30,
          },
        ]}
      >
        {t('media.title')}
      </Text>

      {/* Üst Kısım: Uygulama İçi Ses */}
      <View style={styles.row}>
        <RemoteButton iconName="volume-medium-outline" label={t('media.volDown')} onPress={() => handleCommand('vol_down')} color={colors.text} style={[styles.flexBtn, isCompact && styles.compactBtn]} />
        <RemoteButton iconName="volume-mute-outline" label={t('media.mute')} onPress={() => handleCommand('mute')} color={colors.danger} style={[styles.flexBtn, isCompact && styles.compactBtn]} />
        <RemoteButton iconName="volume-high-outline" label={t('media.volUp')} onPress={() => handleCommand('vol_up')} color={colors.text} style={[styles.flexBtn, isCompact && styles.compactBtn]} />
      </View>
      <Text style={[styles.sectionLabel, { color: colors.textMuted, marginBottom: isCompact ? 24 : 40 }]}>{t('media.appVolume')}</Text>

      {/* Alt Kısım: Oynatma Kontrolleri */}
      <View style={[styles.playbackContainer, { paddingHorizontal: isNarrow ? 4 : 16 }]}>
        <RemoteButton
          iconName="play-back-outline"
          label={t('media.backward')}
          onPressIn={() => startRepeatingCommand('backward')}
          onPressOut={stopRepeatingCommand}
          color={colors.text}
          style={[styles.playbackBtn, isCompact && styles.compactPlaybackBtn]}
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
          style={[styles.playbackBtn, isCompact && styles.compactPlaybackBtn]}
        />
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
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  flexBtn: {
    flex: 1,
    marginHorizontal: 6,
  },
  compactBtn: {
    padding: 14,
  },
  sectionLabel: {
    textAlign: 'center',
    fontSize: 12,
  },
  playbackContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  playbackBtn: {
    flex: 1,
    marginHorizontal: 6,
    borderRadius: 16,
    padding: 12,
  },
  compactPlaybackBtn: {
    padding: 10,
  },
  playPauseBtn: {
    flex: 1.5,
    aspectRatio: 1,
    marginHorizontal: 10,
    borderRadius: 100,
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
  },
});
