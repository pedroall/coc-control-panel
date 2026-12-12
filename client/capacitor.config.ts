import type { CapacitorConfig } from '@capacitor/cli';

const capgoPublicKey = (process.env.CAPGO_PUBLIC_KEY || '').trim();

const config: CapacitorConfig = {
  appId: 'com.clashcontrol.panel',
  appName: 'Clash Control Panel',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    // Segurança: bloqueia qualquer tráfego HTTP em texto claro (exige HTTPS/TLS)
    cleartext: false
  },
  plugins: {
    LocalNotifications: {
      smallIcon: 'ic_stat_icon_config_sample',
      iconColor: '#f59e0b'
    },
    CapacitorUpdater: {
      autoUpdate: false,
      statsUrl: '',
      ...(capgoPublicKey ? { publicKey: capgoPublicKey } : {})
    }
  }
};

export default config;
