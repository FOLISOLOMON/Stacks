import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { FooterNote } from '../components/FooterNote';
import { listRecentActivity } from '../db';
import type { ActivityRecord } from '../domain';
import { theme } from '../theme';

export default function RecentActivityScreen() {
  const router = useRouter();
  const [items, setItems] = useState<ActivityRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await listRecentActivity(150);
      setItems(data);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  function handlePress(item: ActivityRecord) {
    if (item.ref_type === 'plan') {
      router.push(`/plans/${item.ref_id}`);
    } else if (item.ref_type === 'goal') {
      router.push(`/goals/${item.ref_id}`);
    }
  }

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            load();
          }}
        />
      }
    >
      <Text style={styles.subtitle}>
        History log of your recorded savings, reversals, and plan updates.
      </Text>

      {loading ? (
        <ActivityIndicator size="large" color={theme.colors.primary} style={styles.loader} />
      ) : items.length === 0 ? (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyTitle}>No recent activity</Text>
          <Text style={styles.emptyText}>
            Actions across your savings plans and goals will appear here.
          </Text>
        </View>
      ) : (
        <View style={styles.listCard}>
          {items.map((item, idx) => (
            <Pressable
              key={item.id}
              style={({ pressed }) => [
                styles.row,
                idx === items.length - 1 ? styles.rowLast : null,
                pressed ? styles.pressed : null,
              ]}
              onPress={() => handlePress(item)}
            >
              <View style={styles.rowHeader}>
                <Text style={styles.refName}>{item.ref_name}</Text>
                <Text style={styles.refType}>
                  {item.ref_type === 'goal' ? 'Goal' : 'Plan'}
                </Text>
              </View>
              <Text style={styles.message}>{item.message}</Text>
              <Text style={styles.time}>{new Date(item.at).toLocaleString()}</Text>
            </Pressable>
          ))}
        </View>
      )}

      <FooterNote />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: theme.colors.bg,
  },
  content: {
    padding: theme.spacing.lg,
  },
  subtitle: {
    fontSize: 13,
    color: theme.colors.textSecondary,
    marginBottom: theme.spacing.md,
  },
  loader: {
    marginTop: 48,
  },
  listCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    overflow: 'hidden',
  },
  row: {
    padding: theme.spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  rowLast: {
    borderBottomWidth: 0,
  },
  pressed: {
    backgroundColor: theme.colors.surfaceMuted,
  },
  rowHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  refName: {
    fontSize: 13,
    fontWeight: '700',
    color: theme.colors.primaryDark,
  },
  refType: {
    fontSize: 11,
    fontWeight: '600',
    color: theme.colors.textMuted,
    textTransform: 'uppercase',
  },
  message: {
    fontSize: 14,
    color: theme.colors.text,
    lineHeight: 20,
    marginBottom: 4,
  },
  time: {
    fontSize: 11,
    color: theme.colors.textMuted,
  },
  emptyBox: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.lg,
    padding: theme.spacing.xl,
    borderWidth: 1,
    borderColor: theme.colors.border,
    alignItems: 'center',
    marginTop: theme.spacing.md,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: theme.colors.text,
    marginBottom: 6,
  },
  emptyText: {
    fontSize: 14,
    color: theme.colors.textSecondary,
    textAlign: 'center',
  },
});
