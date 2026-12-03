import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'app.niskaram',
  appName: 'SalahMate',
  webDir: 'dist',
  backgroundColor: '#063d27',
  plugins: {
    SplashScreen: { launchShowDuration: 600, backgroundColor: '#063d27', showSpinner: false, launchAutoHide: false },
    LocalNotifications: { smallIcon: 'ic_stat_niskaram', iconColor: '#22a56c' },
  },
}

export default config
