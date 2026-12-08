import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.cityverse.app',
  appName: 'CITYVERSE',
  webDir: 'www',
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false
  },
  server: {
    androidScheme: 'https'
  },
  plugins: {
    ScreenOrientation: {
      // Kapag naka-install na ang @capacitor/screen-orientation
      // gagamitin ito para i-lock sa landscape.
    }
  }
};

export default config;