import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'app.niskaram',
  appName: 'SalahMate',
  webDir: 'dist',
  backgroundColor: '#063d27',
  plugins: {
    SplashScreen: { launchShowDuration: 600, backgroundColor: '#063d27', showSpinner: false, launchAutoHide: false },
    LocalNotifications: { smallIcon: 'ic_stat_niskaram', iconColor: '#22a56c' },
    // Native Google / Apple sign-in; the result is handed to the Firebase JS SDK (skipNativeAuth).
    FirebaseAuthentication: { skipNativeAuth: true, providers: ['google.com', 'apple.com'] },
    // iPhone: show notifications while the app is open too.
    FirebaseMessaging: { presentationOptions: ['badge', 'sound', 'alert'] },
  },
}

export default config
