import React, { useState, useEffect } from 'react';
import { View, StyleSheet, Text, ScrollView, TouchableOpacity, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSelector } from 'react-redux';
import { RootState } from '../store';
import { tvClient } from '../api/tvClient';
import { useTheme } from '../theme/useTheme';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from '../i18n/useTranslation';

export const TVRemoteScreen = () => {
  const { t } = useTranslation();
  const { isDark, colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isNarrow = width < 360;
  const dpadSize = isNarrow ? 176 : 200;
  const tvIp = useSelector((state: RootState) => state.settings.tvIp);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (tvIp) {
      tvClient.connect(
        tvIp,
        () => setConnected(true),
        () => setConnected(false)
      );
    }
    return () => {
      tvClient.disconnect();
    };
  }, [tvIp]);

  const handleCommand = (key: string) => {
    tvClient.sendKey(key);
  };

  const RemoteBtn = ({ icon, text, onPress, color, textColor, flex = 1, height = 50, textSize, style }: any) => (
    <TouchableOpacity
      style={[
        styles.baseBtn,
        {
          backgroundColor: color ?? colors.surface,
          borderColor: colors.border,
          flex,
          height,
        },
        !isDark && !color && styles.lightBtnShadow,
        style,
      ]}
      onPress={onPress}
      activeOpacity={0.7}
    >
      {icon && <Ionicons name={icon} size={22} color={textColor ?? colors.text} />}
      {text && (
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          style={[
            styles.btnText,
            { color: textColor ?? colors.text, marginTop: icon ? 4 : 0 },
            textSize ? { fontSize: textSize } : null,
          ]}
        >
          {text}
        </Text>
      )}
    </TouchableOpacity>
  );

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={[
        styles.content,
        {
          paddingTop: Math.max(insets.top, 12) + 12,
          paddingHorizontal: isNarrow ? 14 : 24,
        },
      ]}
    >

      {/* Üst Kısım: Güç, Kaynak */}
      <View style={styles.row}>
        <RemoteBtn icon="power" text="POWER" onPress={() => handleCommand('KEY_POWER')} color="rgba(239, 68, 68, 0.15)" textColor={colors.danger} />
        <RemoteBtn icon="log-in-outline" text="SOURCE" onPress={() => handleCommand('KEY_SOURCE')} color="rgba(59, 130, 246, 0.15)" textColor={colors.primary} />
      </View>

      {/* Numpad */}
      <View style={[styles.sectionContainer, { backgroundColor: colors.surfaceSubtle, borderColor: colors.border }]}>
        <View style={styles.row}>
          <RemoteBtn text="1" onPress={() => handleCommand('KEY_1')} textSize={20} />
          <RemoteBtn text="2" onPress={() => handleCommand('KEY_2')} textSize={20} />
          <RemoteBtn text="3" onPress={() => handleCommand('KEY_3')} textSize={20} />
        </View>
        <View style={styles.row}>
          <RemoteBtn text="4" onPress={() => handleCommand('KEY_4')} textSize={20} />
          <RemoteBtn text="5" onPress={() => handleCommand('KEY_5')} textSize={20} />
          <RemoteBtn text="6" onPress={() => handleCommand('KEY_6')} textSize={20} />
        </View>
        <View style={styles.row}>
          <RemoteBtn text="7" onPress={() => handleCommand('KEY_7')} textSize={20} />
          <RemoteBtn text="8" onPress={() => handleCommand('KEY_8')} textSize={20} />
          <RemoteBtn text="9" onPress={() => handleCommand('KEY_9')} textSize={20} />
        </View>
        <View style={styles.row}>
          <RemoteBtn text="-" onPress={() => handleCommand('KEY_MINUS')} textSize={20} />
          <RemoteBtn text="0" onPress={() => handleCommand('KEY_0')} textSize={20} />
          <RemoteBtn text="PRE-CH" onPress={() => handleCommand('KEY_PRECH')} />
        </View>
      </View>

      {/* Ses ve Kanal Kontrolleri */}
      <View style={[styles.volChContainer, { gap: isNarrow ? 12 : 24 }]}>
        <View style={[styles.rocker, { backgroundColor: colors.surface, borderColor: colors.border }, !isDark && styles.lightBtnShadow]}>
          <TouchableOpacity style={styles.rockerBtn} onPress={() => handleCommand('KEY_VOLUP')}>
            <Ionicons name="add" size={26} color={colors.text} />
          </TouchableOpacity>
          <View style={[styles.rockerMiddle, { borderColor: colors.border }]}>
            <Text style={[styles.rockerLabel, { color: colors.textMuted }]}>VOL</Text>
          </View>
          <TouchableOpacity style={styles.rockerBtn} onPress={() => handleCommand('KEY_VOLDOWN')}>
            <Ionicons name="remove" size={26} color={colors.text} />
          </TouchableOpacity>
        </View>

        <View style={styles.muteColumn}>
          <RemoteBtn icon="volume-mute" onPress={() => handleCommand('KEY_MUTE')} flex={0} height={50} style={{ width: 60, marginBottom: 12 }} />
          <RemoteBtn text="CH LIST" onPress={() => handleCommand('KEY_CH_LIST')} flex={0} height={50} style={{ width: 60 }} />
        </View>

        <View style={[styles.rocker, { backgroundColor: colors.surface, borderColor: colors.border }, !isDark && styles.lightBtnShadow]}>
          <TouchableOpacity style={styles.rockerBtn} onPress={() => handleCommand('KEY_CHUP')}>
            <Ionicons name="chevron-up" size={26} color={colors.text} />
          </TouchableOpacity>
          <View style={[styles.rockerMiddle, { borderColor: colors.border }]}>
            <Text style={[styles.rockerLabel, { color: colors.textMuted }]}>CH</Text>
          </View>
          <TouchableOpacity style={styles.rockerBtn} onPress={() => handleCommand('KEY_CHDOWN')}>
            <Ionicons name="chevron-down" size={26} color={colors.text} />
          </TouchableOpacity>
        </View>
      </View>

      {/* MENU - SMART - GUIDE */}
      <View style={styles.row}>
        <RemoteBtn icon="menu" text="MENU" onPress={() => handleCommand('KEY_MENU')} />
        <RemoteBtn icon="apps" text="SMART" onPress={() => handleCommand('KEY_HOME')} color="rgba(16, 185, 129, 0.15)" textColor={colors.accentText} />
        <RemoteBtn icon="list" text="GUIDE" onPress={() => handleCommand('KEY_GUIDE')} />
      </View>

      {/* D-Pad Block */}
      <View style={[styles.dpadSection, { backgroundColor: colors.surfaceSubtle, borderColor: colors.border }]}>
        <View style={[styles.row, { justifyContent: 'space-between', paddingHorizontal: 16, gap: 16 }]}>
          <RemoteBtn text="TOOLS" onPress={() => handleCommand('KEY_TOOLS')} flex={1} height={44} style={{ borderRadius: 22 }} />
          <RemoteBtn text="INFO" onPress={() => handleCommand('KEY_INFO')} flex={1} height={44} style={{ borderRadius: 22 }} />
        </View>

        <View style={[styles.dpadOuter, { width: dpadSize, height: dpadSize, borderRadius: dpadSize / 2, backgroundColor: colors.surface, borderColor: colors.border }, !isDark && styles.lightBtnShadow]}>
          <View style={styles.dpadRow}>
            <TouchableOpacity style={styles.dpadBtn} onPress={() => handleCommand('KEY_UP')}>
              <Ionicons name="chevron-up" size={32} color={colors.text} />
            </TouchableOpacity>
          </View>
          <View style={[styles.dpadRow, { justifyContent: 'space-between', width: '100%', paddingHorizontal: 8 }]}>
            <TouchableOpacity style={styles.dpadBtn} onPress={() => handleCommand('KEY_LEFT')}>
              <Ionicons name="chevron-back" size={32} color={colors.text} />
            </TouchableOpacity>
            <TouchableOpacity style={[styles.dpadCenter, { backgroundColor: colors.surfaceSubtle, borderColor: colors.borderStrong }]} onPress={() => handleCommand('KEY_ENTER')}>
              <Text style={[styles.dpadCenterText, { color: colors.text }]}>OK</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.dpadBtn} onPress={() => handleCommand('KEY_RIGHT')}>
              <Ionicons name="chevron-forward" size={32} color={colors.text} />
            </TouchableOpacity>
          </View>
          <View style={styles.dpadRow}>
            <TouchableOpacity style={styles.dpadBtn} onPress={() => handleCommand('KEY_DOWN')}>
              <Ionicons name="chevron-down" size={32} color={colors.text} />
            </TouchableOpacity>
          </View>
        </View>

        <View style={[styles.row, { justifyContent: 'space-between', paddingHorizontal: 16, gap: 16 }]}>
          <RemoteBtn icon="return-up-back" text="RETURN" onPress={() => handleCommand('KEY_RETURN')} flex={1} height={44} style={{ borderRadius: 22 }} />
          <RemoteBtn icon="exit" text="EXIT" onPress={() => handleCommand('KEY_EXIT')} flex={1} height={44} style={{ borderRadius: 22 }} />
        </View>
      </View>

      {/* Renkli Butonlar */}
      <View style={[styles.row, { marginTop: 10 }]}>
        <RemoteBtn text="A" color="rgba(239, 68, 68, 0.2)" textColor="#EF4444" height={40} style={{ borderRadius: 20 }} />
        <RemoteBtn text="B" color="rgba(16, 185, 129, 0.2)" textColor="#10B981" height={40} style={{ borderRadius: 20 }} />
        <RemoteBtn text="C" color="rgba(234, 179, 8, 0.2)" textColor="#D97706" height={40} style={{ borderRadius: 20 }} />
        <RemoteBtn text="D" color="rgba(59, 130, 246, 0.2)" textColor="#3B82F6" height={40} style={{ borderRadius: 20 }} />
      </View>

      {/* Medya Kontrolleri */}
      <View style={[styles.sectionContainer, { backgroundColor: colors.surfaceSubtle, borderColor: colors.border }]}>
        <View style={styles.row}>
          <RemoteBtn icon="play-back" onPress={() => handleCommand('KEY_REWIND')} height={45} />
          <RemoteBtn icon="pause" onPress={() => handleCommand('KEY_PAUSE')} height={45} />
          <RemoteBtn icon="play-forward" onPress={() => handleCommand('KEY_FF')} height={45} />
        </View>
        <View style={styles.row}>
          <RemoteBtn icon="play" onPress={() => handleCommand('KEY_PLAY')} height={45} />
          <RemoteBtn icon="stop" onPress={() => handleCommand('KEY_STOP')} height={45} />
        </View>
      </View>

      <Text style={[styles.statusText, { color: connected ? colors.accentText : colors.danger, textAlign: 'center', marginTop: 10 }]}>
        {connected ? t('tvRemote.connected') : t('tvRemote.waiting')}
      </Text>

    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    paddingBottom: 40,
    alignItems: 'center',
  },
  sectionContainer: {
    width: '100%',
    padding: 16,
    borderRadius: 24,
    marginBottom: 20,
    borderWidth: 1,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 12,
    marginBottom: 12,
    width: '100%',
  },
  baseBtn: {
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 16,
    borderWidth: 1,
  },
  lightBtnShadow: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 1,
  },
  btnText: {
    fontSize: 11,
    fontWeight: 'bold',
  },
  volChContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
    marginTop: 10,
    gap: 24,
    width: '100%',
  },
  rocker: {
    borderRadius: 30,
    width: 65,
    height: 140,
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
  },
  rockerBtn: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    width: '100%',
  },
  rockerMiddle: {
    borderTopWidth: 1,
    borderBottomWidth: 1,
    width: '80%',
    alignItems: 'center',
    paddingVertical: 12,
  },
  rockerLabel: {
    fontSize: 12,
    fontWeight: 'bold',
  },
  muteColumn: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  dpadSection: {
    width: '100%',
    alignItems: 'center',
    paddingVertical: 20,
    borderRadius: 32,
    marginVertical: 20,
    borderWidth: 1,
  },
  dpadOuter: {
    width: 200,
    height: 200,
    borderRadius: 100,
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    paddingVertical: 12,
    marginVertical: 20,
  },
  dpadRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  dpadBtn: {
    width: 50,
    height: 50,
    justifyContent: 'center',
    alignItems: 'center',
  },
  dpadCenter: {
    width: 66,
    height: 66,
    borderRadius: 33,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
  },
  dpadCenterText: {
    fontSize: 15,
    fontWeight: 'bold',
  },
  statusText: {
    fontSize: 13,
    fontWeight: '600',
  },
});
