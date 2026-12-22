import { BlurView } from 'expo-blur';
import * as Calendar from 'expo-calendar';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { Fragment, useState } from 'react';
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Avatar } from '@/components/ui/avatar';
import { EmptyState } from '@/components/ui/emptyState';
import { GlassCard } from '@/components/ui/glassCard';
import { Icon, type IconName } from '@/components/ui/icon';
import { IconButton } from '@/components/ui/iconButton';
import { MaskedView } from '@/components/ui/maskedView';
import { ProgressBar } from '@/components/ui/progressBar';
import { ReceiptViewer } from '@/components/ui/receiptViewer';
import { StatusPill, type StatusTone } from '@/components/ui/statusPill';
import { IconSize, Layout, Mask, Radius, Spacing } from '@/constants/theme';
import { useAuth, displayNameOf } from '@/hooks/use-auth';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useTheme } from '@/hooks/use-theme';
import { useItem } from '@/hooks/use-item';
import {
  formatCategory,
  formatDate,
  formatPrice,
  formatRelativeDate,
} from '@/utils/format';
import type { Item } from '@/utils/types';

const DAY_MS = 86_400_000;
// How far down the screen the title sits before the content begins (fraction of height).
const REVEAL_RATIO = 0.46;

// Warranty coverage math — kept out of render so the "now" lookup isn't impure.
function coverageFor(detail: Item) {
  const now = Date.now();
  const warrantyAt = detail.warrantyExpiresAt ? new Date(detail.warrantyExpiresAt) : null;
  const purchaseAt = detail.purchaseDate ? new Date(detail.purchaseDate) : null;
  const daysLeft = warrantyAt ? Math.round((warrantyAt.getTime() - now) / DAY_MS) : null;
  const remaining =
    warrantyAt && purchaseAt && warrantyAt.getTime() > purchaseAt.getTime()
      ? Math.min(
          1,
          Math.max(0, (warrantyAt.getTime() - now) / (warrantyAt.getTime() - purchaseAt.getTime())),
        )
      : 0;
  const tone: StatusTone =
    daysLeft === null ? 'neutral' : daysLeft <= 0 ? 'danger' : daysLeft <= 30 ? 'warning' : 'success';
  return { warrantyAt, daysLeft, remaining, tone };
}

export default function ItemDetail() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { height: screenHeight } = useWindowDimensions();
  const isDark = useColorScheme() === 'dark';
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { item } = useItem();
  const { user } = useAuth();
  // The signed-in user's name, for the profile avatar's initials fallback.
  const profileName = displayNameOf(user) || '?';
  // Tap any amount to hide it (privacy); tap again to reveal.
  const [priceHidden, setPriceHidden] = useState(false);
  const [receiptOpen, setReceiptOpen] = useState(false);

  const detail = item.find((entry) => entry.id === id) ?? null;

  if (!detail) {
    return (
      <ThemedView style={styles.root}>
        <View style={{ paddingTop: insets.top + Spacing.xxl }}>
          <EmptyState
            icon="help-circle-outline"
            title="Item not found"
            body="This item may have been removed."
            actionLabel="Back to inventory"
            onAction={() => router.back()}
          />
        </View>
      </ThemedView>
    );
  }

  // Non-null item for the handlers below (we're past the not-found guard).
  const current: Item = detail;

  // Pick a writable calendar: the device default, else the first editable one.
  async function resolveCalendar(): Promise<Calendar.ExpoCalendar | null> {
    try {
      return Calendar.getDefaultCalendarSync();
    } catch {
      const calendars = await Calendar.getCalendars(Calendar.EntityTypes.EVENT);
      return calendars.find((cal) => cal.allowsModifications) ?? null;
    }
  }

  // Adds the item's warranty/expiry date to the device calendar as an all-day
  // event, with an alarm `remindDaysBefore` days ahead. Asks for permission on tap.
  async function addReminderToCalendar() {
    if (Platform.OS === 'web') {
      Alert.alert('Not available on web', 'Calendar reminders work in the mobile app.');
      return;
    }

    // Warranty first, then product expiry — whichever date this item has.
    const lapseIso = current.warrantyExpiresAt ?? current.expiryDate;
    if (!lapseIso) {
      Alert.alert('Nothing to remind about', 'This item has no warranty or expiry date yet.');
      return;
    }

    const { status } = await Calendar.requestCalendarPermissions();
    if (status !== 'granted') {
      Alert.alert('Calendar access needed', 'Allow calendar access to add this reminder.');
      return;
    }

    const calendar = await resolveCalendar();
    if (!calendar) {
      Alert.alert('No calendar found', 'There is no calendar on this device to add the reminder to.');
      return;
    }

    const lapseDate = new Date(lapseIso);
    const isWarranty = Boolean(current.warrantyExpiresAt);
    const leadDays = current.remindDaysBefore ?? 7;

    try {
      await calendar.createEvent({
        title: `${current.name} ${isWarranty ? 'warranty expires' : 'expires'}`,
        startDate: lapseDate,
        endDate: lapseDate,
        allDay: true,
        notes: 'Reminder from storr.',
        // relativeOffset is minutes before the event; negative = ahead of the date.
        alarms: [{ relativeOffset: -leadDays * 24 * 60 }],
      });
      Alert.alert(
        'Reminder set',
        `Added to your calendar for ${formatDate(lapseIso)}, with ${leadDays} days of notice.`,
      );
    } catch {
      Alert.alert('Could not set reminder', 'Something went wrong adding it to your calendar.');
    }
  }

  // Warranty coverage, derived from purchase + warranty dates.
  const { warrantyAt, daysLeft, remaining, tone: coverageTone } = coverageFor(detail);

  const togglePrice = () => setPriceHidden((hidden) => !hidden);
  // Four bold asterisks stand in for the amount while it's hidden.
  const priceText = priceHidden ? '****' : formatPrice(detail.priceCents, detail.currency);

  const facts: { label: string; value: string; icon: IconName; onPress?: () => void }[] = [
    { label: 'Purchased', value: formatDate(detail.purchaseDate) || '—', icon: 'calendar-outline' },
    { label: 'Price', value: priceText, icon: 'cash-outline', onPress: togglePrice },
    { label: 'Store', value: detail.store || '—', icon: 'storefront-outline' },
    { label: 'Quantity', value: String(detail.quantity ?? 1), icon: 'layers-outline' },
  ];

  const details: { label: string; value: string }[] = [
    { label: 'Brand', value: detail.brand || '—' },
    { label: 'Serial number', value: detail.serialNumber || '—' },
    { label: 'Barcode', value: detail.barcode || '—' },
    { label: 'Reminder', value: `${detail.remindDaysBefore} days before` },
  ];

  // Quick actions shown as a labelled icon row just under the title.
  const quickActions: { label: string; icon: IconName; onPress: () => void }[] = [
    {
      label: 'Share',
      icon: 'share-outline',
      onPress: () =>
        Share.share({
          message: `${detail.name}${detail.brand ? ` · ${detail.brand}` : ''} — tracked in storr`,
        }),
    },
    {
      label: 'Edit',
      icon: 'create-outline',
      onPress: () => router.push({ pathname: '/add-item', params: { id: detail.id } }),
    },
    { label: 'Reminder', icon: 'alarm-outline', onPress: addReminderToCalendar },
  ];

  // The title/content starts this far down, leaving the sharp top of the photo visible.
  const revealHeight = Math.round(screenHeight * REVEAL_RATIO);

  // On iOS the cards are dark Liquid Glass, so their text goes light; on Android they
  // fall back to normal solid light cards, so the usual dark theme text stays.
  const onGlass = isLiquidGlassAvailable();
  const cardText = onGlass ? '#FFFFFF' : theme.text;
  const cardTextDim = onGlass ? 'rgba(255, 255, 255, 0.72)' : theme.textSecondary;
  const cardTextFaint = onGlass ? 'rgba(255, 255, 255, 0.55)' : theme.textTertiary;
  const cardBorder = onGlass ? 'rgba(255, 255, 255, 0.14)' : theme.border;

  return (
    <ThemedView style={styles.root}>
      {/* Fixed, full-screen photo behind everything: it never scrolls. Sharp for the
          top quarter, then the blur eases in and deepens toward the bottom. */}
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        {detail.imageUrl ? (
          <>
            <Image source={{ uri: detail.imageUrl }} style={StyleSheet.absoluteFill} contentFit="cover" />
            <MaskedView
              style={StyleSheet.absoluteFill}
              maskElement={
                // Clear for the top ~quarter, then a long ramp to fully frosted.
                <LinearGradient
                  colors={[Mask.transparent, Mask.transparent, Mask.opaque]}
                  locations={[0, 0.24, 0.62]}
                  style={StyleSheet.absoluteFill}
                />
              }>
              <BlurView
                intensity={70}
                tint={isDark ? 'dark' : 'light'}
                blurMethod="dimezisBlurViewSdk31Plus"
                style={StyleSheet.absoluteFill}
              />
            </MaskedView>
            {/* Soft darkening lower down so the white title stays legible. */}
            <LinearGradient
              colors={['transparent', 'rgba(0,0,0,0.5)']}
              locations={[0.4, 0.95]}
              style={StyleSheet.absoluteFill}
            />
          </>
        ) : (
          <LinearGradient
            colors={[theme.heroStart, theme.heroEnd]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}>
            <View style={[styles.orb, styles.orbA, { backgroundColor: theme.heroOverlay }]} />
            <View style={[styles.orb, styles.orbB, { backgroundColor: theme.heroOverlay }]} />
          </LinearGradient>
        )}
      </View>

      {/* Only this scrolls — the photo underneath stays put. */}
      <ScrollView
        style={styles.scroll}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: insets.bottom + Spacing.xxl }}>
        {/* Empty space that reveals the sharp top of the fixed photo. */}
        <View style={{ height: revealHeight }} />

        {/* Labelled liquid-glass actions, above the name. */}
        <View style={styles.quickRow}>
          {quickActions.map((quick) => (
            <Pressable
              key={quick.label}
              style={styles.quickAction}
              onPress={quick.onPress}
              accessibilityRole="button"
              accessibilityLabel={quick.label}>
              {onGlass ? (
                <GlassView
                  glassEffectStyle="regular"
                  colorScheme="dark"
                  isInteractive
                  style={styles.quickCircle}>
                  <Icon name={quick.icon} size={IconSize.md} color="#FFFFFF" />
                </GlassView>
              ) : (
                <View style={[styles.quickCircle, styles.quickCircleFallback]}>
                  <Icon name={quick.icon} size={IconSize.md} color="#FFFFFF" />
                </View>
              )}
              <ThemedText type="caption" style={styles.onPhoto}>
                {quick.label}
              </ThemedText>
            </Pressable>
          ))}
        </View>

        {/* Item title + price, laid over the photo. */}
        <View style={styles.heroTitle}>
          <View style={styles.heroTitleText}>
            <ThemedText type="title" style={styles.onPhoto} numberOfLines={2}>
              {detail.name}
            </ThemedText>
            <ThemedText type="small" style={styles.onPhotoDim}>
              {formatCategory(detail.category)}
              {detail.brand ? ` · ${detail.brand}` : ''}
            </ThemedText>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={priceHidden ? 'Show price' : 'Hide price'}
            onPress={togglePrice}
            hitSlop={8}>
            <ThemedText type="subtitle" style={styles.onPhoto}>
              {priceText}
            </ThemedText>
          </Pressable>
        </View>

        <View style={styles.content}>
          <GlassCard padding="none" colorScheme="dark">
            <View style={styles.factsGrid}>
              {facts.map((fact, index) => {
                const factStyle = [
                  styles.fact,
                  index % 2 === 0 && { borderRightWidth: StyleSheet.hairlineWidth, borderRightColor: cardBorder },
                  index < 2 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: cardBorder },
                ];
                const content = (
                  <>
                    <Icon name={fact.icon} size={IconSize.sm} color={cardTextFaint} />
                    <ThemedText type="caption" style={{ color: cardTextDim }}>
                      {fact.label}
                    </ThemedText>
                    <ThemedText type="bodyMedium" style={{ color: cardText }}>
                      {fact.value}
                    </ThemedText>
                  </>
                );
                return (
                  <Fragment key={fact.label}>
                    {fact.onPress ? (
                      <Pressable
                        style={factStyle}
                        onPress={fact.onPress}
                        accessibilityRole="button"
                        accessibilityLabel={priceHidden ? 'Show price' : 'Hide price'}>
                        {content}
                      </Pressable>
                    ) : (
                      <View style={factStyle}>{content}</View>
                    )}
                  </Fragment>
                );
              })}
            </View>
          </GlassCard>

          {warrantyAt && (
            <GlassCard style={styles.coverage} colorScheme="dark">
              <View style={styles.coverageTop}>
                <View style={[styles.coverageIcon, { backgroundColor: theme.card }]}>
                  <Icon name="shield-checkmark-outline" size={IconSize.md} color={theme.primary} />
                </View>
                <View style={styles.coverageText}>
                  <ThemedText type="bodyMedium" style={{ color: cardText }}>
                    Warranty
                  </ThemedText>
                  <ThemedText type="small" style={{ color: cardTextDim }}>
                    {daysLeft !== null && daysLeft > 0
                      ? `${daysLeft} days of coverage left`
                      : 'Coverage has ended'}
                  </ThemedText>
                </View>
                <StatusPill label={formatRelativeDate(detail.warrantyExpiresAt)} tone={coverageTone} dot />
              </View>
              <ProgressBar value={remaining} tone={coverageTone} />
            </GlassCard>
          )}

          {detail.expiryDate && (
            <GlassCard style={styles.coverage} colorScheme="dark">
              <View style={styles.coverageTop}>
                <View style={[styles.coverageIcon, { backgroundColor: theme.card }]}>
                  <Icon name="time-outline" size={IconSize.md} color={theme.coral} />
                </View>
                <View style={styles.coverageText}>
                  <ThemedText type="bodyMedium" style={{ color: cardText }}>
                    Expires
                  </ThemedText>
                  <ThemedText type="small" style={{ color: cardTextDim }}>
                    {formatDate(detail.expiryDate)}
                  </ThemedText>
                </View>
                <StatusPill label={formatRelativeDate(detail.expiryDate)} tone="warning" dot />
              </View>
            </GlassCard>
          )}

          <View style={styles.section}>
            <ThemedText type="label" style={[styles.sectionLabel, styles.onPhotoDim]}>
              Details
            </ThemedText>
            <GlassCard padding="none" colorScheme="dark">
              {details.map((row, index) => (
                <View
                  key={row.label}
                  style={[
                    styles.detailRow,
                    index < details.length - 1 && {
                      borderBottomWidth: StyleSheet.hairlineWidth,
                      borderBottomColor: cardBorder,
                    },
                  ]}>
                  <ThemedText type="small" style={{ color: cardTextDim }}>
                    {row.label}
                  </ThemedText>
                  <ThemedText
                    type="small"
                    numberOfLines={1}
                    style={[styles.detailValue, { color: cardText }]}>
                    {row.value}
                  </ThemedText>
                </View>
              ))}
            </GlassCard>
          </View>

          {detail.receiptUrl ? (
            <View style={styles.section}>
              <ThemedText type="label" style={[styles.sectionLabel, styles.onPhotoDim]}>
                Receipt
              </ThemedText>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="View receipt"
                onPress={() => setReceiptOpen(true)}>
                <GlassCard colorScheme="dark" style={styles.coverageTop}>
                  <Image
                    source={{ uri: detail.receiptUrl }}
                    style={styles.receiptThumb}
                    contentFit="cover"
                  />
                  <View style={styles.coverageText}>
                    <ThemedText type="bodyMedium" style={{ color: cardText }}>
                      Receipt
                    </ThemedText>
                    <ThemedText type="small" style={{ color: cardTextDim }}>
                      Tap to view
                    </ThemedText>
                  </View>
                  <Icon name="expand-outline" size={IconSize.md} color={cardTextDim} />
                </GlassCard>
              </Pressable>
            </View>
          ) : null}

          {detail.notes ? (
            <View style={styles.section}>
              <ThemedText type="label" style={[styles.sectionLabel, styles.onPhotoDim]}>
                Notes
              </ThemedText>
              <GlassCard colorScheme="dark">
                <ThemedText type="small" style={{ color: cardTextDim }}>
                  {detail.notes}
                </ThemedText>
              </GlassCard>
            </View>
          ) : null}
        </View>
      </ScrollView>

      <ReceiptViewer
        uri={receiptOpen ? (detail.receiptUrl ?? null) : null}
        onClose={() => setReceiptOpen(false)}
      />

      {/* Fixed top chrome over the photo: back (left) · share (centre) · profile (right). */}
      <View
        style={[styles.heroBar, { top: insets.top + Spacing.sm }]}
        pointerEvents="box-none">
        {onGlass ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={() => router.back()}
            hitSlop={6}>
            <GlassView
              glassEffectStyle="regular"
              colorScheme="dark"
              isInteractive
              style={styles.glassIconButton}>
              <Icon name="chevron-back" size={IconSize.md} color="#FFFFFF" />
            </GlassView>
          </Pressable>
        ) : (
          <IconButton icon="chevron-back" accessibilityLabel="Go back" variant="onHero" onPress={() => router.back()} />
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Your profile"
          onPress={() => router.push('/profile')}
          hitSlop={6}
          style={styles.avatarRing}>
          <Avatar name={profileName} size={38} uri={user?.avatarUrl} />
        </Pressable>
      </View>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  scroll: {
    flex: 1,
    // Transparent so the fixed photo shows through behind the content.
    backgroundColor: 'transparent',
  },
  heroBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    width: '100%',
    maxWidth: Layout.maxContentWidth,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Layout.screenPadding,
  },
  // Liquid-glass back button (iOS); matches the standard 40pt icon button size.
  glassIconButton: {
    width: 40,
    height: 40,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  // A thin light ring lifts the avatar off the photo behind it.
  avatarRing: {
    borderRadius: Radius.pill,
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.6)',
    overflow: 'hidden',
  },
  heroTitle: {
    width: '100%',
    maxWidth: Layout.maxContentWidth,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: Spacing.lg,
    paddingHorizontal: Layout.screenPadding,
    paddingBottom: Spacing.lg,
  },
  heroTitleText: {
    flex: 1,
    gap: Spacing.xs,
  },
  // White text over the photo (independent of light/dark theme).
  onPhoto: {
    color: '#FFFFFF',
  },
  onPhotoDim: {
    color: 'rgba(255, 255, 255, 0.82)',
  },
  orb: {
    position: 'absolute',
    borderRadius: Radius.pill,
  },
  orbA: {
    width: 260,
    height: 260,
    top: -120,
    right: -90,
  },
  orbB: {
    width: 160,
    height: 160,
    bottom: -70,
    left: -40,
  },
  content: {
    width: '100%',
    maxWidth: Layout.maxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: Layout.screenPadding,
    gap: Spacing.xl,
  },
  factsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  fact: {
    width: '50%',
    padding: Spacing.lg,
    gap: Spacing.xs,
  },
  coverage: {
    gap: Spacing.lg,
  },
  coverageTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  coverageIcon: {
    width: 40,
    height: 40,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  coverageText: {
    flex: 1,
    gap: Spacing.xxs,
  },
  section: {
    gap: Spacing.sm,
  },
  sectionLabel: {
    paddingHorizontal: Spacing.xs,
  },
  receiptThumb: {
    width: 48,
    height: 48,
    borderRadius: Radius.sm,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.lg,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
  },
  detailValue: {
    flexShrink: 1,
    textAlign: 'right',
  },
  quickRow: {
    width: '100%',
    maxWidth: Layout.maxContentWidth,
    alignSelf: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    gap: Spacing.xxl,
    paddingHorizontal: Layout.screenPadding,
    marginBottom: Spacing.lg,
  },
  quickAction: {
    alignItems: 'center',
    gap: Spacing.sm,
  },
  quickCircle: {
    width: 56,
    height: 56,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  // Android / no-glass fill: a dark translucent circle behind the white icon.
  quickCircleFallback: {
    backgroundColor: 'rgba(0, 0, 0, 0.32)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.18)',
  },
});
