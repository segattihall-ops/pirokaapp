import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo, ActivityIndicator, Alert, AppState, BackHandler, Image, Linking,
  PermissionsAndroid, Platform, Pressable, ScrollView, StyleSheet, Text, View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { color, Glass, GlassButton } from './src/glass';
import { classifyNavigation, DESTINATIONS, destinationUrl, type Destination, QUICK_EXIT_URL, validatedOrigin } from './src/navigation';

// Deliberately build-time only: no arbitrary origins from links, messages or user input.
const ORIGIN = validatedOrigin(process.env.EXPO_PUBLIC_PIROKA_ORIGIN);
const MAP = DESTINATIONS[0];

function MobileApp() {
  const [destination, setDestination] = useState<Destination>(MAP);
  const [source, setSource] = useState<string | null>(null);
  const [screen, setScreen] = useState<'menu' | 'app' | 'exited'>('menu');
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [canBack, setCanBack] = useState(false);
  const [reduceTransparency, setReduceTransparency] = useState(false);
  const [isActive, setActive] = useState(AppState.currentState !== 'background' && AppState.currentState !== 'inactive');
  const [locationAllowed, setLocationAllowed] = useState(Platform.OS !== 'android');
  const web = useRef<WebView>(null);
  const externalPrompt = useRef(false);
  const exited = useRef(false);

  useEffect(() => {
    const s = AppState.addEventListener('change', state => setActive(state === 'active'));
    if (Platform.OS !== 'ios') return () => s.remove();
    AccessibilityInfo.isReduceTransparencyEnabled().then(setReduceTransparency).catch(() => {});
    const t = AccessibilityInfo.addEventListener('reduceTransparencyChanged', setReduceTransparency);
    return () => { s.remove(); t.remove(); };
  }, []);

  useEffect(() => {
    if (Platform.OS === 'android') {
      PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION)
        .then(setLocationAllowed).catch(() => {});
    }
  }, []);

  const open = useCallback((dest: Destination) => {
    exited.current = false;
    setDestination(dest);
    setCanBack(false);
    setFailed(false);
    setLoading(true);
    setSource(destinationUrl(ORIGIN, dest));
    setScreen('app');
  }, []);

  const close = useCallback(() => {
    web.current?.stopLoading();
    setSource(null);
    setCanBack(false);
    setFailed(false);
    setScreen('menu');
  }, []);

  const quickExit = useCallback(() => {
    if (exited.current) return;
    exited.current = true;
    web.current?.stopLoading();
    setSource(null); // Destroy the WebView, including its navigation history.
    setCanBack(false);
    setFailed(false);
    setScreen('exited');
    void Linking.openURL(QUICK_EXIT_URL).catch(() => {});
  }, []);

  const back = useCallback(() => {
    if (screen !== 'app') return false;
    if (canBack && !failed) web.current?.goBack();
    else close();
    return true;
  }, [screen, canBack, failed, close]);

  useEffect(() => {
    const s = BackHandler.addEventListener('hardwareBackPress', back);
    return () => s.remove();
  }, [back]);

  const browser = useCallback((dest = destination) => {
    // Start at a known route, never copy the current WebView URL, tokens or query params.
    void Linking.openURL(destinationUrl(ORIGIN, dest)).catch(() => {
      Alert.alert('Could not open browser', 'Open app.pirokaapp.com in your browser.');
    });
  }, [destination]);

  const handleExternal = useCallback((url: string, userClick: boolean) => {
    if (externalPrompt.current || exited.current) return;
    externalPrompt.current = true;
    const reset = () => { externalPrompt.current = false; };
    // Provider redirects may depend on browser cookies or PKCE. Restart the real workflow
    // in the system browser rather than forwarding a redirect URL or extracting a token.
    if (!userClick) {
      Alert.alert('Continue securely in your browser',
        'An external sign-in, verification or payment step may require the browser. Restart that step there; sessions are not shared automatically.',
        [{ text: 'Cancel', style: 'cancel', onPress: reset }, { text: 'Open PIROKA', onPress: () => { reset(); browser(); } }],
        { cancelable: true, onDismiss: reset });
      return;
    }
    const host = new URL(url).hostname;
    Alert.alert('Open external website?', host,
      [{ text: 'Cancel', style: 'cancel', onPress: reset }, { text: 'Open', onPress: () => {
        reset(); void Linking.openURL(url).catch(() => Alert.alert('Could not open website'));
      } }], { cancelable: true, onDismiss: reset });
  }, [browser]);

  const allowNavigation = useCallback((url: string, userClick: boolean) => {
    const decision = classifyNavigation(url, ORIGIN);
    if (decision === 'internal') return !exited.current;
    if (decision === 'exit') quickExit();
    else if (decision === 'external') handleExternal(url, userClick);
    return false;
  }, [handleExternal, quickExit]);

  const allowLocation = async () => {
    if (Platform.OS !== 'android') return;
    try {
      const result = await PermissionsAndroid.requestMultiple([
        PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
        PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
      ]);
      setLocationAllowed(result[PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION] === PermissionsAndroid.RESULTS.GRANTED);
    } catch {
      Alert.alert('Location unavailable', 'You can still choose a city in PIROKA or use your browser.');
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar style="light" />
      {screen === 'app' && source ? (
        <View style={styles.app} accessibilityElementsHidden={!isActive} importantForAccessibility={isActive ? 'auto' : 'no-hide-descendants'}>
          <Glass tone="chrome" style={styles.toolbar} reduceTransparency={reduceTransparency}>
            <View style={styles.toolbarRow}>
              <Pressable accessibilityRole="button" onPress={back} style={styles.navButton}><Text style={styles.navText}>{canBack && !failed ? 'Back' : 'Menu'}</Text></Pressable>
              <Text style={styles.toolbarTitle} accessibilityRole="header">PIROKA</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Open PIROKA in browser" onPress={() => browser()} style={styles.navButton}><Text style={styles.navText}>Browser</Text></Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="Quick exit" onPress={quickExit} style={styles.navButton}><Text style={styles.navText}>Exit</Text></Pressable>
            </View>
          </Glass>
          {failed ? (
            <View style={styles.center} accessibilityElementsHidden={!isActive} importantForAccessibility={isActive ? 'auto' : 'no-hide-descendants'}>
              <Glass tone="opaque" style={styles.errorCard}>
                <Text accessibilityRole="header" style={styles.heading}>Connection interrupted</Text>
                <Text style={styles.body}>Try again or continue in your browser. Your account and safety checks remain on PIROKA.</Text>
                <GlassButton label="Try again" primary onPress={() => open(destination)} />
                <GlassButton label="Open in browser" onPress={() => browser()} />
              </Glass>
            </View>
          ) : (
            <View style={styles.webContainer}>
              <WebView
                ref={web}
                source={{ uri: source }}
                style={styles.web}
                containerStyle={styles.webContainer}
                originWhitelist={['*']} // The stricter exact-origin policy below handles navigation.
                onShouldStartLoadWithRequest={request => {
                  // The trusted site can embed HTTPS subframes (e.g. captcha); never show
                  // cross-origin top-level content inside this app.
                  if (request.isTopFrame === false) return request.url.startsWith('https://') || request.url === 'about:blank';
                  return allowNavigation(request.url, request.navigationType === 'click');
                }}
                onOpenWindow={event => {
                  const url = event.nativeEvent.targetUrl;
                  if (allowNavigation(url, true)) setSource(url);
                }}
                onNavigationStateChange={state => {
                  if (classifyNavigation(state.url, ORIGIN) !== 'internal' && state.url !== 'about:blank') {
                    web.current?.stopLoading();
                    if (classifyNavigation(state.url, ORIGIN) === 'exit') quickExit();
                    else setFailed(true);
                    return;
                  }
                  setCanBack(state.canGoBack);
                }}
                onLoadStart={() => setLoading(true)}
                onLoadEnd={() => setLoading(false)}
                onError={() => { setLoading(false); setFailed(true); }}
                onHttpError={event => {
                  if (event.nativeEvent.url === source && event.nativeEvent.statusCode >= 500) setFailed(true);
                }}
                onContentProcessDidTerminate={() => setFailed(true)}
                onRenderProcessGone={() => setFailed(true)}
                javaScriptEnabled
                domStorageEnabled
                javaScriptCanOpenWindowsAutomatically={false}
                setSupportMultipleWindows
                allowFileAccess={false}
                allowFileAccessFromFileURLs={false}
                allowUniversalAccessFromFileURLs={false}
                mixedContentMode="never"
                sharedCookiesEnabled={false}
                thirdPartyCookiesEnabled={false}
                cacheEnabled={false}
                geolocationEnabled={locationAllowed}
                mediaCapturePermissionGrantType="prompt"
                allowsBackForwardNavigationGestures={false}
                pullToRefreshEnabled={false}
              />
              {loading && (
                <View style={styles.loading} pointerEvents="none" accessibilityLiveRegion="polite">
                  <ActivityIndicator size="small" color={color.emerald} accessibilityLabel="Loading PIROKA" />
                </View>
              )}
            </View>
          )}
        </View>
      ) : screen === 'exited' ? (
        <View style={styles.center} accessibilityElementsHidden={!isActive} importantForAccessibility={isActive ? 'auto' : 'no-hide-descendants'}>
          <Glass tone="opaque" style={styles.errorCard}>
            <Text accessibilityRole="header" style={styles.heading}>Session view closed</Text>
            <Text style={styles.body}>The app view and its navigation history are closed.</Text>
            <GlassButton label="Return to menu" onPress={() => setScreen('menu')} />
          </Glass>
        </View>
      ) : (
        <View style={styles.app} accessibilityElementsHidden={!isActive} importantForAccessibility={isActive ? 'auto' : 'no-hide-descendants'}>
          <LinearGradient colors={[color.surface, color.ink, '#07110D']} locations={[0, 0.54, 1]}
            start={{ x: 0, y: 0 }} end={{ x: 0.7, y: 1 }} style={StyleSheet.absoluteFill} />
          <View pointerEvents="none" style={styles.ambient} />
          <ScrollView contentContainerStyle={styles.menu} showsVerticalScrollIndicator={false}>
            <View style={styles.brand}>
              <Glass tone="chrome" style={styles.logoTile} reduceTransparency={reduceTransparency}>
                <Image source={require('./assets/icon.png')} style={styles.logo} accessibilityIgnoresInvertColors accessibilityLabel="PIROKA logo" />
              </Glass>
              <Text style={styles.brandName}>PIROKA</Text>
            </View>
            <Text accessibilityRole="header" style={styles.headline}>See who’s ready.<Text style={styles.accent}> Right now, near you.</Text></Text>
            <Glass tone="hero" style={styles.entry} reduceTransparency={reduceTransparency}>
              <Text style={styles.subtitle}>Explore the live map</Text>
              <Text style={styles.body}>Sign in through PIROKA. Existing age and privacy checks apply.</Text>
              <GlassButton label="Open PIROKA" primary onPress={() => open(MAP)} />
              <GlassButton label="Open in browser" onPress={() => browser(MAP)} />
            </Glass>
            <Text accessibilityRole="header" style={styles.section}>Go directly to</Text>
            <View style={styles.grid}>
              {DESTINATIONS.slice(1).map(item => (
                <Pressable accessibilityRole="button" accessibilityLabel={item.title} key={item.id}
                  style={({ pressed }) => [styles.gridItem, pressed && styles.pressed]} onPress={() => open(item)}>
                  <Glass style={styles.route} reduceTransparency={reduceTransparency}>
                    <Text style={styles.routeTitle}>{item.title}</Text>
                    <Text style={styles.routeDetail}>{item.detail}</Text>
                  </Glass>
                </Pressable>
              ))}
            </View>
            {Platform.OS === 'android' && !locationAllowed && <GlassButton label="Enable map location (optional)" onPress={() => void allowLocation()} />}
            <Text style={styles.footer}>18+ · Private by default</Text>
          </ScrollView>
        </View>
      )}
      {/* Best-effort opaque curtain for background/inactive states. Does not claim OS-level screenshot protection. */}
      {!isActive && <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.curtain} />}
    </SafeAreaView>
  );
}

export default function App() {
  return <SafeAreaProvider><MobileApp /></SafeAreaProvider>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: color.ink },
  app: { flex: 1, backgroundColor: color.ink },
  menu: { paddingHorizontal: 18, paddingTop: 16, paddingBottom: 24, gap: 14, maxWidth: 640, width: '100%', alignSelf: 'center' },
  ambient: { position: 'absolute', top: -140, right: -100, width: 360, height: 360, borderRadius: 180, backgroundColor: 'rgba(0,214,143,0.08)' },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  logoTile: { width: 52, height: 52, padding: 0, borderRadius: 15, overflow: 'hidden' },
  logo: { width: 50, height: 50, borderRadius: 14 },
  brandName: { fontSize: 26, letterSpacing: -0.7, color: color.silver, fontWeight: '700' },
  headline: { color: color.text, fontSize: 34, fontWeight: '700', letterSpacing: -1.2, lineHeight: 39, marginVertical: 4 },
  accent: { color: color.emerald },
  entry: { gap: 10, padding: 18 },
  subtitle: { color: color.text, fontSize: 21, fontWeight: '700' },
  body: { color: color.secondary, fontSize: 15, lineHeight: 22 },
  heading: { color: color.text, fontSize: 24, fontWeight: '700' },
  section: { color: color.text, fontSize: 18, fontWeight: '600', marginTop: 5 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  gridItem: { flexBasis: '46%', flexGrow: 1 },
  route: { minHeight: 83, justifyContent: 'center', gap: 4 },
  routeTitle: { color: color.text, fontSize: 16, fontWeight: '600' },
  routeDetail: { color: color.muted, fontSize: 13 },
  pressed: { opacity: 0.8 },
  footer: { color: color.muted, textAlign: 'center', fontSize: 12, marginTop: 3 },
  toolbar: { margin: 7, marginTop: 2, padding: 3, borderRadius: 20, zIndex: 2 },
  toolbarRow: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  navButton: { minHeight: 44, minWidth: 44, paddingHorizontal: 8, justifyContent: 'center', alignItems: 'center', borderRadius: 14 },
  navText: { color: color.secondary, fontSize: 13, fontWeight: '600' },
  toolbarTitle: { color: color.silver, flex: 1, textAlign: 'center', fontWeight: '700', fontSize: 16 },
  webContainer: { flex: 1, backgroundColor: color.ink },
  web: { flex: 1, backgroundColor: color.ink },
  loading: { position: 'absolute', top: 10, left: 0, right: 0, alignItems: 'center' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  errorCard: { width: '100%', maxWidth: 460, gap: 12 },
  curtain: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: color.ink, zIndex: 1000 },
});
