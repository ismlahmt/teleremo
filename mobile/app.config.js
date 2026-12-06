const APP_VARIANT = process.env.APP_VARIANT || 'development';
const IS_PREVIEW = APP_VARIANT === 'preview';
const IS_STORE_PRODUCTION = APP_VARIANT === 'production';

module.exports = {
  expo: {
    name: IS_PREVIEW ? "Teleremo Test" : "Teleremo",
    slug: "teleremo",
    version: "26.1.0",
    orientation: "portrait",
    icon: "./assets/icon.png",
    userInterfaceStyle: "dark",
    ios: {
      supportsTablet: true
    },
    android: {
      package: IS_PREVIEW ? "com.jesuisapres.teleremo.test" : "com.jesuisapres.teleremo",
      versionCode: 1,
      adaptiveIcon: {
        backgroundColor: IS_PREVIEW ? "#4B5563" : "#000000", // Gerçek APK'da tam siyah
        foregroundImage: "./assets/adaptive-icon.png"
      },
      predictiveBackGestureEnabled: false
    },
    web: {
      favicon: "./assets/icon.png"
    },
    splash: {
      image: "./assets/icon.png",
      resizeMode: "contain",
      backgroundColor: IS_PREVIEW ? "#4B5563" : "#000000"
    },
    updates: {
      url: "https://u.expo.dev/ac7874c0-8b09-4fbf-a8bc-9b92e2783972"
    },
    extra: {
      isStoreProduction: IS_STORE_PRODUCTION,
      eas: {
        projectId: "ac7874c0-8b09-4fbf-a8bc-9b92e2783972"
      }
    },
    plugins: [
      "expo-font",
      [
        "expo-build-properties",
        {
          "android": {
            "usesCleartextTraffic": true
          }
        }
      ],
      [
        "react-native-google-mobile-ads",
        {
          "androidAppId": "ca-app-pub-2459792974370998~1700073288",
          "iosAppId": "ca-app-pub-3940256099942544~1458002511"
        }
      ]
    ],
    runtimeVersion: "26.1.0"
  }
};
