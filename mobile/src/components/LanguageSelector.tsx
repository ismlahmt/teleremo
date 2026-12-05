import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useDispatch } from 'react-redux';
import { setLanguage, setTheme } from '../store/settingsSlice';
import { useTranslation } from '../i18n/useTranslation';
import { AppLanguage } from '../i18n/translations';
import { useTheme } from '../theme/useTheme';

interface LanguageModalProps {
  visible: boolean;
  onClose: () => void;
}

const LanguageModal: React.FC<LanguageModalProps> = ({ visible, onClose }) => {
  const dispatch = useDispatch();
  const { t, language, languages } = useTranslation();
  const { isDark, colors } = useTheme();
  const { height } = useWindowDimensions();

  const handleSelect = (code: AppLanguage) => {
    dispatch(setLanguage(code));
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={[styles.modalOverlay, { backgroundColor: colors.modalOverlay }]}>
        <View
          style={[
            styles.modalCard,
            {
              backgroundColor: colors.modalCard,
              borderColor: colors.borderStrong,
              shadowColor: colors.shadowColor,
              maxHeight: Math.round(height * 0.88),
            },
          ]}
        >
          <TouchableOpacity
            style={[styles.closeIconBtn, { backgroundColor: colors.surfaceSubtle }]}
            onPress={onClose}
            activeOpacity={0.7}
          >
            <Ionicons name="close" size={20} color={colors.textMuted} />
          </TouchableOpacity>

          <ScrollView showsVerticalScrollIndicator={false} bounces={false}>
            <View style={styles.modalHeader}>
              <View style={[styles.modalHeroIcon, { backgroundColor: 'rgba(16, 185, 129, 0.14)' }]}>
                <Ionicons name="globe-outline" size={26} color={colors.accent} />
              </View>
              <Text style={[styles.modalTitle, { color: colors.text }]}>
                {t('settings.languageModalTitle')}
              </Text>
              <Text style={[styles.modalSubtitle, { color: colors.textMuted }]}>
                {t('settings.languageModalSubtitle')}
              </Text>
            </View>

            <View style={styles.langGrid}>
              {languages.map((item) => {
                const isSelected = item.code === language;
                return (
                  <TouchableOpacity
                    key={item.code}
                    style={[
                      styles.langTile,
                      {
                        backgroundColor: isSelected
                          ? 'rgba(16, 185, 129, 0.10)'
                          : colors.surfaceSubtle,
                        borderColor: isSelected ? colors.accent : colors.border,
                      },
                    ]}
                    onPress={() => handleSelect(item.code)}
                    activeOpacity={0.75}
                  >
                    <View style={styles.tileTopRow}>
                      <View
                        style={[
                          styles.codeChip,
                          {
                            backgroundColor: isSelected
                              ? 'rgba(16, 185, 129, 0.18)'
                              : isDark
                              ? 'rgba(255, 255, 255, 0.07)'
                              : 'rgba(15, 23, 42, 0.06)',
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.codeChipText,
                            { color: isSelected ? colors.accentText : colors.textMuted },
                          ]}
                        >
                          {item.shortCode}
                        </Text>
                      </View>
                      {isSelected && (
                        <Ionicons name="checkmark-circle" size={20} color={colors.accent} />
                      )}
                    </View>

                    <Text
                      style={[
                        styles.langName,
                        { color: isSelected ? colors.accentText : colors.text },
                      ]}
                      numberOfLines={1}
                    >
                      {item.nativeName}
                    </Text>
                    <Text style={[styles.langSub, { color: colors.textMuted }]} numberOfLines={1}>
                      {item.subLabel}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <TouchableOpacity
              style={[styles.closeFooterBtn, { backgroundColor: colors.surfaceSubtle }]}
              onPress={onClose}
              activeOpacity={0.75}
            >
              <Text style={[styles.closeBtnText, { color: colors.textSecondary }]}>
                {t('mode.close')}
              </Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

interface PremiumThemeSwitchProps {
  isDark: boolean;
  onToggle: () => void;
}

const PremiumThemeSwitch: React.FC<PremiumThemeSwitchProps> = ({ isDark, onToggle }) => {
  const anim = useRef(new Animated.Value(isDark ? 1 : 0)).current;

  useEffect(() => {
    Animated.spring(anim, {
      toValue: isDark ? 1 : 0,
      friction: 7,
      tension: 90,
      useNativeDriver: true,
    }).start();
  }, [isDark, anim]);

  const translateX = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 24],
  });

  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={onToggle}
      style={[
        styles.switchTrack,
        {
          backgroundColor: isDark ? '#2563EB' : '#CBD5E1',
          borderColor: isDark ? 'rgba(96, 165, 250, 0.45)' : 'rgba(15, 23, 42, 0.08)',
        },
      ]}
    >
      <View style={styles.switchTrackIcons}>
        <Ionicons
          name="sunny"
          size={11}
          color={isDark ? 'rgba(255,255,255,0.45)' : 'transparent'}
        />
        <Ionicons
          name="moon"
          size={11}
          color={isDark ? 'transparent' : 'rgba(15,23,42,0.4)'}
        />
      </View>

      <Animated.View
        style={[
          styles.switchThumb,
          {
            backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
            transform: [{ translateX }],
          },
        ]}
      >
        <Ionicons
          name={isDark ? 'moon' : 'sunny'}
          size={13}
          color={isDark ? '#60A5FA' : '#F59E0B'}
        />
      </Animated.View>
    </TouchableOpacity>
  );
};

export const LanguageQuickActions: React.FC<{ inline?: boolean }> = ({ inline = false }) => {
  const dispatch = useDispatch();
  const { language, languages } = useTranslation();
  const { isDark, colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [modalVisible, setModalVisible] = useState(false);

  const currentLangObj = languages.find((item) => item.code === language) || languages[0];

  return (
    <>
      <View
        style={[
          styles.quickBarBase,
          !inline && [styles.quickBarFloating, { top: Math.max(insets.top, 12) + 8 }],
        ]}
      >
        <TouchableOpacity
          style={[
            styles.quickIconBtn,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
          onPress={() => dispatch(setTheme(isDark ? 'light' : 'dark'))}
          activeOpacity={0.75}
        >
          <Ionicons
            name={isDark ? 'sunny-outline' : 'moon-outline'}
            size={18}
            color={colors.text}
          />
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.quickLangBtn,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
          onPress={() => setModalVisible(true)}
          activeOpacity={0.75}
        >
          <Ionicons name="globe-outline" size={17} color={colors.accent} />
          <Text style={[styles.quickLangText, { color: colors.text }]}>
            {currentLangObj.shortCode}
          </Text>
        </TouchableOpacity>
      </View>

      <LanguageModal visible={modalVisible} onClose={() => setModalVisible(false)} />
    </>
  );
};

export const LanguageSelector: React.FC = () => {
  const dispatch = useDispatch();
  const { t, language, languages } = useTranslation();
  const { isDark, colors } = useTheme();
  const [modalVisible, setModalVisible] = useState(false);

  const currentLangObj = languages.find((item) => item.code === language) || languages[0];

  const handleToggleTheme = () => {
    dispatch(setTheme(isDark ? 'light' : 'dark'));
  };

  return (
    <>
      <View
        style={[
          styles.prefsCard,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
            shadowColor: colors.shadowColor,
          },
          !isDark && styles.lightCardShadow,
        ]}
      >
        {/* Dil Seçimi Satırı */}
        <TouchableOpacity
          style={styles.prefRow}
          onPress={() => setModalVisible(true)}
          activeOpacity={0.7}
        >
          <View style={styles.prefLeft}>
            <View style={[styles.iconBadge, { backgroundColor: 'rgba(16, 185, 129, 0.12)' }]}>
              <Ionicons name="language-outline" size={18} color={colors.accent} />
            </View>
            <Text style={[styles.prefLabel, { color: colors.text }]} numberOfLines={1}>
              {t('settings.languageLabel')}
            </Text>
          </View>
          <View style={styles.prefRight}>
            <View style={[styles.valuePill, { backgroundColor: colors.surfaceSubtle }]}>
              <Text style={[styles.prefValue, { color: colors.accentText }]}>
                {currentLangObj.nativeName}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </View>
        </TouchableOpacity>

        <View style={[styles.divider, { backgroundColor: colors.border }]} />

        {/* Karanlık Mod Satırı */}
        <TouchableOpacity
          style={styles.prefRow}
          onPress={handleToggleTheme}
          activeOpacity={0.8}
        >
          <View style={styles.prefLeft}>
            <View
              style={[
                styles.iconBadge,
                { backgroundColor: isDark ? 'rgba(59, 130, 246, 0.16)' : 'rgba(37, 99, 235, 0.1)' },
              ]}
            >
              <Ionicons
                name={isDark ? 'moon' : 'moon-outline'}
                size={18}
                color={colors.primary}
              />
            </View>
            <Text style={[styles.prefLabel, { color: colors.text }]} numberOfLines={1}>
              {t('settings.darkMode')}
            </Text>
          </View>
          <PremiumThemeSwitch isDark={isDark} onToggle={handleToggleTheme} />
        </TouchableOpacity>
      </View>

      <LanguageModal visible={modalVisible} onClose={() => setModalVisible(false)} />
    </>
  );
};

const styles = StyleSheet.create({
  quickBarBase: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  quickBarFloating: {
    position: 'absolute',
    right: 20,
    zIndex: 10,
  },
  quickIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickLangBtn: {
    height: 38,
    paddingHorizontal: 11,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  quickLangText: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  prefsCard: {
    marginTop: 14,
    borderRadius: 20,
    borderWidth: 1,
    overflow: 'hidden',
  },
  lightCardShadow: {
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.05,
    shadowRadius: 16,
    elevation: 2,
  },
  prefRow: {
    paddingHorizontal: 16,
    paddingVertical: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  prefLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  iconBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  prefLabel: {
    fontSize: 15,
    fontWeight: '600',
    flexShrink: 1,
  },
  prefRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  valuePill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  prefValue: {
    fontSize: 13,
    fontWeight: '700',
  },
  divider: {
    height: 1,
    marginHorizontal: 16,
  },
  switchTrack: {
    width: 56,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    padding: 3,
    justifyContent: 'center',
  },
  switchTrackIcons: {
    position: 'absolute',
    left: 8,
    right: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  switchThumb: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.18,
    shadowRadius: 4,
    elevation: 2,
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 28,
    paddingHorizontal: 22,
    paddingTop: 26,
    paddingBottom: 20,
    borderWidth: 1,
    shadowOffset: { width: 0, height: 18 },
    shadowOpacity: 0.2,
    shadowRadius: 28,
    elevation: 14,
  },
  closeIconBtn: {
    position: 'absolute',
    top: 16,
    right: 16,
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  modalHeader: {
    alignItems: 'center',
    marginBottom: 20,
  },
  modalHeroIcon: {
    width: 52,
    height: 52,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  modalTitle: {
    fontSize: 21,
    fontWeight: '800',
    textAlign: 'center',
  },
  modalSubtitle: {
    fontSize: 13,
    textAlign: 'center',
    marginTop: 4,
  },
  langGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 18,
  },
  langTile: {
    width: '48.2%',
    borderRadius: 16,
    borderWidth: 1.5,
    padding: 14,
  },
  tileTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  codeChip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  codeChipText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  langName: {
    fontSize: 16,
    fontWeight: '700',
  },
  langSub: {
    fontSize: 12,
    marginTop: 2,
  },
  closeFooterBtn: {
    paddingVertical: 13,
    borderRadius: 14,
    alignItems: 'center',
  },
  closeBtnText: {
    fontSize: 15,
    fontWeight: '600',
  },
});
