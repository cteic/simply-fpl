import { useState } from 'react';

import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { DMMono_300Light, DMMono_400Regular, DMMono_500Medium } from '@expo-google-fonts/dm-mono';
import { DMSans_400Regular, DMSans_500Medium, DMSans_700Bold } from '@expo-google-fonts/dm-sans';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Theme } from 'tamagui';

import { auth, theme as themeFeature } from '@simplyfpl/features';
import { TamaguiProvider } from '@simplyfpl/ui';
import { config } from '@simplyfpl/ui/tamagui.config';

import { ROOT_ANCHOR, STACK_ROUTES } from '@/lib/app-routes';
import { MobileLocaleProvider } from '@/lib/mobile-locale-provider';
import { MobileThemeModeProvider, useMobileThemeMode } from '@/lib/mobile-theme-provider';
import { NAV_HEADER_OPTIONS, TOUCHLINE_HEADER_OPTIONS } from '@/lib/nav-colors';
import { supabaseClient } from '@/lib/supabase';

const { AuthProvider } = auth;

// Expo Router reads this export by its fixed name, `unstable_settings`.
const ROOT_SETTINGS = { anchor: ROOT_ANCHOR };
export { ROOT_SETTINGS as unstable_settings };

function AppStack() {
  const { theme } = useMobileThemeMode();
  return (
    <Stack
      screenOptions={{
        ...(theme === 'touchline' ? TOUCHLINE_HEADER_OPTIONS : NAV_HEADER_OPTIONS),
        headerBackButtonDisplayMode: 'minimal',
      }}
    >
      <Stack.Screen name={ROOT_ANCHOR} options={{ headerShown: false }} />
      {STACK_ROUTES.map((route) => (
        <Stack.Screen key={route.name} name={route.name} options={{ title: route.title }} />
      ))}
    </Stack>
  );
}

interface AppContentProps {
  queryClient: QueryClient;
}

function AppContent({ queryClient }: AppContentProps) {
  const { theme } = useMobileThemeMode();

  return (
    <Theme name={theme}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <MobileLocaleProvider>
            <AuthProvider client={supabaseClient}>
              <StatusBar style={theme === 'touchline' ? 'light' : 'dark'} />
              <AppStack />
            </AuthProvider>
          </MobileLocaleProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    </Theme>
  );
}

export default function RootLayout() {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 55_000,
            retry: 2,
          },
        },
      })
  );

  // Register DM Sans / DM Mono under the exact face names the shared Tamagui
  // config references (see packages/ui/tamagui.config.ts -> createFont face).
  // DM Sans (static) ships 400/500/700 only — map the config's SemiBold face
  // to Medium so every face name the Tamagui config references resolves.
  const [areFontsLoaded, fontError] = useFonts({
    'DMSans-Regular': DMSans_400Regular,
    'DMSans-Medium': DMSans_500Medium,
    'DMSans-SemiBold': DMSans_500Medium,
    'DMSans-Bold': DMSans_700Bold,
    'DMMono-Light': DMMono_300Light,
    'DMMono-Regular': DMMono_400Regular,
    'DMMono-Medium': DMMono_500Medium,
  });

  if (!areFontsLoaded && !fontError) {
    return null;
  }

  return (
    <TamaguiProvider config={config} defaultTheme={themeFeature.DEFAULT_THEME}>
      <MobileThemeModeProvider>
        <AppContent queryClient={queryClient} />
      </MobileThemeModeProvider>
    </TamaguiProvider>
  );
}
