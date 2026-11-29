import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.sotien.app',
  appName: 'Sổ Tiền',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  plugins: {
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#050507',
      overlaysWebView: false,
    },
  },
  android: {
    backgroundColor: '#050507',
    allowMixedContent: false,
  },
};

export default config;
