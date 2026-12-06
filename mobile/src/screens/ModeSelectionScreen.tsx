import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Modal, Linking, ScrollView, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDispatch } from 'react-redux';
import { setAppMode } from '../store/settingsSlice';
import { useTheme } from '../theme/useTheme';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from '../i18n/useTranslation';
import { LanguageQuickActions } from '../components/LanguageSelector';
import { AdBanner } from '../components/AdBanner';

const PC_SETUP_URL = 'https://ismlahmt.github.io/teleremo-web/';

export const ModeSelectionScreen = () => {
  const dispatch = useDispatch();
  const { t } = useTranslation();
  const { isDark, colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [infoVisible, setInfoVisible] = useState(false);

  const usableHeight = height - insets.top - insets.bottom;
  const isCompact = usableHeight < 680;
  const isVeryCompact = usableHeight < 590;
  const isNarrow = width < 360;
  const iconBoxSize = isVeryCompact ? 62 : isCompact ? 76 : 92;
  const iconGlyphSize = isVeryCompact ? 32 : isCompact ? 40 : 46;

  const handleSelectMode = (mode: 'PC' | 'TV') => {
    dispatch(setAppMode(mode));
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <View
        style={[
          styles.topBar,
          {
            paddingTop: Math.max(insets.top, 12) + 8,
            paddingHorizontal: isNarrow ? 16 : 20,
          },
        ]}
      >
        <LanguageQuickActions inline />
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingHorizontal: isNarrow ? 16 : 24,
            paddingTop: isVeryCompact ? 6 : 12,
            paddingBottom: Math.max(insets.bottom, 16) + 12,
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
              fontSize: isVeryCompact ? 30 : isCompact ? 36 : 42,
              marginBottom: isVeryCompact ? 4 : 8,
            },
          ]}
        >
          Teleremo
        </Text>
        <Text
          style={[
            styles.headerSubtitle,
            {
              color: colors.textMuted,
              fontSize: isVeryCompact ? 14 : 16,
              marginBottom: isVeryCompact ? 16 : isCompact ? 26 : 40,
            },
          ]}
        >
          {t('mode.subtitle')}
        </Text>

        <View style={[styles.cardsContainer, { gap: isVeryCompact ? 12 : isCompact ? 16 : 22 }]}>
          <TouchableOpacity
            style={[
              styles.card,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                shadowColor: colors.shadowColor,
                paddingVertical: isVeryCompact ? 16 : isCompact ? 22 : 30,
                paddingHorizontal: isNarrow ? 16 : 24,
              },
              !isDark && styles.lightShadow,
            ]}
            activeOpacity={0.8}
            onPress={() => handleSelectMode('PC')}
          >
            <View
              style={[
                styles.iconContainer,
                {
                  backgroundColor: colors.surfaceSubtle,
                  width: iconBoxSize,
                  height: iconBoxSize,
                  borderRadius: iconBoxSize / 2,
                  marginBottom: isVeryCompact ? 10 : isCompact ? 14 : 18,
                },
              ]}
            >
              <Ionicons name="desktop-outline" size={iconGlyphSize} color={colors.primary} />
            </View>
            <Text style={[styles.cardTitle, { color: colors.text, fontSize: isVeryCompact ? 18 : 21 }]}>
              {t('mode.pcTitle')}
            </Text>
            <Text style={[styles.cardSubtitle, { color: colors.textMuted }]}>{t('mode.pcSubtitle')}</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.card,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                shadowColor: colors.shadowColor,
                paddingVertical: isVeryCompact ? 16 : isCompact ? 22 : 30,
                paddingHorizontal: isNarrow ? 16 : 24,
              },
              !isDark && styles.lightShadow,
            ]}
            activeOpacity={0.8}
            onPress={() => handleSelectMode('TV')}
          >
            <View
              style={[
                styles.iconContainer,
                {
                  backgroundColor: colors.surfaceSubtle,
                  width: iconBoxSize,
                  height: iconBoxSize,
                  borderRadius: iconBoxSize / 2,
                  marginBottom: isVeryCompact ? 10 : isCompact ? 14 : 18,
                },
              ]}
            >
              <Ionicons name="tv-outline" size={iconGlyphSize} color={colors.accent} />
            </View>
            <Text style={[styles.cardTitle, { color: colors.text, fontSize: isVeryCompact ? 18 : 21 }]}>
              {t('mode.tvTitle')}
            </Text>
            <Text style={[styles.cardSubtitle, { color: colors.textMuted }]}>{t('mode.tvSubtitle')}</Text>
          </TouchableOpacity>
        </View>

        {/* PC Kurulumu Bilgi Butonu */}
        <TouchableOpacity
          style={[styles.infoBtn, { marginTop: isVeryCompact ? 12 : isCompact ? 18 : 28 }]}
          onPress={() => setInfoVisible(true)}
          activeOpacity={0.7}
        >
          <Ionicons name="information-circle-outline" size={18} color={colors.accentText} />
          <Text style={[styles.infoBtnText, { color: colors.accentText }]}>{t('mode.infoBtn')}</Text>
        </TouchableOpacity>
      </ScrollView>

      <AdBanner withBottomInset />

      {/* ─── BİLGİ MODALI ─────────────────────────────── */}
      <Modal visible={infoVisible} transparent animationType="slide" onRequestClose={() => setInfoVisible(false)}>
        <View style={[styles.modalOverlay, { backgroundColor: colors.modalOverlay }]}>
          <View
            style={[
              styles.modalCard,
              {
                backgroundColor: colors.modalCard,
                borderColor: colors.border,
                maxHeight: Math.round(height * 0.88),
                paddingBottom: Math.max(insets.bottom + 12, 24),
              },
            ]}
          >
            <View style={[styles.modalHandleBar, { backgroundColor: colors.handleBar }]} />

            <View style={styles.modalHeader}>
              <Ionicons name="desktop-outline" size={36} color={colors.accent} style={{ marginBottom: 12 }} />
              <Text style={[styles.modalTitle, { color: colors.text }]}>{t('mode.modalTitle')}</Text>
              <Text style={[styles.modalSubtitle, { color: colors.textMuted }]}>{t('mode.modalSubtitle')}</Text>
            </View>

            <ScrollView style={styles.stepsScroll} showsVerticalScrollIndicator={false}>
              {[
                { num: '1', text: t('mode.step1') },
                { num: '2', text: t('mode.step2') },
                { num: '3', text: t('mode.step3') },
                { num: '4', text: t('mode.step4') },
                { num: '5', text: t('mode.step5') },
              ].map((step) => (
                <View key={step.num} style={styles.stepRow}>
                  <View style={styles.stepNumBadge}>
                    <Text style={styles.stepNum}>{step.num}</Text>
                  </View>
                  <Text style={[styles.stepText, { color: colors.textSecondary }]}>{step.text}</Text>
                </View>
              ))}
            </ScrollView>

            <TouchableOpacity
              style={styles.githubBtn}
              onPress={() => Linking.openURL(PC_SETUP_URL)}
              activeOpacity={0.85}
            >
              <Ionicons name="globe-outline" size={20} color="#fff" style={{ marginRight: 8 }} />
              <Text style={styles.githubBtnText}>{t('mode.githubBtn')}</Text>
              <Ionicons name="open-outline" size={16} color="rgba(255,255,255,0.7)" style={{ marginLeft: 6 }} />
            </TouchableOpacity>

            <TouchableOpacity style={styles.closeBtn} onPress={() => setInfoVisible(false)}>
              <Text style={[styles.closeBtnText, { color: colors.textMuted }]}>{t('mode.close')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  topBar: {
    alignItems: 'flex-end',
    paddingBottom: 4,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  headerTitle: {
    fontWeight: '900',
    textAlign: 'center',
  },
  headerSubtitle: {
    textAlign: 'center',
  },
  cardsContainer: {
    width: '100%',
  },
  card: {
    borderRadius: 24,
    alignItems: 'center',
    borderWidth: 1,
  },
  lightShadow: {
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.06,
    shadowRadius: 18,
    elevation: 3,
  },
  iconContainer: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  cardTitle: {
    fontWeight: 'bold',
    marginBottom: 6,
    textAlign: 'center',
  },
  cardSubtitle: {
    fontSize: 13.5,
    textAlign: 'center',
  },
  infoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 10,
    gap: 6,
  },
  infoBtnText: {
    fontSize: 14,
    fontWeight: '500',
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  modalCard: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 32,
    borderTopWidth: 1,
    maxHeight: '90%',
  },
  modalHandleBar: {
    width: 40,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 20,
  },
  modalHeader: {
    alignItems: 'center',
    marginBottom: 20,
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 8,
  },
  modalSubtitle: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  stepsScroll: {
    marginBottom: 20,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 14,
    gap: 12,
  },
  stepNumBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(16,185,129,0.15)',
    borderWidth: 1,
    borderColor: 'rgba(16,185,129,0.4)',
    justifyContent: 'center',
    alignItems: 'center',
    flexShrink: 0,
    marginTop: 1,
  },
  stepNum: {
    color: '#10B981',
    fontSize: 13,
    fontWeight: '700',
  },
  stepText: {
    fontSize: 14,
    lineHeight: 20,
    flex: 1,
  },
  githubBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#10B981',
    paddingVertical: 16,
    borderRadius: 16,
    marginBottom: 10,
    elevation: 4,
  },
  githubBtnText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 16,
  },
  closeBtn: {
    paddingVertical: 12,
    alignItems: 'center',
  },
  closeBtnText: {
    fontSize: 15,
    fontWeight: '500',
  },
});
