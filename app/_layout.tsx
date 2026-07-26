import { useEffect } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts } from 'expo-font';
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from '@expo-google-fonts/inter';
import {
  SpaceGrotesk_500Medium,
  SpaceGrotesk_600SemiBold,
  SpaceGrotesk_700Bold,
} from '@expo-google-fonts/space-grotesk';
import { AuthProvider, useAuth } from '../context/AuthContext';
import { SettingsProvider } from '../context/SettingsContext';
import { TuitionProvider } from '../context/TuitionContext';
import { Colors } from '../constants/theme';

SplashScreen.preventAutoHideAsync().catch(() => {
  // No-op — safe to ignore if it's already been called.
});

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    SpaceGrotesk_500Medium,
    SpaceGrotesk_600SemiBold,
    SpaceGrotesk_700Bold,
  });

  // Keep the native splash screen up until fonts resolve (or fail). It's
  // ALSO kept up through Firebase's auth-state check below (see
  // RootLayoutNav) — fonts alone aren't enough to know what to render first.
  if (!fontsLoaded && !fontError) {
    return null;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AuthProvider>
          <SettingsProvider>
            <TuitionProvider>
              <StatusBar style="light" />
              <RootLayoutNav />
            </TuitionProvider>
          </SettingsProvider>
        </AuthProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function RootLayoutNav() {
  const { user, initializing } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    // Don't route (or hide the splash screen) until we genuinely know the
    // auth state — Firebase's persisted-session restore isn't instant, and
    // acting on a premature "null" here is exactly what flashes the login
    // screen at an already-logged-in user for a moment on launch.
    if (initializing) return;

    SplashScreen.hideAsync();

    const onLoginScreen = segments[0] === '(auth)' && segments[1] === 'login';

    // If logged in and on the login screen, go to dashboard.
    if (user && onLoginScreen) {
      router.replace('/');
    }
  }, [user, initializing, segments, router]);

  // Native splash screen is still covering the app at this point.
  if (initializing) {
    return null;
  }

  return (
    <Stack
      initialRouteName="(tabs)"
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: Colors.background },
      }}
    >
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="(auth)" />
      <Stack.Screen name="student/[id]" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="payments" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen
        name="modals/student-form"
        options={{
          presentation: 'modal',
          animation: 'slide_from_bottom',
        }}
      />
    </Stack>
  );
}
