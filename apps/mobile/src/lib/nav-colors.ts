import { colors, touchline } from '@simplyfpl/ui/theme';

// Native navigation chrome cannot read Tamagui tokens, so it takes the same
// colour values directly. A separate copy of the page background drifted to
// a slightly different grey from the screens under the header.
export const NAV_COLORS = {
  bg: colors.bg,
  surface: colors.surface,
  border: colors.border,
  brand: colors.brand,
  text: colors.t1,
  inactive: '#A8A8A0',
};

/**
 * Header options shared by the tab and stack navigators. Android defaults
 * to a left-aligned Material title; centring it matches iOS.
 */
export const NAV_HEADER_OPTIONS = {
  headerStyle: { backgroundColor: NAV_COLORS.bg },
  headerTintColor: NAV_COLORS.text,
  headerShadowVisible: false,
  headerTitleAlign: 'center',
} as const;

export const TOUCHLINE_HEADER_OPTIONS = {
  ...NAV_HEADER_OPTIONS,
  headerStyle: { backgroundColor: touchline.ink },
  headerTintColor: touchline.cream,
};

export const TOUCHLINE_TAB_OPTIONS = {
  ...TOUCHLINE_HEADER_OPTIONS,
  tabBarStyle: {
    backgroundColor: touchline.ink,
    borderTopColor: touchline.slate,
  },
  tabBarActiveTintColor: touchline.gold,
  tabBarInactiveTintColor: touchline.cream,
  tabBarActiveBackgroundColor: touchline.slate,
  tabBarLabelStyle: { fontFamily: 'DMSans-Bold', fontSize: 9.5 },
};
