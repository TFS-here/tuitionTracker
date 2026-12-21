import { useEffect } from 'react';
import { Stack, useRootNavigationState, useRouter, useSegments } from 'expo-router';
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
  Newsreader_500Medium,
  Newsreader_600SemiBold,
} from '@expo-google-fonts/newsreader';
import {
  IBMPlexMono_400Regular,
  IBMPlexMono_500Medium,
} from '@expo-google-fonts/ibm-plex-mono';
import { AuthProvider, useAuth } from '../context/AuthContext';
import { SettingsProvider } from '../context/SettingsContext';
import { TuitionProvider } from '../context/TuitionContext';
import { ViewerProvider, useViewer } from '../context/ViewerContext';
import { ObjectionsProvider } from '../context/ObjectionsContext';
import { RoleProvider, useRole } from '../context/RoleContext';
import { Colors } from '../constants/theme';

SplashScreen.preventAutoHideAsync().catch(() => {
  // No-op — safe to ignore if it's already been called.
});

export const unstable_settings = {
  anchor: '(tabs)',
};

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    Newsreader_500Medium,
    Newsreader_600SemiBold,
    IBMPlexMono_400Regular,
    IBMPlexMono_500Medium,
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
            <ViewerProvider>
              <RoleProvider>
                <ObjectionsProvider>
                  <TuitionProvider>
                    <StatusBar style="light" />
                    <RootLayoutNav />
                  </TuitionProvider>
                </ObjectionsProvider>
              </RoleProvider>
            </ViewerProvider>
          </SettingsProvider>
        </AuthProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function RootLayoutNav() {
  const { user, initializing, emailVerified } = useAuth();
  const { loading: viewerLoading } = useViewer();
  const { role } = useRole();
  const segments = useSegments();
  const router = useRouter();
  const rootNavigationState = useRootNavigationState();

  useEffect(() => {
    // Don't route (or hide the splash screen) until we genuinely know the
    // auth state — Firebase's persisted-session restore isn't instant, and
    // acting on a premature "null" here is exactly what flashes the login
    // screen at an already-logged-in user for a moment on launch.
    if (initializing || viewerLoading || !rootNavigationState?.key) return;

    SplashScreen.hideAsync();

    // Expo Router's generated tuple can be narrower than the runtime segment
    // list, so widen it before checking the second segment.
    const pathSegments: readonly string[] = segments;
    const onLoginScreen = pathSegments[0] === '(auth)' && pathSegments[1] === 'login';
    const onForgotScreen = pathSegments[0] === '(auth)' && pathSegments[1] === 'forgot-password';
    const onVerifyScreen = pathSegments[0] === '(auth)' && pathSegments[1] === 'verify-email';
    const onViewerScreen = pathSegments[0] === 'viewer' || pathSegments[0] === 'objections';
    const onRoleScreen = pathSegments[0] === 'role-select';
    const onTutorialScreen = pathSegments[0] === 'tutorial';
    const onTeacherScreen = pathSegments[0] === '(tabs)'
      || pathSegments[0] === 'student'
      || pathSegments[0] === 'group'
      || pathSegments[0] === 'payments'
      || pathSegments[0] === 'reports'
      || pathSegments[0] === 'tutorial'
      || pathSegments[0] === 'objections'
      || pathSegments[0] === 'modals';

    if (!user) {
      // Preserve the existing offline/local teacher workspace. Only routes
      // that require an authenticated account are pushed back to login.
      if (onViewerScreen || onRoleScreen || onVerifyScreen) router.replace('/(auth)/login');
      return;
    }

    if (!role) {
      if (!onRoleScreen) router.replace('/role-select');
      return;
    }

    if (role === 'student') {
      if (onTutorialScreen) return;
      if (!emailVerified && !onVerifyScreen) {
        router.replace('/(auth)/verify-email');
        return;
      }
      if (emailVerified && !onViewerScreen) {
        router.replace('/viewer');
        return;
      }
    }

    if (role === 'teacher' && !onTeacherScreen && !onLoginScreen && !onForgotScreen) {
      router.replace('/(tabs)');
    }
  }, [
    user,
    initializing,
    viewerLoading,
    role,
    emailVerified,
    segments,
    router,
    rootNavigationState?.key,
  ]);

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: Colors.background },
      }}
    >
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="(auth)" />
      <Stack.Screen name="role-select" />
      <Stack.Screen name="tutorial" options={{ animation: 'fade' }} />
      <Stack.Screen name="viewer" />
      <Stack.Screen name="objections" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="student/[id]" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="group/[id]" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="payments" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="reports" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen
        name="modals/student-form"
        options={{
          presentation: 'modal',
          animation: 'slide_from_bottom',
        }}
      />
      <Stack.Screen name="modals/group-form" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
    </Stack>
  );
}
