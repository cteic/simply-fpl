import { useState } from 'react';

import type { ColorValue } from 'react-native';

import { useFonts } from 'expo-font';
import { Tabs } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { DMMono_300Light, DMMono_400Regular, DMMono_500Medium } from '@expo-google-fonts/dm-mono';
import { DMSans_400Regular, DMSans_500Medium, DMSans_700Bold } from '@expo-google-fonts/dm-sans';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Theme } from 'tamagui';

import { auth } from '@simplyfpl/features';
import { TamaguiProvider } from '@simplyfpl/ui';
import { config } from '@simplyfpl/ui/tamagui.config';

import { TabIcon } from '@/components/tab-icon';
import type { TabIconName } from '@/components/tab-icon';
import { MobileLocaleProvider } from '@/lib/mobile-locale-provider';
import { MobileThemeModeProvider, useMobileThemeMode } from '@/lib/mobile-theme-provider';
import { supabaseClient } from '@/lib/supabase';

const { AuthProvider } = auth;

const COLORS = {
  bg: '#F7F7F5',
  surface: '#FFFFFF',
  border: '#E9E8E4',
  brand: '#0F766E',
  text: '#1A1A18',
  inactive: '#A8A8A0',
};

function tabIcon(name: TabIconName) {
  return function Icon({ color }: { color: ColorValue }) {
    return <TabIcon name={name} color={color} />;
  };
}

const SCREEN_OPTIONS = {
  tabBarStyle: {
    backgroundColor: COLORS.surface,
    borderTopColor: COLORS.border,
  },
  tabBarActiveTintColor: COLORS.brand,
  tabBarInactiveTintColor: COLORS.inactive,
  // Eight tabs share a phone's width, so the label has to be
  // small enough for "Leagues" and "Planner" not to truncate.
  tabBarLabelStyle: { fontSize: 9.5, fontFamily: 'DMSans-Medium' },
  headerStyle: { backgroundColor: COLORS.bg },
  headerTintColor: COLORS.text,
  headerShadowVisible: false,
};

interface VisibleTab {
  name: string;
  icon: TabIconName;
  title: string;
  tabBarLabel: string;
  isHeaderHidden: boolean;
}

const VISIBLE_TABS: VisibleTab[] = [
  { name: 'index', icon: 'home', title: 'Live Rank', tabBarLabel: 'Home', isHeaderHidden: true },
  {
    name: 'leagues',
    icon: 'leagues',
    title: 'Mini-Leagues',
    tabBarLabel: 'Leagues',
    isHeaderHidden: true,
  },
  { name: 'h2h', icon: 'h2h', title: 'Head to Head', tabBarLabel: 'H2H', isHeaderHidden: true },
  {
    name: 'planner',
    icon: 'planner',
    title: 'Transfer Planner',
    tabBarLabel: 'Planner',
    isHeaderHidden: true,
  },
  {
    name: 'prices',
    icon: 'prices',
    title: 'Price Changes',
    tabBarLabel: 'Prices',
    isHeaderHidden: true,
  },
  {
    name: 'threats',
    icon: 'threats',
    title: 'Threats',
    tabBarLabel: 'Threats',
    isHeaderHidden: true,
  },
  { name: 'frank', icon: 'frank', title: 'Frank', tabBarLabel: 'Frank', isHeaderHidden: true },
  {
    name: 'profile',
    icon: 'profile',
    title: 'Profile',
    tabBarLabel: 'Profile',
    isHeaderHidden: false,
  },
];

const HIDDEN_ROUTES = [
  { name: 'rivals/[leagueId]', title: 'Rivals' },
  { name: 'login', title: 'Sign In' },
  { name: 'auth/callback', title: 'Signing In' },
];

function visibleTabOptions(tab: VisibleTab) {
  const options = {
    tabBarIcon: tabIcon(tab.icon),
    title: tab.title,
    tabBarLabel: tab.tabBarLabel,
  };
  return tab.isHeaderHidden ? { ...options, headerShown: false } : options;
}

function AppTabs() {
  return (
    <Tabs screenOptions={SCREEN_OPTIONS}>
      {VISIBLE_TABS.map((tab) => (
        <Tabs.Screen key={tab.name} name={tab.name} options={visibleTabOptions(tab)} />
      ))}
      {HIDDEN_ROUTES.map((route) => (
        <Tabs.Screen
          key={route.name}
          name={route.name}
          options={{ title: route.title, href: null }}
        />
      ))}
    </Tabs>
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
              <StatusBar style="dark" />
              <AppTabs />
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
    <TamaguiProvider config={config} defaultTheme="stadium">
      <MobileThemeModeProvider>
        <AppContent queryClient={queryClient} />
      </MobileThemeModeProvider>
    </TamaguiProvider>
  );
}
