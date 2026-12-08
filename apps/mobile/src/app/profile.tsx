import { router } from 'expo-router';

import { auth } from '@simplyfpl/features';
import { useLocale } from '@simplyfpl/i18n';
import {
  Button,
  Card,
  LocaleSwitcher,
  SectionHeader,
  Text,
  ThemePicker,
  XStack,
  YStack,
} from '@simplyfpl/ui';

import { Screen } from '@/components/screen';
import { useMobileThemeMode } from '@/lib/mobile-theme-provider';
import { useSavedEntryId } from '@/lib/saved-team';

const { useAuth } = auth;

const PRO_FEATURES = [
  'Push notifications for price changes',
  'Transfer planner',
  'Effective ownership tracker',
  'Ad-free experience',
];

interface AccountRowProps {
  label: string;
  value: string;
}

function AccountRow({ label, value }: AccountRowProps) {
  return (
    <XStack justifyContent="space-between" alignItems="center">
      <Text fontFamily="$body" fontSize={12} color="$colorSubtle">
        {label}
      </Text>
      <Text fontFamily="$body" fontSize={13} color="$color">
        {value}
      </Text>
    </XStack>
  );
}

function AccountSection() {
  const { session, user, isPro, isLoading, signOut } = useAuth();

  async function handleSignOut() {
    await signOut();
  }

  if (isLoading) {
    return (
      <Text fontFamily="$body" fontSize={13} color="$colorMuted">
        Loading…
      </Text>
    );
  }
  if (session) {
    return (
      <YStack gap={10}>
        <AccountRow label="Email" value={user?.email ?? '—'} />
        <AccountRow label="Plan" value={isPro ? 'Pro' : 'Free'} />
        <XStack marginTop={4}>
          <Button
            tone="ghost"
            size="sm"
            onPress={() => {
              void handleSignOut();
            }}
          >
            Sign out
          </Button>
        </XStack>
      </YStack>
    );
  }
  return (
    <YStack gap={10}>
      <Text fontFamily="$body" fontSize={13} color="$colorMuted">
        Sign in to sync your team and unlock Pro features.
      </Text>
      <XStack>
        <Button
          tone="primary"
          size="md"
          onPress={() => {
            router.navigate('/login');
          }}
        >
          Sign in
        </Button>
      </XStack>
    </YStack>
  );
}

function YourTeamCard() {
  const { entryId, clear } = useSavedEntryId();
  return (
    <Card paddingHorizontal={20} paddingVertical={18} gap={10}>
      <SectionHeader title="Your Team" />
      {entryId === null ? (
        <Text fontFamily="$body" fontSize={13} color="$colorMuted">
          No team linked yet. Add your FPL team ID on the Home tab.
        </Text>
      ) : (
        <YStack gap={10}>
          <Text fontFamily="$mono" fontSize={20} color="$color">
            Team {entryId}
          </Text>
          <XStack>
            <Button tone="ghost" size="sm" onPress={clear}>
              Forget this team
            </Button>
          </XStack>
        </YStack>
      )}
    </Card>
  );
}

function ProFeaturesCard() {
  return (
    <Card paddingHorizontal={20} paddingVertical={18} gap={10}>
      <SectionHeader title="SimplyFPL Pro" />
      <YStack gap={8}>
        {PRO_FEATURES.map((feature) => (
          <XStack key={feature} gap={8} alignItems="center">
            <Text fontFamily="$body" fontWeight="700" color="$positive">
              ✓
            </Text>
            <Text fontFamily="$body" fontSize={14} color="$color" flex={1}>
              {feature}
            </Text>
          </XStack>
        ))}
      </YStack>
      <Text fontFamily="$body" fontSize={15} fontWeight="700" color="$brand">
        €4 / month · €25 / year
      </Text>
      <Text fontFamily="$body" fontSize={13} color="$colorMuted">
        Subscribe via simplyfpl.com
      </Text>
    </Card>
  );
}

export default function ProfileScreen() {
  const { theme, setTheme } = useMobileThemeMode();
  const { locale, setLocale } = useLocale();

  return (
    <Screen testID="screen-profile">
      <YourTeamCard />

      <Card paddingHorizontal={20} paddingVertical={18} gap={10}>
        <SectionHeader title="Account" />
        <AccountSection />
      </Card>

      <Card paddingHorizontal={20} paddingVertical={18} gap={10}>
        <SectionHeader title="Appearance" />
        <Text fontFamily="$body" fontSize={13} color="$colorMuted">
          Choose your preferred theme.
        </Text>
        <ThemePicker value={theme} onSelect={setTheme} />
      </Card>

      <Card paddingHorizontal={20} paddingVertical={18} gap={10}>
        <SectionHeader title="Language" />
        <Text fontFamily="$body" fontSize={13} color="$colorMuted">
          Choose your preferred language.
        </Text>
        <LocaleSwitcher value={locale} onSelect={setLocale} />
      </Card>

      <ProFeaturesCard />

      <Card paddingHorizontal={20} paddingVertical={6}>
        <SectionHeader title="About" />
        <Text fontFamily="$body" fontSize={13} color="$colorMuted">
          SimplyFPL · Data refreshes every 60 seconds during live gameweeks.
        </Text>
      </Card>
    </Screen>
  );
}
