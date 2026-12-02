import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.faultirsoftworks.cashsloth.mobile.dev',
  appName: 'Cash Sloth',
  webDir: 'dist',
  loggingBehavior: 'none',
  android: { allowMixedContent: false, webContentsDebuggingEnabled: false },
  plugins: { SystemBars: { style: 'LIGHT' } },
};
export default config;
