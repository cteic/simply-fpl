import type { ColorValue } from 'react-native';

import { Tabs } from 'expo-router';

import { TabIcon } from '@/components/tab-icon';
import type { TabIconName } from '@/components/tab-icon';
import { VISIBLE_TABS } from '@/lib/app-routes';
import type { VisibleTab } from '@/lib/app-routes';
import { NAV_COLORS } from '@/lib/nav-colors';

export { RouteErrorBoundary as ErrorBoundary } from '@/components/recovery-screen';

function tabIcon(name: TabIconName) {
  return function Icon({ color }: { color: ColorValue }) {
    return <TabIcon name={name} color={color} />;
  };
}

const SCREEN_OPTIONS = {
  tabBarStyle: {
    backgroundColor: NAV_COLORS.surface,
    borderTopColor: NAV_COLORS.border,
  },
  tabBarActiveTintColor: NAV_COLORS.brand,
  tabBarInactiveTintColor: NAV_COLORS.inactive,
  // Eight tabs share a phone's width, so the label has to be
  // small enough for "Leagues" and "Planner" not to truncate.
  tabBarLabelStyle: { fontSize: 9.5, fontFamily: 'DMSans-Medium' },
  headerStyle: { backgroundColor: NAV_COLORS.bg },
  headerTintColor: NAV_COLORS.text,
  headerShadowVisible: false,
};

function visibleTabOptions(tab: VisibleTab) {
  const options = {
    tabBarIcon: tabIcon(tab.icon),
    title: tab.title,
    tabBarLabel: tab.tabBarLabel,
  };
  return tab.isHeaderHidden ? { ...options, headerShown: false } : options;
}

export default function TabsLayout() {
  return (
    <Tabs screenOptions={SCREEN_OPTIONS}>
      {VISIBLE_TABS.map((tab) => (
        <Tabs.Screen key={tab.name} name={tab.name} options={visibleTabOptions(tab)} />
      ))}
    </Tabs>
  );
}
