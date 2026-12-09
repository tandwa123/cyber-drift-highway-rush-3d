import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.antigravity.cyberdrift',
  appName: 'Cyber Drift: Highway Rush 3D',
  webDir: 'dist',
  backgroundColor: '#070312',
  zoomEnabled: false,
  android: {
    allowMixedContent: false,
    backgroundColor: '#070312',
  },
};

export default config;
