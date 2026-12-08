import type { ColorValue } from 'react-native';

import { Tabs } from 'expo-router';

import { TabIcon } from '@/components/tab-icon';
import type { TabIconName } from '@/components/tab-icon';
import { NAV_COLORS } from '@/lib/nav-colors';

function tabIcon(name: TabIconName) {
  return function Icon({ color }: { color: ColorValue }) {
    return <TabIcon name={name} color={color} />;
  };
}

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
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
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          tabBarIcon: tabIcon('home'),
          title: 'Live Rank',
          tabBarLabel: 'Home',
          headerShown: false,
        }}
      />
      <Tabs.Screen
        name="leagues"
        options={{
          tabBarIcon: tabIcon('leagues'),
          title: 'Mini-Leagues',
          tabBarLabel: 'Leagues',
          headerShown: false,
        }}
      />
      <Tabs.Screen
        name="h2h"
        options={{
          tabBarIcon: tabIcon('h2h'),
          title: 'Head to Head',
          tabBarLabel: 'H2H',
          headerShown: false,
        }}
      />
      <Tabs.Screen
        name="planner"
        options={{
          tabBarIcon: tabIcon('planner'),
          title: 'Transfer Planner',
          tabBarLabel: 'Planner',
          headerShown: false,
        }}
      />
      <Tabs.Screen
        name="prices"
        options={{
          tabBarIcon: tabIcon('prices'),
          title: 'Price Changes',
          tabBarLabel: 'Prices',
          headerShown: false,
        }}
      />
      <Tabs.Screen
        name="threats"
        options={{
          tabBarIcon: tabIcon('threats'),
          title: 'Threats',
          tabBarLabel: 'Threats',
          headerShown: false,
        }}
      />
      <Tabs.Screen
        name="frank"
        options={{
          tabBarIcon: tabIcon('frank'),
          title: 'Frank',
          tabBarLabel: 'Frank',
          headerShown: false,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          tabBarIcon: tabIcon('profile'),
          title: 'Profile',
          tabBarLabel: 'Profile',
        }}
      />
    </Tabs>
  );
}
