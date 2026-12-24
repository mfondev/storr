import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { AppButton } from '@/components/ui/appButton';
import { Icon } from '@/components/ui/icon';
import { Screen } from '@/components/ui/screen';
import { ScreenHeader } from '@/components/ui/screenHeader';
import { StatusPill } from '@/components/ui/statusPill';
import { isProFeatureId, PRO_FEATURE_IDS, PRO_FEATURES } from '@/constants/pro';
import { IconSize, Radius, Spacing } from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';
import { useTheme } from '@/hooks/use-theme';
import { usePro } from '@/hooks/usePro';
import { success as hapticSuccess } from '@/utils/haptics';
import { stripeCheckOut } from '@/utils/stripe';

type Plan = 'monthly' | 'yearly';

const PLANS: {
  id: Plan;
  name: string;
  price: string;
  cadence: string;
  note?: string;
  badge?: string;
}[] = [
  { id: 'yearly', name: 'Yearly', price: '₦39,900', cadence: 'per year', note: '₦3,325 / month', badge: 'Save 33%' },
  { id: 'monthly', name: 'Monthly', price: '₦4,900', cadence: 'per month' },
];

export default function Subscription() {
  const theme = useTheme();
  const { refreshUser } = useAuth();
  const { isPro } = usePro();
  // Opened from a locked control? Lead with that feature.
  const { feature: featureParam } = useLocalSearchParams<{ feature?: string }>();
  const focus = isProFeatureId(featureParam) ? featureParam : null;
  const [plan, setPlan] = useState<Plan>('yearly');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  // Opening this screen re-reads the plan, so a subscription that finished in
  // the background (or was cancelled on Stripe) shows up straight away.
  useEffect(() => {
    refreshUser().catch(() => {});
  }, [refreshUser]);

  // Run Stripe Checkout, then re-read the plan: the backend flips it to PRO
  // when Stripe's webhook lands, which is usually before the browser closes.
  const handleSubscribe = async () => {
    setError(null);
    setNote(null);
    setLoading(true);
    try {
      await stripeCheckOut(plan);
      const fresh = await refreshUser();
      if (fresh?.plan === 'PRO') {
        hapticSuccess();
        router.back();
        return;
      }
      setNote('If you just subscribed, Pro can take a moment to switch on. Check back here shortly.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setLoading(false);
    }
  };

  const headline = isPro ? "You're on storr Pro" : focus ? PRO_FEATURES[focus].pitch : 'Unlock everything';
  const subline = isPro
    ? 'Everything below is unlocked. Thanks for supporting storr.'
    : focus
      ? `${PRO_FEATURES[focus].body} Plus everything else in Pro.`
      : 'Go Pro for unlimited items, receipt reading and custom reminders, so nothing you own slips through.';
  // The tapped feature first, then the rest in their usual order.
  const featureOrder = focus ? [focus, ...PRO_FEATURE_IDS.filter((id) => id !== focus)] : PRO_FEATURE_IDS;

  return (
    <Screen
      variant="stack"
      footer={
        isPro ? undefined : (
          <View style={styles.footer}>
            <AppButton
              label="Start 7-day free trial"
              icon="sparkles"
              loading={loading}
              onPress={handleSubscribe}
            />
            {error && (
              <ThemedText type="caption" themeColor="coral" style={styles.fine}>
                {error}
              </ThemedText>
            )}
            {note && (
              <ThemedText type="caption" themeColor="textSecondary" style={styles.fine}>
                {note}
              </ThemedText>
            )}
            <ThemedText type="caption" themeColor="textTertiary" style={styles.fine}>
              {plan === 'yearly' ? '₦39,900/year after trial' : '₦4,900/month after trial'} · Cancel anytime
            </ThemedText>
          </View>
        )
      }>
      <ScreenHeader title="storr Pro" />

      <LinearGradient
        colors={[theme.heroStart, theme.heroEnd]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.hero}>
        <View style={[styles.heroIcon, { backgroundColor: theme.heroOverlay }]}>
          <Icon
            name={isPro ? 'checkmark-circle' : focus ? PRO_FEATURES[focus].icon : 'sparkles'}
            size={IconSize.xl}
            color={theme.onPrimary}
          />
        </View>
        <ThemedText type="title" style={[styles.heroTitle, { color: theme.onPrimary }]}>
          {headline}
        </ThemedText>
        <ThemedText type="small" style={[styles.heroSub, { color: theme.heroMuted }]}>
          {subline}
        </ThemedText>
      </LinearGradient>

      <View style={styles.features}>
        {featureOrder.map((id) => {
          const feature = PRO_FEATURES[id];
          const highlighted = id === focus && !isPro;
          return (
            <View
              key={id}
              style={[
                styles.feature,
                highlighted && [styles.featureFocus, { backgroundColor: theme.primaryTint }],
              ]}>
              <View
                style={[
                  styles.featureIcon,
                  { backgroundColor: highlighted ? theme.card : theme.primaryTint },
                ]}>
                <Icon name={feature.icon} size={IconSize.sm} color={theme.primary} />
              </View>
              <View style={styles.featureText}>
                <View style={styles.featureTitleRow}>
                  <ThemedText type="bodyMedium">{feature.title}</ThemedText>
                  {feature.soon && <StatusPill label="Soon" tone="neutral" />}
                </View>
                <ThemedText type="caption" themeColor="textSecondary">
                  {feature.body}
                </ThemedText>
              </View>
            </View>
          );
        })}
      </View>

      {!isPro && <View style={styles.plans}>
        {PLANS.map((entry) => {
          const selected = plan === entry.id;
          return (
            <Pressable
              key={entry.id}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              onPress={() => setPlan(entry.id)}
              style={[
                styles.plan,
                {
                  backgroundColor: theme.card,
                  borderColor: selected ? theme.primary : theme.border,
                },
                selected && { borderWidth: 2 },
              ]}>
              <View
                style={[
                  styles.radio,
                  { borderColor: selected ? theme.primary : theme.borderStrong },
                ]}>
                {selected && <View style={[styles.radioDot, { backgroundColor: theme.primary }]} />}
              </View>
              <View style={styles.planText}>
                <View style={styles.planTop}>
                  <ThemedText type="bodyMedium">{entry.name}</ThemedText>
                  {entry.badge && <StatusPill label={entry.badge} tone="success" />}
                </View>
                {entry.note && (
                  <ThemedText type="caption" themeColor="textSecondary">
                    {entry.note}
                  </ThemedText>
                )}
              </View>
              <View style={styles.planPrice}>
                <ThemedText type="bodyMedium">{entry.price}</ThemedText>
                <ThemedText type="caption" themeColor="textTertiary">
                  {entry.cadence}
                </ThemedText>
              </View>
            </Pressable>
          );
        })}
      </View>}
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: {
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.xxl,
    borderRadius: Radius.xl,
    marginTop: Spacing.sm,
    marginBottom: Spacing.xxl,
  },
  heroIcon: {
    width: 64,
    height: 64,
    borderRadius: Radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.sm,
  },
  heroTitle: {
    textAlign: 'center',
  },
  heroSub: {
    textAlign: 'center',
  },
  features: {
    gap: Spacing.lg,
    marginBottom: Spacing.xxl,
  },
  feature: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  featureIcon: {
    width: 32,
    height: 32,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  featureFocus: {
    padding: Spacing.md,
    marginHorizontal: -Spacing.md,
    borderRadius: Radius.lg,
  },
  featureText: {
    flex: 1,
    gap: Spacing.xxs,
  },
  featureTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  plans: {
    gap: Spacing.md,
  },
  plan: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    padding: Spacing.lg,
    borderWidth: 1,
    borderRadius: Radius.lg,
  },
  radio: {
    width: 22,
    height: 22,
    borderRadius: Radius.pill,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: {
    width: 10,
    height: 10,
    borderRadius: Radius.pill,
  },
  planText: {
    flex: 1,
    gap: Spacing.xxs,
  },
  planTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  planPrice: {
    alignItems: 'flex-end',
  },
  footer: {
    gap: Spacing.sm,
  },
  fine: {
    textAlign: 'center',
  },
});
