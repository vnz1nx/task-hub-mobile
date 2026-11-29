import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.marco.taskhub',
  appName: 'TaskHub',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
    backgroundColor: '#141517',
  },
  plugins: {
    LocalNotifications: {
      smallIcon: 'ic_stat_taskhub',
      iconColor: '#1D5B9B',
    },
    StatusBar: {
      overlaysWebView: false,
    },
  },
};

export default config;
