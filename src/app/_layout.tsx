import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  useFonts,
} from '@expo-google-fonts/plus-jakarta-sans';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { AppState, View } from 'react-native';
import { getDb, syncAllActivePlanCycles } from '../db';
import { rescheduleAllReminders } from '../notifications';
import { theme } from '../theme';

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
  });

  useEffect(() => {
    let mounted = true;

    async function initialize() {
      try {
        await getDb();
        await syncAllActivePlanCycles();
        if (mounted) {
          await rescheduleAllReminders();
        }
      } catch (err) {
        console.error('Initialization error:', err);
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

  if (!fontsLoaded && !fontError) {
    return <View style={{ flex: 1, backgroundColor: theme.colors.bg }} />;
  }

  return (
    <>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: theme.colors.bg },
        }}
      >
        <Stack.Screen name="(tabs)" />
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
    </>
  );
}
