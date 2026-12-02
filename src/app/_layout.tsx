import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { AppState } from 'react-native';
import { getDb, syncAllActivePlanCycles } from '../db';
import { rescheduleAllReminders } from '../notifications';
import { theme } from '../theme';

export default function RootLayout() {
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
