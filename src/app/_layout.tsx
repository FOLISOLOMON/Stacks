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
          headerStyle: { backgroundColor: theme.colors.surface },
          headerTintColor: theme.colors.text,
          headerTitleStyle: { fontWeight: '700' },
          contentStyle: { backgroundColor: theme.colors.bg },
        }}
      >
        <Stack.Screen name="index" options={{ title: 'STACKZ', headerShown: false }} />
        <Stack.Screen name="plans/index" options={{ title: 'Savings Plans' }} />
        <Stack.Screen name="plans/new" options={{ title: 'New Savings Plan' }} />
        <Stack.Screen name="plans/archived" options={{ title: 'Archived Plans' }} />
        <Stack.Screen name="plans/[id]" options={{ title: 'Plan Details' }} />
        <Stack.Screen name="plans/[id]/history" options={{ title: 'Cycle History' }} />
        <Stack.Screen name="plans/cycle/[cycleId]" options={{ title: 'Cycle Details' }} />
        <Stack.Screen name="goals/index" options={{ title: 'Goals' }} />
        <Stack.Screen name="goals/new" options={{ title: 'New Goal' }} />
        <Stack.Screen name="goals/archived" options={{ title: 'Archived Goals' }} />
        <Stack.Screen name="goals/[id]" options={{ title: 'Goal Details' }} />
        <Stack.Screen name="activity" options={{ title: 'Recent Activity' }} />
      </Stack>
    </>
  );
}
