import type { TabIconName } from '@/components/tab-icon';

export interface VisibleTab {
  name: string;
  icon: TabIconName;
  title: string;
  tabBarLabel: string;
  isHeaderHidden: boolean;
}

export interface StackRoute {
  name: string;
  title: string;
}

// Routes inside app/(tabs), registered by app/(tabs)/_layout.tsx.
export const VISIBLE_TABS: VisibleTab[] = [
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

// Routes opened by push or deep link, registered on the root Stack in
// app/_layout.tsx. Expo Router redirects a focused hidden tab (`href: null`)
// to the first tab, so these must never be registered as tabs.
export const STACK_ROUTES: StackRoute[] = [
  { name: 'rivals/[leagueId]', title: 'Rivals' },
  { name: 'login', title: 'Sign In' },
  { name: 'auth/callback', title: 'Signing In' },
  { name: '+not-found', title: 'Not Found' },
];

// The root Stack's first route. A cold deep link to a Stack route, such as
// simplyfpl://rivals/1, starts with this anchor underneath it, so the screen
// still has a back button to the tabs.
export const ROOT_ANCHOR = '(tabs)';
