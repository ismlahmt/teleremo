import React, { useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import * as Updates from 'expo-updates';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  BannerAd,
  BannerAdSize,
  TestIds,
  useForeground,
} from 'react-native-google-mobile-ads';
import { useTheme } from '../theme/useTheme';

const PRODUCTION_BANNER_UNIT_ID = 'ca-app-pub-2459792974370998/2578040680';

const IS_STORE_PRODUCTION = !__DEV__ && Updates.channel === 'production';

const AD_UNIT_ID = IS_STORE_PRODUCTION
  ? PRODUCTION_BANNER_UNIT_ID
  : TestIds.ADAPTIVE_BANNER;

class BannerErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch() {
    // Reklam SDK'sı desteklenmeyen ortamda açılırsa uygulamanın çökmesini önler
  }

  render() {
    if (this.state.hasError) {
      return null;
    }
    return this.props.children;
  }
}

interface AdBannerProps {
  withBottomInset?: boolean;
  /** İleride Ad-Free (Reklamsız) paket aktif edildiğinde banner'ı gizlemek için */
  disabled?: boolean;
}

const InnerAdBanner: React.FC<AdBannerProps> = ({
  withBottomInset = false,
  disabled = false,
}) => {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const bannerRef = useRef<BannerAd>(null);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  useForeground(() => {
    if (Platform.OS === 'ios') {
      bannerRef.current?.load();
    }
  });

  if (disabled || failed) {
    return null;
  }

  return (
    <View
      style={[
        styles.wrapper,
        {
          backgroundColor: loaded ? colors.surface : 'transparent',
          borderTopWidth: loaded ? StyleSheet.hairlineWidth : 0,
          borderTopColor: colors.border,
          paddingBottom: loaded && withBottomInset ? Math.max(insets.bottom, 4) : 0,
        },
      ]}
    >
      <BannerAd
        ref={bannerRef}
        unitId={AD_UNIT_ID}
        size={BannerAdSize.ANCHORED_ADAPTIVE_BANNER}
        onAdLoaded={() => {
          setLoaded(true);
          setFailed(false);
        }}
        onAdFailedToLoad={() => {
          setLoaded(false);
          setFailed(true);
        }}
      />
    </View>
  );
};

export const AdBanner: React.FC<AdBannerProps> = (props) => (
  <BannerErrorBoundary>
    <InnerAdBanner {...props} />
  </BannerErrorBoundary>
);

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
