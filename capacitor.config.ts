import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.talkfoot.app',
  appName: 'Talk Foot',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    // IMPORTANT — iOS et Android : MÊME méthode.
    // Pas de `server.url` : l’UI est le bundle `dist/` embarqué (webDir).
    // Si l’app iOS semblait « suivre le site » sans build, c’était souvent un reload
    // pleine page (hardNavigate) ou OAuth allowNavigation — pas un remote URL.
    // Capgo / live updates : à brancher ensuite (@capgo/capacitor-updater) pour
    // pousser un nouveau `dist/` sans passer par les stores.
    iosScheme: 'capacitor',
    cleartext: false,
    allowNavigation: [
      'talk-foot.com',
      'www.talk-foot.com',
      'talk-foot.fr',
      'www.talk-foot.fr',
      '*.clerk.com',
      '*.clerk.accounts.dev',
      'accounts.clerk.com',
      'clerk.talk-foot.fr',
      'clerk.talk-foot.com',
      '*.supabase.co',
    ],
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1200,
      launchAutoHide: true,
      launchFadeOutDuration: 400,
      backgroundColor: '#061222',
      androidSplashResourceName: 'splash',
      androidScaleType: 'CENTER_CROP',
      showSpinner: false,
      splashFullScreen: true,
      splashImmersive: true,
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#061222',
    },
    Keyboard: {
      resize: 'body',
      resizeOnFullScreen: true,
    },
    SocialLogin: {
      providers: {
        google: true,
        // Requis App Store (Guideline 2.1) : Sign in with Apple natif iOS / iPadOS.
        apple: true,
      },
    },
  },
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
  ios: {
    // CSS env(safe-area-inset-*) gère seul le notch — pas de double inset WebView.
    contentInset: 'never',
    // Le scroll est dans les pages. Le scroll natif WKWebView vole les taps
    // TopBar / BottomNav depuis le profil.
    scrollEnabled: false,
    allowsLinkPreview: false,
    // Langue App Store : CFBundleDevelopmentRegion / CFBundleLocalizations dans ios/App/App/Info.plist (fr).
  },
}

export default config
