import React, { useState } from 'react';
import {
  View, StyleSheet, Text, TouchableOpacity,
  ActivityIndicator, FlatList, Modal, TextInput, ScrollView, useWindowDimensions
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDispatch, useSelector } from 'react-redux';
import { setTvIp } from '../store/settingsSlice';
import { RootState } from '../store';
import { useTheme } from '../theme/useTheme';
import * as Network from 'expo-network';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, NavigationProp } from '@react-navigation/native';
import { tvClient } from '../api/tvClient';
import { LanguageSelector } from '../components/LanguageSelector';
import { useTranslation } from '../i18n/useTranslation';

interface FoundTV {
  ip: string;
  name: string;
}

export const TVSettingsScreen = () => {
  const dispatch = useDispatch();
  const { t } = useTranslation();
  const { isDark, colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isNarrow = width < 360;
  const currentTvIp = useSelector((state: RootState) => state.settings.tvIp);

  const [scanning, setScanning] = useState(false);
  const [foundTVs, setFoundTVs] = useState<FoundTV[]>([]);
  const [scanMessage, setScanMessage] = useState('');

  const [loading, setLoading] = useState(false);
  const [successModalVisible, setSuccessModalVisible] = useState(false);
  const [errorModalVisible, setErrorModalVisible] = useState(false);
  const [selectedTV, setSelectedTV] = useState<FoundTV | null>(null);
  const [manualIp, setManualIp] = useState('');

  const navigation = useNavigation<NavigationProp<any>>();

  const fetchWithTimeout = (url: string, timeout = 1000) => {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Timeout')), timeout);
      fetch(url)
        .then(response => {
          clearTimeout(timer);
          resolve(response);
        })
        .catch(err => {
          clearTimeout(timer);
          reject(err);
        });
    });
  };

  const scanNetwork = async () => {
    setScanning(true);
    setFoundTVs([]);
    setScanMessage(t('settings.scanning'));

    try {
      const ip = await Network.getIpAddressAsync();
      if (!ip || ip === '0.0.0.0') {
        setScanMessage(t('settings.noWifi'));
        setScanning(false);
        return;
      }

      const socket = require('react-native-udp').createSocket({ type: 'udp4', reuseAddress: true });
      const { Buffer } = require('buffer');
      const found: FoundTV[] = [];

      socket.bind(0, '0.0.0.0', () => {
        try {
          const searchMessage = Buffer.from(
            'M-SEARCH * HTTP/1.1\r\n' +
            'HOST: 239.255.255.250:1900\r\n' +
            'MAN: "ssdp:discover"\r\n' +
            'MX: 3\r\n' +
            'ST: ssdp:all\r\n' +
            '\r\n'
          );

          socket.send(searchMessage, 0, searchMessage.length, 1900, '239.255.255.250');
          socket.send(searchMessage, 0, searchMessage.length, 1900, '255.255.255.255');
        } catch (e) {
          console.warn('UDP Send error:', e);
        }
      });

      socket.on('message', (msg: any, rinfo: any) => {
        const response = msg.toString();
        if (response.includes('HTTP/1.1 200 OK') && rinfo.address !== ip) {
          const foundIp = rinfo.address;

          if (!found.find(t => t.ip === foundIp)) {
            found.push({ ip: foundIp, name: '...' });

            fetchWithTimeout(`http://${foundIp}:8001/api/v2/`, 1500)
              .then((res: any) => res.json())
              .then((data: any) => {
                if (data && data.name) {
                  setFoundTVs(prev => {
                    const filtered = prev.filter(t => t.ip !== foundIp);
                    const updated = [...filtered, { ip: foundIp, name: data.name }];
                    setScanMessage(t('settings.devicesFound', { count: updated.length }));
                    return updated;
                  });
                }
              })
              .catch(() => {
                const tvRegex = /tv|tizen|webos|bravia|roku|dial|mediarenderer|vizio|samsung|chromecast|google\s?cast|fire\s?os|fire\s?stick|shield|mi\s?box|hisense|vidaa|panasonic|viera|philips|tcl|xbox|playstation|android/i;
                const isTvHint = tvRegex.test(response);

                if (isTvHint) {
                  const locationMatch = response.match(/LOCATION:\s*(http:\/\/[^\r\n]+)/i);
                  if (locationMatch && locationMatch[1]) {
                    fetchWithTimeout(locationMatch[1].trim(), 2000)
                      .then((xmlRes: any) => xmlRes.text())
                      .then((xmlText: string) => {
                        const nameMatch = xmlText.match(/<friendlyName>(.*?)<\/friendlyName>/i);
                        const deviceName = (nameMatch && nameMatch[1]) ? nameMatch[1] : `Smart TV (${foundIp})`;
                        setFoundTVs(prev => {
                          const filtered = prev.filter(t => t.ip !== foundIp);
                          const updated = [...filtered, { ip: foundIp, name: deviceName }];
                          setScanMessage(t('settings.devicesFound', { count: updated.length }));
                          return updated;
                        });
                      })
                      .catch(() => {
                        setFoundTVs(prev => {
                          const filtered = prev.filter(t => t.ip !== foundIp);
                          const updated = [...filtered, { ip: foundIp, name: `Smart TV (${foundIp})` }];
                          setScanMessage(t('settings.devicesFound', { count: updated.length }));
                          return updated;
                        });
                      });
                  } else {
                    setFoundTVs(prev => {
                      const filtered = prev.filter(t => t.ip !== foundIp);
                      const updated = [...filtered, { ip: foundIp, name: `Smart TV (${foundIp})` }];
                      setScanMessage(t('settings.devicesFound', { count: updated.length }));
                      return updated;
                    });
                  }
                } else {
                  setFoundTVs(prev => prev.filter(t => t.ip !== foundIp));
                }
              });
          }
        }
      });

      socket.on('error', (err: any) => {
        console.warn('UDP Socket Error:', err);
      });

      setTimeout(() => {
        try {
          socket.close();
        } catch(e){}
        setScanning(false);
        setFoundTVs(prev => {
          if (prev.length === 0) setScanMessage(t('tvSettings.noTv'));
          return prev;
        });
      }, 4000);

    } catch (error: any) {
      console.warn("Scan Network Error:", error);
      if (error && error.message && error.message.includes('createSocket')) {
        setScanMessage(t('tvSettings.udpError'));
      } else {
        setScanMessage(t('tvSettings.scanStartError', { msg: error?.message || t('tvSettings.unknownError') }));
      }
      setScanning(false);
    }
  };

  const handleConnect = (tv: FoundTV) => {
    setLoading(true);
    setSelectedTV(tv);

    tvClient.connect(
      tv.ip,
      () => {
        setLoading(false);
        dispatch(setTvIp(tv.ip));
        setSuccessModalVisible(true);
      },
      () => {
        setLoading(false);
        setErrorModalVisible(true);
      }
    );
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
                <Text style={[styles.serverIp, { color: colors.textMuted }]}>{item.ip}</Text>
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
              onPress={() => handleConnect({ ip: manualIp, name: t('tvSettings.unknownTv') })}
              disabled={loading || manualIp.length < 7}
            >
              <Text numberOfLines={1} style={styles.buttonText}>{t('tvSettings.connect')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>

      <LanguageSelector />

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
