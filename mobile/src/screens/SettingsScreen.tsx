import React, { useState, useCallback } from 'react';
import {
  View, StyleSheet, Text, TouchableOpacity,
  ActivityIndicator, Modal, Switch, ScrollView, useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDispatch, useSelector } from 'react-redux';
import { setServerIp, saveToken } from '../store/settingsSlice';
import { RootState } from '../store';
import { useTheme } from '../theme/useTheme';
import * as Network from 'expo-network';
import axios from 'axios';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, NavigationProp } from '@react-navigation/native';
import { LanguageSelector } from '../components/LanguageSelector';
import { useTranslation } from '../i18n/useTranslation';
import { updateClockOffset } from '../api/client';
import {
  computeX25519SharedHex,
  generateEphemeralX25519,
  hmacSha256Hex,
  sha256Hex,
  xorHex,
} from '../utils/cryptoLite';

interface FoundServer {
  ip: string;
  hostname: string;
}

const NUMPAD_KEYS = ['1','2','3','4','5','6','7','8','9','','0','del'];

export const SettingsScreen = () => {
  const dispatch = useDispatch();
  const { t } = useTranslation();
  const { isDark, colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const isCompact = height < 660;
  const isNarrow = width < 360;
  const pinBoxWidth = isNarrow ? 48 : 58;
  const pinBoxHeight = isCompact ? 48 : 58;
  const numpadKeyHeight = isCompact ? 40 : 48;
  const numpadDigitSize = isCompact ? 20 : 24;
  const currentIp = useSelector((state: RootState) => state.settings.serverIp);
  const [ipInput, setIpInput] = useState(currentIp);

  const [scanning, setScanning] = useState(false);
  const [foundServers, setFoundServers] = useState<FoundServer[]>([]);
  const [scanMessage, setScanMessage] = useState('');

  const [pinModalVisible, setPinModalVisible] = useState(false);
  const [selectedServer, setSelectedServer] = useState<FoundServer | null>(null);
  const [pin, setPin] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [pinError, setPinError] = useState('');
  const [loading, setLoading] = useState(false);
  const [successModalVisible, setSuccessModalVisible] = useState(false);

  const navigation = useNavigation<NavigationProp<any>>();

  // ─── Numpad ────────────────────────────────────────────
  const onKey = useCallback((key: string) => {
    if (key === 'del') {
      setPin(p => p.slice(0, -1));
      setPinError('');
    } else if (key !== '' && pin.length < 4) {
      setPin(p => p + key);
      setPinError('');
    }
  }, [pin]);

  // ─── Network scan ──────────────────────────────────────
  const scanNetwork = async () => {
    setScanning(true);
    setFoundServers([]);
    setScanMessage(t('settings.scanning'));
    try {
      const ip = await Network.getIpAddressAsync();
      if (!ip || ip === '0.0.0.0') {
        setScanMessage(t('settings.noWifi'));
        setScanning(false);
        return;
      }
      const parts = ip.split('.');
      const subnet = `${parts[0]}.${parts[1]}.${parts[2]}`;
      const found: FoundServer[] = [];
      const promises = [];
      for (let i = 1; i <= 254; i++) {
        const testIp = `${subnet}.${i}`;
        promises.push(
          axios.get(`http://${testIp}:3000/api/discovery`, { timeout: 1500 })
            .then(res => {
              if (res.data?.hostname) {
                updateClockOffset(testIp, res.data?.serverTime);
                found.push({ ip: testIp, hostname: res.data.hostname });
              }
            })
            .catch(() => {})
        );
      }
      await Promise.all(promises);
      setFoundServers(found);
      setScanMessage(found.length === 0 ? t('settings.noServer') : t('settings.devicesFound', { count: found.length }));
    } catch {
      setScanMessage(t('settings.scanError'));
    }
    setScanning(false);
  };

  const openPinModal = (server: FoundServer) => {
    setSelectedServer(server);
    setPin('');
    setPinError('');
    setLoading(false);
    setPinModalVisible(true);
  };

  const closePinModal = () => {
    setPin('');
    setPinError('');
    setPinModalVisible(false);
  };

  const handleConnect = async () => {
    if (!selectedServer || pin.length < 4 || loading) return;
    setLoading(true);
    setPinError('');
    try {
      const challengeRes = await axios.get(
        `http://${selectedServer.ip}:3000/api/pair/challenge`,
        { timeout: 3000 }
      );
      const { challenge, serverPub, serverTime } = challengeRes.data || {};
      if (typeof challenge !== 'string' || typeof serverPub !== 'string') {
        throw new Error('Invalid challenge response');
      }

      const kp = generateEphemeralX25519();
      const sharedHex = computeX25519SharedHex(kp.privateHex, serverPub);
      const pinProof = hmacSha256Hex(sharedHex, `PIN:${pin}:${challenge}`);

      const res = await axios.post(
        `http://${selectedServer.ip}:3000/api/verify_pin`,
        {
          challenge,
          clientPub: kp.publicHex,
          pinProof,
        },
        { timeout: 3000 }
      );

      const { tokenId, encryptedKey, serverTime: verifiedServerTime } = res.data || {};
      if (typeof tokenId !== 'string' || typeof encryptedKey !== 'string') {
        throw new Error('Invalid verify response');
      }

      const keyMaskHex = sha256Hex(`${sharedHex}:${challenge}:key`);
      const secret = xorHex(encryptedKey, keyMaskHex);
      const activeServerTime = verifiedServerTime ?? serverTime ?? Date.now();
      const offset = activeServerTime - Date.now();
      updateClockOffset(selectedServer.ip, activeServerTime);

      dispatch(
        saveToken({
          ip: selectedServer.ip,
          token: JSON.stringify({ id: tokenId, key: secret, offset }),
        })
      );
      dispatch(setServerIp(selectedServer.ip));
      setIpInput(selectedServer.ip);
      setPinModalVisible(false);
      setPin('');
      setSuccessModalVisible(true);
    } catch (e: any) {
      setPin('');
      const status = e.response?.status;
      setPinError(
        status === 401
          ? t('settings.wrongPin')
          : status === 403
          ? t('settings.singleDeviceLocked')
          : status === 429
          ? t('settings.tooManyAttempts')
          : t('settings.connError')
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={[
        styles.scrollContent,
        {
          paddingTop: Math.max(insets.top, 12) + 12,
          paddingBottom: 32,
          paddingHorizontal: isNarrow ? 16 : 24,
        },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.headerTitle, { color: colors.text, marginBottom: isCompact ? 20 : 28 }]}>
        {t('settings.title')}
      </Text>

      <View
        style={[
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.border, shadowColor: colors.shadowColor },
          !isDark && styles.lightShadow,
        ]}
      >
        <Text style={[styles.label, { color: colors.text }]}>{t('settings.autoScan')}</Text>
        <TouchableOpacity style={[styles.button, styles.scanBtn, { backgroundColor: colors.accent }]} onPress={scanNetwork} disabled={scanning}>
          {scanning
            ? <ActivityIndicator color="#fff" />
            : <>
                <Ionicons name="wifi-outline" size={22} color="#fff" style={{ marginRight: 8 }} />
                <Text style={styles.buttonText}>{t('settings.findDevice')}</Text>
              </>
          }
        </TouchableOpacity>

        {scanMessage !== '' && <Text style={[styles.scanMsgText, { color: colors.textMuted }]}>{scanMessage}</Text>}

        {foundServers.length > 0 && (
          <ScrollView style={{ marginTop: 16, maxHeight: 200 }} nestedScrollEnabled showsVerticalScrollIndicator={false}>
            {foundServers.map((item) => (
              <TouchableOpacity key={item.ip} style={styles.serverItem} onPress={() => openPinModal(item)}>
                <Ionicons name="desktop-outline" size={22} color={colors.accent} />
                <Text style={[styles.serverName, { color: colors.text }]}>{item.hostname}</Text>
                <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
              </TouchableOpacity>
            ))}
          </ScrollView>
        )}
      </View>

      <LanguageSelector />

      {/* ─── PIN MODALI ────────────────────────────── */}
      <Modal visible={pinModalVisible} transparent animationType="slide" onRequestClose={closePinModal}>
        <View style={[styles.modalOverlay, { backgroundColor: colors.modalOverlay }]}>
          <View
            style={[
              styles.modalCard,
              {
                backgroundColor: colors.modalCard,
                borderColor: colors.border,
                maxHeight: Math.round(height * 0.92),
                paddingHorizontal: isNarrow ? 16 : 24,
                paddingBottom: Math.max(insets.bottom + 12, 16),
              },
            ]}
          >
            <ScrollView showsVerticalScrollIndicator={false} bounces={false}>

              {/* Başlık */}
              <View style={styles.modalHeader}>
                <Text style={[styles.modalTitle, { color: colors.text }]}>{selectedServer?.hostname}</Text>
                <Text style={[styles.modalSubtitle, { color: colors.textMuted }]}>{t('settings.enterPin')}</Text>
                <View style={styles.lockHintRow}>
                  <Ionicons name="shield-checkmark-outline" size={13} color={colors.textMuted} />
                  <Text style={[styles.lockHintText, { color: colors.textMuted }]}>{t('settings.pinLockNote')}</Text>
                </View>
              </View>

              {/* PIN kutuları */}
              <View style={[styles.pinRow, { gap: isNarrow ? 8 : 12 }]}>
                {[0,1,2,3].map(i => {
                  const filled = i < pin.length;
                  const active = i === pin.length;
                  return (
                    <View
                      key={i}
                      style={[
                        styles.pinBox,
                        {
                          width: pinBoxWidth,
                          height: pinBoxHeight,
                          borderColor: colors.borderStrong,
                          backgroundColor: colors.pinBoxBg,
                        },
                        active && styles.pinBoxActive,
                        filled && styles.pinBoxFilled,
                      ]}
                    >
                      {pin[i] ? <Text style={styles.pinDigit}>{pin[i]}</Text> : null}
                    </View>
                  );
                })}
              </View>

              {/* Hata */}
              {pinError !== '' && (
                <View style={styles.errorRow}>
                  <Ionicons name="alert-circle" size={16} color="#EF4444" />
                  <Text style={styles.errorText}>{pinError}</Text>
                </View>
              )}

              {/* Numpad */}
              <View style={styles.numpad}>
                {NUMPAD_KEYS.map((key, idx) => {
                  if (key === '') return <View key={idx} style={[styles.numpadKey, { height: numpadKeyHeight }]} />;
                  if (key === 'del') return (
                    <TouchableOpacity key={idx} style={[styles.numpadKey, { height: numpadKeyHeight }]} onPress={() => onKey('del')} activeOpacity={0.6}>
                      <Ionicons name="backspace-outline" size={isCompact ? 22 : 26} color={colors.textMuted} />
                    </TouchableOpacity>
                  );
                  return (
                    <TouchableOpacity key={key} style={[styles.numpadKey, { height: numpadKeyHeight }]} onPress={() => onKey(key)} activeOpacity={0.6}>
                      <Text style={[styles.numpadDigit, { color: colors.numpadText, fontSize: numpadDigitSize }]}>{key}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Beni hatırla */}
              <View style={styles.rememberRow}>
                <Text style={[styles.rememberText, { color: colors.textSecondary }]}>{t('settings.rememberMe')}</Text>
                <Switch
                  value={rememberMe}
                  onValueChange={setRememberMe}
                  thumbColor={colors.accent}
                  trackColor={{ true: 'rgba(16,185,129,0.4)', false: isDark ? '#334' : '#CBD5E1' }}
                />
              </View>

              {/* Butonlar */}
              <View style={styles.actionRow}>
                <TouchableOpacity style={[styles.cancelBtn, { borderColor: colors.borderStrong }]} onPress={closePinModal}>
                  <Text style={[styles.cancelBtnText, { color: colors.textMuted }]}>{t('settings.cancel')}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.connectBtn, { backgroundColor: colors.accent }, (pin.length < 4 || loading) && styles.connectBtnDisabled]}
                  onPress={handleConnect}
                  disabled={pin.length < 4 || loading}
                >
                  {loading
                    ? <ActivityIndicator color="#fff" size="small" />
                    : <Text style={styles.connectBtnText}>{t('settings.connect')}</Text>
                  }
                </TouchableOpacity>
              </View>

            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ─── BAŞARI MODALI ────────────────────────── */}
      <Modal
        visible={successModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setSuccessModalVisible(false)}
      >
        <View style={[styles.successModalOverlay, { backgroundColor: colors.modalOverlay }]}>
          <View style={[styles.successModalCard, { backgroundColor: colors.modalCard }]}>
            <Ionicons name="checkmark-circle" size={90} color="#10B981" style={{ alignSelf: 'center', marginBottom: 20 }} />
            <Text style={[styles.modalTitle, { color: '#10B981', fontSize: 28 }]}>{t('settings.successTitle')}</Text>
            <Text style={[styles.modalSubtitle, { color: colors.textMuted, fontSize: 16, marginTop: 8, marginBottom: 24 }]}>
              {t('settings.successPcSubtitle', { name: selectedServer?.hostname || '' })}
            </Text>

            <TouchableOpacity
              style={styles.successBtn}
              onPress={() => {
                setSuccessModalVisible(false);
                navigation.navigate('Medya');
              }}>
              <Text style={styles.successBtnText}>{t('settings.startUsing')}</Text>
              <Ionicons name="arrow-forward" size={20} color="#fff" style={{ marginLeft: 8 }} />
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Cihaz Değiştirme Butonu */}
      <TouchableOpacity
        style={styles.switchDeviceBtn}
        onPress={() => {
           import('../store/settingsSlice').then(module => {
             dispatch(module.setAppMode(null));
           });
        }}
      >
        <Ionicons name="swap-horizontal" size={20} color={colors.textMuted} />
        <Text style={[styles.switchDeviceBtnText, { color: colors.textMuted }]}>{t('settings.switchDevice')}</Text>
      </TouchableOpacity>

    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: 'bold',
    textAlign: 'center',
  },
  card: {
    padding: 20,
    borderRadius: 20,
    borderWidth: 1,
  },
  lightShadow: {
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.05,
    shadowRadius: 16,
    elevation: 2,
  },
  label: {
    marginBottom: 12,
    fontWeight: '600',
  },
  button: {
    padding: 16,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  },
  scanBtn: {
    elevation: 4,
  },
  buttonText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 16,
    letterSpacing: 0.5,
  },
  scanMsgText: {
    marginTop: 12,
    textAlign: 'center',
    fontSize: 13,
  },
  serverItem: {
    backgroundColor: 'rgba(16,185,129,0.08)',
    padding: 16,
    borderRadius: 14,
    marginBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(16,185,129,0.22)',
  },
  serverName: {
    fontWeight: 'bold',
    fontSize: 16,
    marginLeft: 12,
    flex: 1,
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  modalCard: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 22,
    borderTopWidth: 1,
  },
  modalHeader: {
    alignItems: 'center',
    marginBottom: 14,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '800',
    textAlign: 'center',
  },
  modalSubtitle: {
    fontSize: 13,
    textAlign: 'center',
    marginTop: 4,
  },
  lockHintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    marginTop: 6,
  },
  lockHintText: {
    fontSize: 11.5,
    textAlign: 'center',
    flexShrink: 1,
  },
  pinRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginBottom: 14,
  },
  pinBox: {
    borderRadius: 14,
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  pinBoxActive: {
    borderColor: '#10B981',
    backgroundColor: 'rgba(16,185,129,0.08)',
  },
  pinBoxFilled: {
    borderColor: 'rgba(16,185,129,0.45)',
    backgroundColor: 'rgba(16,185,129,0.06)',
  },
  pinDigit: {
    color: '#10B981',
    fontSize: 26,
    fontWeight: '700',
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginBottom: 8,
  },
  errorText: {
    color: '#EF4444',
    fontSize: 13,
    fontWeight: '600',
    flexShrink: 1,
    textAlign: 'center',
  },
  numpad: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginBottom: 12,
  },
  numpadKey: {
    width: '33.33%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  numpadDigit: {
    fontWeight: '500',
  },
  rememberRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  rememberText: {
    fontSize: 15,
    fontWeight: '500',
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
    borderWidth: 1,
  },
  cancelBtnText: {
    fontWeight: '600',
    fontSize: 16,
  },
  connectBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    elevation: 4,
  },
  connectBtnDisabled: {
    opacity: 0.35,
  },
  connectBtnText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 16,
  },
  successModalOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  successModalCard: {
    paddingHorizontal: 24,
    paddingVertical: 32,
    borderRadius: 24,
    width: '100%',
    maxWidth: 400,
    borderWidth: 2,
    borderColor: 'rgba(16, 185, 129, 0.3)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 20,
    elevation: 10,
  },
  successBtn: {
    backgroundColor: '#10B981',
    paddingVertical: 18,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    width: '100%',
    marginTop: 16,
    shadowColor: '#10B981',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 15,
    elevation: 8,
  },
  successBtnText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 18,
    letterSpacing: 1,
  },
  switchDeviceBtn: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 28,
    padding: 12,
  },
  switchDeviceBtnText: {
    fontSize: 14,
    marginLeft: 8,
    fontWeight: '500',
  },
});
