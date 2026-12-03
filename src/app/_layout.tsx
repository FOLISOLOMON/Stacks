import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  useFonts,
} from '@expo-google-fonts/plus-jakarta-sans';
import { Stack, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useRef, useState } from 'react';
import { AppState, View } from 'react-native';
import { LaunchSplashOverlay } from '../components/LaunchSplashOverlay';
import { getDb, getProfile, syncAllActivePlanCycles } from '../db';
import { rescheduleAllReminders } from '../notifications';
import { theme } from '../theme';

export default function RootLayout() {
  const router = useRouter();
  const [fontsLoaded, fontError] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
  });
  const [showLaunchSplash, setShowLaunchSplash] = useState(true);
  const [onboardingChecked, setOnboardingChecked] = useState(false);
  const [needsOnboarding, setNeedsOnboarding] = useState(false);
  const redirectedRef = useRef(false);

  useEffect(() => {
    let mounted = true;

    async function initialize() {
      try {
        await getDb();
        await syncAllActivePlanCycles();
        const profile = await getProfile();
        if (mounted) {
          setNeedsOnboarding(profile.onboarded === 0);
          setOnboardingChecked(true);
          await rescheduleAllReminders();
        }
      } catch (err) {
        console.error('Initialization error:', err);
        if (mounted) {
          setOnboardingChecked(true);
        }
      }
    }

    initialize();

    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        syncAllActivePlanCycles()
          .then(() => rescheduleAllReminders())
          .catch(() => {});
      }
    });

    return () => {
      mounted = false;
      sub.remove();
    };
  }, []);

  useEffect(() => {
    if (
      (fontsLoaded || fontError) &&
      onboardingChecked &&
      needsOnboarding &&
      !redirectedRef.current
    ) {
      redirectedRef.current = true;
      router.replace('/onboarding');
    }
  }, [fontsLoaded, fontError, onboardingChecked, needsOnboarding, router]);

  if (!fontsLoaded && !fontError) {
    return <View style={{ flex: 1, backgroundColor: theme.colors.forest }} />;
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.bg }}>
      <StatusBar style={showLaunchSplash ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: theme.colors.bg },
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen
          name="onboarding"
          options={{ gestureEnabled: false, animation: 'fade' }}
        />
        <Stack.Screen name="profile" />
        <Stack.Screen name="plans/new" />
        <Stack.Screen name="plans/archived" />
        <Stack.Screen name="plans/[id]" />
        <Stack.Screen name="plans/[id]/history" />
        <Stack.Screen name="plans/cycle/[cycleId]" />
        <Stack.Screen name="goals/new" />
        <Stack.Screen name="goals/archived" />
        <Stack.Screen name="goals/[id]" />
      </Stack>
      {showLaunchSplash ? (
        <LaunchSplashOverlay onFinish={() => setShowLaunchSplash(false)} />
      ) : null}
    </View>
  );
}
