import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Modal, Linking, ScrollView } from 'react-native';
import { useDispatch } from 'react-redux';
import { setAppMode } from '../store/settingsSlice';
import { useTheme } from '../theme/useTheme';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from '../i18n/useTranslation';
import { LanguageQuickActions } from '../components/LanguageSelector';

const PC_SETUP_URL = 'https://ismlahmt.github.io/teleremo-web/';

export const ModeSelectionScreen = () => {
  const dispatch = useDispatch();
  const { t } = useTranslation();
  const { isDark, colors } = useTheme();
  const [infoVisible, setInfoVisible] = useState(false);

  const handleSelectMode = (mode: 'PC' | 'TV') => {
    dispatch(setAppMode(mode));
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <LanguageQuickActions />
      <Text style={[styles.headerTitle, { color: colors.text }]}>Teleremo</Text>
      <Text style={[styles.headerSubtitle, { color: colors.textMuted }]}>{t('mode.subtitle')}</Text>

      <View style={styles.cardsContainer}>
        <TouchableOpacity
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border, shadowColor: colors.shadowColor },
            !isDark && styles.lightShadow,
          ]}
          activeOpacity={0.8}
          onPress={() => handleSelectMode('PC')}
        >
          <View style={[styles.iconContainer, { backgroundColor: colors.surfaceSubtle }]}>
            <Ionicons name="desktop-outline" size={48} color={colors.primary} />
          </View>
          <Text style={[styles.cardTitle, { color: colors.text }]}>{t('mode.pcTitle')}</Text>
          <Text style={[styles.cardSubtitle, { color: colors.textMuted }]}>{t('mode.pcSubtitle')}</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border, shadowColor: colors.shadowColor },
            !isDark && styles.lightShadow,
          ]}
          activeOpacity={0.8}
          onPress={() => handleSelectMode('TV')}
        >
          <View style={[styles.iconContainer, { backgroundColor: colors.surfaceSubtle }]}>
            <Ionicons name="tv-outline" size={48} color={colors.accent} />
          </View>
          <Text style={[styles.cardTitle, { color: colors.text }]}>{t('mode.tvTitle')}</Text>
          <Text style={[styles.cardSubtitle, { color: colors.textMuted }]}>{t('mode.tvSubtitle')}</Text>
        </TouchableOpacity>
      </View>

      {/* PC Kurulumu Bilgi Butonu */}
      <TouchableOpacity style={styles.infoBtn} onPress={() => setInfoVisible(true)} activeOpacity={0.7}>
        <Ionicons name="information-circle-outline" size={18} color={colors.accentText} />
        <Text style={[styles.infoBtnText, { color: colors.accentText }]}>{t('mode.infoBtn')}</Text>
      </TouchableOpacity>

      {/* ─── BİLGİ MODALI ─────────────────────────────── */}
      <Modal visible={infoVisible} transparent animationType="slide" onRequestClose={() => setInfoVisible(false)}>
        <View style={[styles.modalOverlay, { backgroundColor: colors.modalOverlay }]}>
          <View style={[styles.modalCard, { backgroundColor: colors.modalCard, borderColor: colors.border }]}>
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
  container: {
    flex: 1,
    padding: 24,
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 42,
    fontWeight: '900',
    textAlign: 'center',
    marginBottom: 8,
  },
  headerSubtitle: {
    fontSize: 16,
    textAlign: 'center',
    marginBottom: 48,
  },
  cardsContainer: {
    gap: 24,
  },
  card: {
    borderRadius: 24,
    padding: 32,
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
    width: 96,
    height: 96,
    borderRadius: 48,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
  },
  cardTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    marginBottom: 8,
    textAlign: 'center',
  },
  cardSubtitle: {
    fontSize: 14,
    textAlign: 'center',
  },
  infoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 32,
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
