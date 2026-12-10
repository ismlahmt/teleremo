import React, { useEffect, useRef, useState } from 'react';
import {
  View, StyleSheet, Text, TouchableOpacity,
  ActivityIndicator, FlatList, Modal, TextInput, ScrollView, useWindowDimensions
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDispatch, useSelector } from 'react-redux';
import { saveToken, setTvIp, setTvProtocol } from '../store/settingsSlice';
import { RootState } from '../store';
import { useTheme } from '../theme/useTheme';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, NavigationProp } from '@react-navigation/native';
import { ClientIdentity, DiscoveredTV, scanForTVs, tvClient, TVProtocol } from '../api/tvClient';
import { LanguageSelector } from '../components/LanguageSelector';
import { useTranslation } from '../i18n/useTranslation';

export const TVSettingsScreen = () => {
  const dispatch = useDispatch();
  const { t } = useTranslation();
  const { isDark, colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isNarrow = width < 360;
  const currentTvIp = useSelector((state: RootState) => state.settings.tvIp);
  const savedTokens = useSelector((state: RootState) => state.settings.savedTokens);

  const [scanning, setScanning] = useState(false);
  const [foundTVs, setFoundTVs] = useState<DiscoveredTV[]>([]);
  const [scanMessage, setScanMessage] = useState('');

  const [loading, setLoading] = useState(false);
  const [successModalVisible, setSuccessModalVisible] = useState(false);
  const [errorModalVisible, setErrorModalVisible] = useState(false);
  const [pinModalVisible, setPinModalVisible] = useState(false);
  const [tvPin, setTvPin] = useState('');
  const [tvPinLength, setTvPinLength] = useState(6);
  const [tvPinAlphanumeric, setTvPinAlphanumeric] = useState(true);
  const [tvPinError, setTvPinError] = useState('');
  const [pinSubmitting, setPinSubmitting] = useState(false);
  const [selectedTV, setSelectedTV] = useState<{ ip: string; name: string; protocol?: TVProtocol; brandLabel?: string } | null>(null);
  const [manualIp, setManualIp] = useState('');
  const cancelScanRef = useRef<(() => void) | null>(null);

  const navigation = useNavigation<NavigationProp<any>>();

  useEffect(() => {
    return () => {
      cancelScanRef.current?.();
      cancelScanRef.current = null;
    };
  }, []);

  const scanNetwork = async () => {
    cancelScanRef.current?.();
    cancelScanRef.current = null;
    setScanning(true);
    setFoundTVs([]);
    setScanMessage(t('settings.scanning'));

    try {
      const cancel = await scanForTVs({
        onFound: (tvs) => {
          setFoundTVs(tvs);
          setScanMessage(t('settings.devicesFound', { count: tvs.length }));
        },
        onComplete: (tvs) => {
          setScanning(false);
          setFoundTVs(tvs);
          setScanMessage(tvs.length === 0 ? t('tvSettings.noTv') : t('settings.devicesFound', { count: tvs.length }));
        },
        onError: (err) => {
          setScanning(false);
          setScanMessage(t('tvSettings.scanStartError', { msg: err?.message || t('tvSettings.unknownError') }));
        },
      });
      cancelScanRef.current = cancel;
    } catch (error: any) {
      setScanning(false);
      if (error?.message === 'NO_WIFI') {
        setScanMessage(t('settings.noWifi'));
      } else if (error?.message?.includes('createSocket')) {
        setScanMessage(t('tvSettings.udpError'));
      } else {
        setScanMessage(t('tvSettings.scanStartError', { msg: error?.message || t('tvSettings.unknownError') }));
      }
    }
  };

  const handleConnect = (tv: { ip: string; name: string; protocol?: TVProtocol; brandLabel?: string }) => {
    setLoading(true);
    setSelectedTV(tv);
    setTvPin('');
    setTvPinError('');
    setPinSubmitting(false);

    let clientIdentity: ClientIdentity | undefined;
    const rawIdentity = savedTokens['tv_androidtv_identity'];
    if (rawIdentity) {
      try {
        clientIdentity = JSON.parse(rawIdentity);
      } catch {}
    }

    tvClient.connect({
      ip: tv.ip,
      protocol: tv.protocol,
      savedToken: savedTokens[`tv_${tv.ip}`],
      clientIdentity,
      onConnected: (info) => {
        setLoading(false);
        setPinSubmitting(false);
        setPinModalVisible(false);
        dispatch(setTvIp(tv.ip));
        dispatch(setTvProtocol(info.protocol));
        if (info.token) {
          dispatch(saveToken({ ip: `tv_${tv.ip}`, token: info.token }));
        }
        if (info.clientIdentity) {
          dispatch(
            saveToken({
              ip: 'tv_androidtv_identity',
              token: JSON.stringify(info.clientIdentity),
            })
          );
        }
        setSuccessModalVisible(true);
      },
      onPinRequired: (info) => {
        setLoading(false);
        setPinSubmitting(false);
        setTvPin('');
        setTvPinError('');
        setTvPinLength(info?.pinLength ?? 6);
        setTvPinAlphanumeric(info?.alphanumeric ?? true);
        setPinModalVisible(true);
      },
      onPinError: () => {
        setPinSubmitting(false);
        setTvPinError(t('tvSettings.invalidTvPin'));
      },
      onError: () => {
        setLoading(false);
        setPinSubmitting(false);
        setPinModalVisible(false);
        setErrorModalVisible(true);
      },
    });
  };

  const handleSubmitTvPin = () => {
    const clean = tvPin.trim().toUpperCase();
    if (clean.length < tvPinLength || pinSubmitting) return;
    setPinSubmitting(true);
    setTvPinError('');
    tvClient.submitPin(clean);
  };

  const handleCloseTvPinModal = () => {
    setPinModalVisible(false);
    setPinSubmitting(false);
    setTvPin('');
    setTvPinError('');
    tvClient.disconnect();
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
      <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.headerTitle, { color: colors.text }]}>{t('tvSettings.title')}</Text>

      {currentTvIp ? (
        <View style={styles.currentIpCard}>
          <Text style={[styles.currentIpLabel, { color: colors.textMuted }]}>{t('tvSettings.savedIp')}</Text>
          <Text style={styles.currentIpText}>{currentTvIp}</Text>
        </View>
      ) : null}

      <View
        style={[
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.border, shadowColor: colors.shadowColor },
          !isDark && styles.lightShadow,
        ]}
      >
        <Text style={[styles.label, { color: colors.text }]}>{t('tvSettings.autoScan')}</Text>
        <TouchableOpacity style={[styles.button, { backgroundColor: colors.accent }]} onPress={scanNetwork} disabled={scanning}>
          {scanning
            ? <ActivityIndicator color="#fff" />
            : <>
                <Ionicons name="search-outline" size={22} color="#fff" style={{ marginRight: 8 }} />
                <Text style={styles.buttonText}>{t('tvSettings.findTv')}</Text>
              </>
          }
        </TouchableOpacity>

        {scanMessage !== '' && <Text style={[styles.scanMsgText, { color: colors.textMuted }]}>{scanMessage}</Text>}

        <FlatList
          data={foundTVs}
          scrollEnabled={false}
          keyExtractor={item => item.ip}
          style={{ marginTop: foundTVs.length > 0 ? 16 : 0 }}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={[styles.serverItem, { backgroundColor: colors.surfaceSubtle, borderColor: colors.border }]}
              onPress={() => handleConnect(item)}
              disabled={loading}
            >
              <Ionicons name="tv-outline" size={24} color={colors.accent} />
              <View style={styles.serverInfo}>
                <Text style={[styles.serverName, { color: colors.text }]}>{item.name}</Text>
                <Text style={[styles.serverIp, { color: colors.textMuted }]}>{item.ip} · {item.brandLabel}</Text>
              </View>
              {loading && selectedTV?.ip === item.ip ? (
                <ActivityIndicator color={colors.accent} size="small" />
              ) : (
                <Ionicons name="link-outline" size={22} color={colors.textMuted} />
              )}
            </TouchableOpacity>
          )}
        />
        <View style={[styles.manualIpContainer, { borderTopColor: colors.border }]}>
          <Text style={[styles.label, { color: colors.text }]}>{t('tvSettings.manualIp')}</Text>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1, backgroundColor: colors.surfaceSubtle, borderRadius: 12, paddingHorizontal: 16, justifyContent: 'center', borderWidth: 1, borderColor: colors.borderStrong }}>
              <TextInput
                style={{ color: colors.text, height: 48 }}
                placeholder={t('tvSettings.ipPlaceholder')}
                placeholderTextColor={colors.textMuted}
                value={manualIp}
                onChangeText={setManualIp}
                keyboardType="numeric"
              />
            </View>
            <TouchableOpacity
              style={[styles.button, { backgroundColor: colors.primary, paddingHorizontal: isNarrow ? 14 : 20, flexShrink: 0 }]}
              onPress={() => handleConnect({ ip: manualIp.trim(), name: t('tvSettings.unknownTv') })}
              disabled={loading || manualIp.trim().length < 7}
            >
              <Text numberOfLines={1} style={styles.buttonText}>{t('tvSettings.connect')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>

      <LanguageSelector />

      {/* ─── ANDROID TV PIN MODALI ─────────────────── */}
      <Modal
        visible={pinModalVisible}
        transparent
        animationType="fade"
        onRequestClose={handleCloseTvPinModal}
      >
        <View style={[styles.successModalOverlay, { backgroundColor: colors.modalOverlay }]}>
          <View style={[styles.successModalCard, { backgroundColor: colors.modalCard, borderColor: colors.border }]}>
            <Ionicons name="key-outline" size={52} color={colors.accent} style={{ alignSelf: 'center', marginBottom: 12 }} />
            <Text style={[styles.modalTitle, { color: colors.text, fontSize: 22 }]}>{t('tvSettings.tvPinPairTitle')}</Text>
            <Text style={[styles.modalSubtitle, { color: colors.textMuted, fontSize: 14, marginTop: 8, marginBottom: 20 }]}>
              {t('tvSettings.enterTvPin', { count: String(tvPinLength) })}
            </Text>

            <TextInput
              style={{
                backgroundColor: colors.surfaceSubtle,
                borderColor: tvPinError ? '#EF4444' : colors.borderStrong,
                borderWidth: 1,
                borderRadius: 14,
                color: colors.text,
                fontSize: 22,
                fontWeight: 'bold',
                letterSpacing: 6,
                textAlign: 'center',
                height: 54,
                marginBottom: 12,
              }}
              value={tvPin}
              onChangeText={(txt) => {
                const pattern = tvPinAlphanumeric ? /[^0-9a-fA-F]/g : /[^0-9]/g;
                setTvPin(txt.replace(pattern, '').toUpperCase().slice(0, tvPinLength));
                setTvPinError('');
              }}
              placeholder={tvPinAlphanumeric ? t('tvSettings.tvPinPlaceholder') : '1234'}
              placeholderTextColor={colors.textMuted}
              keyboardType={tvPinAlphanumeric ? 'default' : 'number-pad'}
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={tvPinLength}
            />

            {tvPinError !== '' && (
              <Text style={{ color: '#EF4444', fontSize: 13, textAlign: 'center', marginBottom: 12, fontWeight: '600' }}>
                {tvPinError}
              </Text>
            )}

            <View style={{ flexDirection: 'row', gap: 12, marginTop: 8 }}>
              <TouchableOpacity
                style={[styles.button, { flex: 1, backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.borderStrong }]}
                onPress={handleCloseTvPinModal}
              >
                <Text style={{ color: colors.textMuted, fontWeight: '600', fontSize: 16 }}>{t('settings.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.button, { flex: 1, backgroundColor: colors.accent, opacity: tvPin.length < tvPinLength || pinSubmitting ? 0.5 : 1 }]}
                onPress={handleSubmitTvPin}
                disabled={tvPin.length < tvPinLength || pinSubmitting}
              >
                {pinSubmitting
                  ? <ActivityIndicator color="#fff" size="small" />
                  : <Text style={styles.buttonText}>{t('tvSettings.connect')}</Text>}
              </TouchableOpacity>
            </View>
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
              {t('tvSettings.successTvSubtitle', { name: selectedTV?.name || '' })}
            </Text>

            <TouchableOpacity
              style={styles.successBtn}
              onPress={() => {
                setSuccessModalVisible(false);
                navigation.navigate('TV Kumanda');
              }}>
              <Text style={styles.successBtnText}>{t('settings.startUsing')}</Text>
              <Ionicons name="arrow-forward" size={20} color="#fff" style={{ marginLeft: 8 }} />
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ─── HATA MODALI ────────────────────────── */}
      <Modal
        visible={errorModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setErrorModalVisible(false)}
      >
        <View style={[styles.successModalOverlay, { backgroundColor: colors.modalOverlay }]}>
          <View style={[styles.successModalCard, { backgroundColor: colors.modalCard, borderColor: '#EF4444' }]}>
            <Ionicons name="close-circle" size={90} color="#EF4444" style={{ alignSelf: 'center', marginBottom: 20 }} />
            <Text style={[styles.modalTitle, { color: '#EF4444', fontSize: 28 }]}>{t('tvSettings.errorTitle')}</Text>
            <Text style={[styles.modalSubtitle, { color: colors.textMuted, fontSize: 16, marginTop: 8, marginBottom: 24, textAlign: 'center' }]}>
              {t('tvSettings.errorSubtitle')}
            </Text>

            <TouchableOpacity
              style={[styles.successBtn, { backgroundColor: '#EF4444', shadowColor: '#EF4444' }]}
              onPress={() => setErrorModalVisible(false)}>
              <Text style={styles.successBtnText}>{t('tvSettings.ok')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Cihaz Değiştirme Butonu */}
      <TouchableOpacity
        style={styles.switchDeviceBtn}
        onPress={() => {
           tvClient.disconnect();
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
    marginBottom: 24,
  },
  currentIpCard: {
    backgroundColor: 'rgba(16,185,129,0.1)',
    padding: 16,
    borderRadius: 16,
    marginBottom: 20,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(16,185,129,0.3)',
  },
  currentIpLabel: {
    fontSize: 14,
    marginRight: 8,
  },
  currentIpText: {
    color: '#10B981',
    fontSize: 16,
    fontWeight: 'bold',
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
    padding: 16,
    borderRadius: 14,
    marginBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
  },
  serverInfo: {
    flex: 1,
    marginLeft: 16,
  },
  serverName: {
    fontWeight: 'bold',
    fontSize: 16,
  },
  serverIp: {
    fontSize: 12,
    marginTop: 4,
  },
  manualIpContainer: {
    marginTop: 20,
    paddingTop: 20,
    borderTopWidth: 1,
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
  successBtn: {
    backgroundColor: '#10B981',
    paddingVertical: 18,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    width: '100%',
    marginTop: 16,
  },
  successBtnText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 18,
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
