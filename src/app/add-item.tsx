import DateTimePicker from "@react-native-community/datetimepicker";
import { Image } from "expo-image";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import {
  Children,
  Fragment,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  type TextInputProps,
} from "react-native";
import Animated, { FadeInDown, ZoomIn } from "react-native-reanimated";
import Svg, { Defs, Ellipse, RadialGradient, Rect, Stop } from "react-native-svg";

import { ThemedText } from "@/components/themed-text";
import { categoryTone, glyphForCategory } from "@/components/ui/categoryIcon";
import { GlassButton } from "@/components/ui/glassButton";
import { GlassCard } from "@/components/ui/glassCard";
import { Icon, type IconName } from "@/components/ui/icon";
import { PressableScale } from "@/components/ui/pressableScale";
import { ProBadge } from "@/components/ui/proBadge";
import { ReceiptViewer } from "@/components/ui/receiptViewer";
import { Screen } from "@/components/ui/screen";
import { ScreenHeader } from "@/components/ui/screenHeader";
import { SegmentedControl } from "@/components/ui/segmentedControl";
import {
  Elevation,
  Fonts,
  IconSize,
  Layout,
  Radius,
  Spacing,
  type ThemeColor,
} from "@/constants/theme";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { useTheme } from "@/hooks/use-theme";
import { useItem } from "@/hooks/use-item";
import { usePro } from "@/hooks/usePro";
import { FREE_REMIND_DAYS } from "@/constants/pro";
import { ItemLimitError } from "@/utils/items";
import {
  error as hapticError,
  selection as hapticSelection,
  success as hapticSuccess,
  warning as hapticWarning,
} from "@/utils/haptics";
import {
  PhotoPermissionError,
  pickPhotoDataUri,
  pickReceiptPhoto,
  presentPhotoMenu,
  type PhotoSource,
} from "@/utils/photo";
import { isReceiptScanAvailable, scanReceipt } from "@/utils/ocr";
import { takePendingBarcode } from "@/utils/scanBridge";
import { type Category, type Item } from "@/utils/types";

// Mirrors the backend Category enum. Icons come from the shared category glyphs.
const CATEGORIES: { value: Category; label: string }[] = [
  { value: "ELECTRONICS", label: "Electronics" },
  { value: "HOME", label: "Home" },
  { value: "WORK", label: "Work" },
  { value: "FOOD", label: "Food" },
  { value: "PERSONAL_CARE", label: "Personal care" },
  { value: "VEHICLE", label: "Vehicle" },
  { value: "CLOTHING", label: "Clothing" },
  { value: "OTHER", label: "Other" },
];

const CURRENCIES = ["NGN", "USD", "EUR", "GBP"];
const REMIND_OPTIONS = [3, 7, 14, 30];

// Each block springs up a beat after the one above it. Layout animations follow
// the system Reduce Motion setting.
const enter = (step: number) => FadeInDown.delay(step * 45).springify().damping(20).stiffness(170);

// Perishable categories track an expiry date; everything else tracks a warranty.
const EXPIRY_CATEGORIES = new Set(["FOOD", "PERSONAL_CARE"]);
const dateKindFor = (category: string): "warranty" | "expiry" =>
  EXPIRY_CATEGORIES.has(category) ? "expiry" : "warranty";

// End of today, so the whole of today is selectable but future days are not.
const endOfToday = (): Date => {
  const date = new Date();
  date.setHours(23, 59, 59, 999);
  return date;
};

// One year after `from` (or today): the usual length of a warranty.
const aYearAfter = (from: Date | null): Date => {
  const date = new Date(from ?? Date.now());
  date.setFullYear(date.getFullYear() + 1);
  return date;
};

// "2 years" / "18 months" / "3 weeks" of cover between two dates, or null.
function coverSpan(from: Date | null, to: Date | null): string | null {
  if (!from || !to || to <= from) return null;
  const months =
    (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth());
  if (months >= 12 && months % 12 === 0) {
    const years = months / 12;
    return `${years} ${years === 1 ? "year" : "years"}`;
  }
  if (months >= 1) return `${months} ${months === 1 ? "month" : "months"}`;
  const weeks = Math.round((to.getTime() - from.getTime()) / (7 * 86_400_000));
  return weeks >= 1 ? `${weeks} ${weeks === 1 ? "week" : "weeks"}` : null;
}

// Whether a chosen date has already passed (compared by day, ignoring the time).
// Kept out of render because it reads the clock.
const isExpired = (date: Date | null): boolean => {
  if (!date) return false;
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  return date < startOfToday;
};

// The in-progress form, kept alive while the modal is closed (this session only),
// so reopening restores whatever was typed. Cleared after a successful save.
type Draft = {
  name: string;
  brand: string;
  category: Category;
  price: string;
  currencyIndex: number;
  quantity: number;
  store: string;
  purchaseDate: Date | null;
  warrantyExpiresAt: Date | null;
  expiryDate: Date | null;
  serialNumber: string;
  barcode: string;
  remindDays: number;
  notes: string;
};

const emptyDraft = (): Draft => ({
  name: "",
  brand: "",
  category: "ELECTRONICS",
  price: "",
  currencyIndex: 0,
  quantity: 1,
  store: "",
  purchaseDate: null,
  warrantyExpiresAt: null,
  expiryDate: null,
  serialNumber: "",
  barcode: "",
  remindDays: 7,
  notes: "",
});

let draft: Draft = emptyDraft();

// Prefill the form from an existing item when editing.
function draftFromItem(it: Item): Draft {
  const currencyIndex = CURRENCIES.indexOf(it.currency);
  return {
    name: it.name,
    brand: it.brand ?? "",
    category: it.category,
    price: it.priceCents != null ? (it.priceCents / 100).toString() : "",
    currencyIndex: currencyIndex >= 0 ? currencyIndex : 0,
    quantity: it.quantity ?? 1,
    store: it.store ?? "",
    purchaseDate: it.purchaseDate ? new Date(it.purchaseDate) : null,
    warrantyExpiresAt: it.warrantyExpiresAt ? new Date(it.warrantyExpiresAt) : null,
    expiryDate: it.expiryDate ? new Date(it.expiryDate) : null,
    serialNumber: it.serialNumber ?? "",
    barcode: it.barcode ?? "",
    remindDays: it.remindDaysBefore ?? 7,
    notes: it.notes ?? "",
  };
}

export default function AddItem() {
  const theme = useTheme();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { addItem, updateItem, item } = useItem();
  const { isPro, atItemLimit, itemLimit, openPaywall } = usePro();
  const existing = id ? (item.find((entry) => entry.id === id) ?? null) : null;
  const editing = existing !== null;
  // Adding (not editing) past the free limit goes to the Pro screen instead.
  const blockedByLimit = !editing && atItemLimit;
  // Editing prefills from the item; adding restores the kept draft.
  const initial = existing ? draftFromItem(existing) : draft;

  const [name, setName] = useState(initial.name);
  const [brand, setBrand] = useState(initial.brand);
  const [category, setCategory] = useState(initial.category);
  const [price, setPrice] = useState(initial.price);
  const [currencyIndex, setCurrencyIndex] = useState(initial.currencyIndex);
  const [quantity, setQuantity] = useState(initial.quantity);
  const [store, setStore] = useState(initial.store);
  const [purchaseDate, setPurchaseDate] = useState<Date | null>(initial.purchaseDate);
  const [warrantyExpiresAt, setWarrantyExpiresAt] = useState<Date | null>(
    initial.warrantyExpiresAt,
  );
  const [expiryDate, setExpiryDate] = useState<Date | null>(initial.expiryDate);
  const [serialNumber, setSerialNumber] = useState(initial.serialNumber);
  const [barcode, setBarcode] = useState(initial.barcode);
  const [remindDays, setRemindDays] = useState(initial.remindDays);
  const [notes, setNotes] = useState(initial.notes);
  const [imageUri, setImageUri] = useState<string | null>(existing?.imageUrl ?? null);
  // The attached receipt photo (data URI or saved URL), or null when there's none.
  const [receiptUri, setReceiptUri] = useState<string | null>(existing?.receiptUrl ?? null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [success, setSuccess] = useState(false);
  const [readingReceipt, setReadingReceipt] = useState(false);
  // What happened to the last receipt, shown on the receipt tile.
  const [receiptNote, setReceiptNote] = useState<string | null>(null);
  const [viewingReceipt, setViewingReceipt] = useState(false);

  // When the scanner closes, pick up the barcode it read.
  useFocusEffect(
    useCallback(() => {
      const scanned = takePendingBarcode();
      if (scanned) setBarcode(scanned);
    }, []),
  );

  // Barcode scanning is Pro; typing the code in stays free.
  const openScanner = () => (isPro ? router.push('/scan') : openPaywall('barcode'));

  // Take a photo or pick one — stored as a data URI so it saves to the backend.
  const handlePickPhoto = async (source: PhotoSource) => {
    setError(null);
    try {
      // Keep the photo's natural (portrait) shape — the detail screen shows it as a
      // full-height banner, so skip the square crop editor.
      const dataUri = await pickPhotoDataUri(source, { allowsEditing: false });
      if (dataUri) setImageUri(dataUri);
    } catch (err) {
      setError(
        err instanceof PhotoPermissionError
          ? err.message
          : "Could not open the photo. Please try again.",
      );
    }
  };

  // Offer camera / library (and Remove once a photo is set).
  const openPhotoMenu = () => {
    presentPhotoMenu({
      onPick: handlePickPhoto,
      onRemove: imageUri ? () => setImageUri(null) : undefined,
    });
  };

  // One receipt control: the photo is kept with the item, and where the app can
  // read it (a dev build), the price and purchase date are filled in too.
  const handleReceipt = async (source: PhotoSource) => {
    setError(null);
    try {
      const photo = await pickReceiptPhoto(source);
      if (!photo) return;
      if (!photo.dataUri) {
        setError("That receipt photo is too large to save. Try a closer, simpler shot.");
        return;
      }
      setReceiptUri(photo.dataUri);
      setReceiptNote(null);

      setReadingReceipt(true);
      const fields = await scanReceipt(photo.fileUri);
      if (!fields) {
        // Reading isn't available here (Expo Go or web): keep the photo only.
        setReceiptNote("Saved with this item");
        hapticSuccess();
        return;
      }
      const filled: string[] = [];
      if (fields.priceCents != null) {
        setPrice((fields.priceCents / 100).toFixed(2));
        clearError("price");
        filled.push("price");
      }
      if (fields.purchaseDate) {
        setPurchaseDate(fields.purchaseDate);
        clearError("purchaseDate");
        filled.push("date");
      }
      if (filled.length === 0) {
        hapticWarning();
        setReceiptNote("Saved, but couldn't read a price or date");
      } else {
        hapticSuccess();
        setReceiptNote(filled.length === 2 ? "Filled in price and date" : `Filled in the ${filled[0]}`);
      }
    } catch (err) {
      setError(
        err instanceof PhotoPermissionError
          ? err.message
          : "Could not open the receipt. Please try again.",
      );
    } finally {
      setReadingReceipt(false);
    }
  };

  // Add a receipt; once one is attached, also view or remove it.
  const openReceiptMenu = () => {
    // Receipts are Pro. A free account can still view or remove one it already has.
    if (!isPro && !receiptUri) {
      openPaywall("receipt");
      return;
    }
    presentPhotoMenu({
      title: "Receipt",
      onPick: isPro ? handleReceipt : () => openPaywall("receipt"),
      onView: receiptUri ? () => setViewingReceipt(true) : undefined,
      viewLabel: "View receipt",
      onRemove: receiptUri
        ? () => {
            setReceiptUri(null);
            setReceiptNote(null);
          }
        : undefined,
      removeLabel: "Remove receipt",
    });
  };

  // Pick a currency from the list.
  const openCurrencyMenu = () => {
    Alert.alert("Currency", undefined, [
      ...CURRENCIES.map((code, index) => ({
        text: code,
        onPress: () => setCurrencyIndex(index),
      })),
      { text: "Cancel", style: "cancel" as const },
    ]);
  };

  // Remember the latest field values (for stashing on close) and whether we saved.
  const latest = useRef<Draft>(initial);
  const saved = useRef(false);

  // Keep the ref in sync after each render (refs must not be written during render).
  useEffect(() => {
    latest.current = {
      name,
      brand,
      category,
      price,
      currencyIndex,
      quantity,
      store,
      purchaseDate,
      warrantyExpiresAt,
      expiryDate,
      serialNumber,
      barcode,
      remindDays,
      notes,
    };
  });

  // On close (unmount): keep the add draft if nothing was saved. Editing never
  // touches the add draft.
  useEffect(() => {
    if (editing) return;
    return () => {
      draft = saved.current ? emptyDraft() : latest.current;
    };
  }, [editing]);

  const currency = CURRENCIES[currencyIndex];
  // Which lapse date this item tracks, decided by its category.
  const dateKind = dateKindFor(category);
  const lapseDate = dateKind === "warranty" ? warrantyExpiresAt : expiryDate;
  const lapsed = isExpired(lapseDate);
  const span = dateKind === "warranty" ? coverSpan(purchaseDate, warrantyExpiresAt) : null;
  // Context under the coverage group: how long the cover runs, and when we'll nudge.
  const coverageFooter = lapsed
    ? "This date has already passed. You can still save it."
    : `${span ? `${span} of cover from the purchase date. ` : ""}We'll remind you ${remindDays} days before it ${dateKind === "warranty" ? "ends" : "expires"}.`;
  const canReadReceipts = isReceiptScanAvailable();
  // The current category's display name, shown on the pill above the title.
  const categoryLabel = CATEGORIES.find((entry) => entry.value === category)?.label ?? "";

  // Drop a field's error (and the summary banner) as soon as it's edited.
  const clearError = (key: string) => {
    setError(null);
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  // Collect every missing/invalid required field into one map.
  const validate = (): Record<string, string> => {
    const found: Record<string, string> = {};
    if (!name.trim()) found.name = "Required";
    if (!brand.trim()) found.brand = "Required";

    const priceValue = Number.parseFloat(price);
    if (!price.trim() || Number.isNaN(priceValue) || priceValue <= 0) {
      found.price = "Enter a valid price";
    }
    if (!store.trim()) found.store = "Required";
    if (!serialNumber.trim()) found.serialNumber = 'Required — type "N/A" if none';
    if (!barcode.trim()) found.barcode = 'Required — type "N/A" if none';

    if (!purchaseDate) found.purchaseDate = "Required";

    if (dateKind === "warranty") {
      if (!warrantyExpiresAt) found.warrantyExpiresAt = "Required";
      else if (purchaseDate && warrantyExpiresAt < purchaseDate)
        found.warrantyExpiresAt = "Can't be before the purchase date";
    } else {
      if (!expiryDate) found.expiryDate = "Required";
      else if (purchaseDate && expiryDate < purchaseDate)
        found.expiryDate = "Can't be before the purchase date";
    }
    return found;
  };

  const handleAddItem = async () => {
    // Ignore taps while a save is in flight or already done.
    if (submitting || success) return;
    // At the free limit, the button is an upgrade, not a save. The draft is
    // kept, so they come back to it after going Pro.
    if (blockedByLimit) {
      openPaywall("items");
      return;
    }

    const found = validate();
    setErrors(found);
    if (Object.keys(found).length > 0) {
      hapticWarning();
      setError("Please complete the required fields.");
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      const priceCents = Math.round((Number.parseFloat(price) || 0) * 100);
      const payload = {
        name: name.trim(),
        brand: brand.trim(),
        category,
        priceCents,
        currency,
        quantity,
        store: store.trim(),
        purchaseDate: purchaseDate ? purchaseDate.toISOString() : null,
        // Send only the date this category tracks; clear the other.
        warrantyExpiresAt:
          dateKind === "warranty" && warrantyExpiresAt
            ? warrantyExpiresAt.toISOString()
            : null,
        expiryDate:
          dateKind === "expiry" && expiryDate ? expiryDate.toISOString() : null,
        serialNumber: serialNumber.trim(),
        barcode: barcode.trim(),
        remindDaysBefore: remindDays,
        // Notes are optional now — send null when left blank.
        notes: notes.trim() || null,
        // The captured/picked photo (data URI), or null when there's none.
        imageUrl: imageUri,
        receiptUrl: receiptUri,
      };

      if (editing && existing) {
        // Keep the item's identity (id/userId/timestamps), override edited fields.
        await updateItem({ ...existing, ...payload } as Item);
      } else {
        await addItem(payload as Item);
      }

      // Confirm, then close so the change shows on the list behind.
      saved.current = true; // so the draft is cleared, not restored, on close
      hapticSuccess();
      setSuccess(true);
      setTimeout(() => router.back(), 900);
    } catch (err) {
      hapticError();
      setError(
        err instanceof Error
          ? err.message
          : "Couldn't add the item. Please try again.",
      );
      setSubmitting(false);
      // The server enforces the limit too (another device may have added items).
      if (err instanceof ItemLimitError) openPaywall("items");
    }
  };

  return (
    <>
      <Screen
        variant="modal"
        avoidKeyboard
        footer={
          <View style={styles.footer}>
            {error ? <FeedbackBanner tone="error" icon="alert-circle" message={error} /> : null}
            {success ? (
              <FeedbackBanner
                tone="success"
                icon="checkmark-circle"
                message={editing ? "Changes saved" : "Item added"}
              />
            ) : null}
            {blockedByLimit && !success ? (
              <ThemedText type="caption" themeColor="textSecondary" style={styles.limitNote}>
                {`You've used all ${itemLimit} free items. Your draft is kept.`}
              </ThemedText>
            ) : null}
            <GlassButton
              label={
                success
                  ? editing
                    ? "Saved"
                    : "Added"
                  : editing
                    ? "Save changes"
                    : blockedByLimit
                      ? "Go Pro to add more"
                      : "Add item"
              }
              icon={success ? "checkmark" : blockedByLimit ? "sparkles" : undefined}
              loading={submitting}
              disabled={success}
              onPress={handleAddItem}
            />
          </View>
        }
      >
        <ScreenHeader title={editing ? "Edit item" : "Add item"} backIcon="close" />

        {/* The hero: the item's photo, or its category glyph until there is one. */}
        <Animated.View entering={enter(0)}>
          <HeroStage category={category} imageUri={imageUri} onPress={openPhotoMenu} />
        </Animated.View>

        {/* Name and brand, typed as the page's own headline. */}
        <Animated.View entering={enter(1)} style={styles.titleBlock}>
          <CategoryPill category={category} label={categoryLabel} />
          <TitleInput
            variant="title"
            label="Item name"
            required
            placeholder="Item name"
            accessibilityLabel="Item name"
            value={name}
            onChangeText={(text) => {
              setName(text);
              clearError("name");
            }}
            error={errors.name ? "Add a name" : undefined}
            returnKeyType="next"
          />
          <TitleInput
            variant="subtitle"
            label="Brand"
            required
            placeholder="Brand"
            accessibilityLabel="Brand"
            value={brand}
            onChangeText={(text) => {
              setBrand(text);
              clearError("brand");
            }}
            error={errors.brand ? "Add a brand" : undefined}
          />
        </Animated.View>

        {/* Fill the form from the paperwork. */}
        <Animated.View entering={enter(2)} style={styles.tiles}>
          <ActionTile
            accessibilityLabel={receiptUri ? "Receipt. View, replace or remove it" : "Add receipt"}
            icon="receipt-outline"
            tint="amberTint"
            fg="amber"
            title={receiptUri ? "Receipt" : "Add receipt"}
            subtitle={
              readingReceipt
                ? "Reading it…"
                : (receiptNote ??
                  (receiptUri
                    ? "Attached"
                    : canReadReceipts
                      ? "Fills in price and date"
                      : "Keep it with the item"))
            }
            thumbnailUri={receiptUri}
            busy={readingReceipt}
            locked={!isPro && !receiptUri}
            onPress={openReceiptMenu}
          />
          <ActionTile
            accessibilityLabel="Scan barcode"
            icon="barcode-outline"
            tint="primaryTint"
            fg="primary"
            title={barcode && barcode !== "N/A" ? barcode : "Scan barcode"}
            subtitle={barcode && barcode !== "N/A" ? "Tap to scan again" : "Fills in the barcode"}
            locked={!isPro}
            onPress={openScanner}
          />
        </Animated.View>

        {/* Category: drives the hero glyph and which date is tracked. */}
        <Animated.View entering={enter(3)} style={styles.group}>
          <ThemedText type="label" themeColor="textTertiary" style={styles.groupTitle}>
            Category
          </ThemedText>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.bleed}
            contentContainerStyle={styles.categoryRow}
          >
            {CATEGORIES.map((entry) => (
              <CategoryTile
                key={entry.value}
                category={entry.value}
                label={entry.label}
                selected={category === entry.value}
                onPress={() => {
                  hapticSelection();
                  setCategory(entry.value);
                  // Switching category can swap which date applies — clear both errors.
                  clearError("warrantyExpiresAt");
                  clearError("expiryDate");
                }}
              />
            ))}
          </ScrollView>
        </Animated.View>

        <FormGroup title="Purchase" step={4}>
          <FormRow icon="pricetag" tone="green" label="Price" required error={errors.price}>
            <RowInput
              placeholder="0.00"
              keyboardType="decimal-pad"
              accessibilityLabel="Price"
              value={price}
              onChangeText={(text) => {
                setPrice(text);
                clearError("price");
              }}
            />
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel={`Currency: ${currency}. Change`}
              hitSlop={6}
              scaleTo={0.92}
              onPress={openCurrencyMenu}
              style={[styles.currencyPill, { backgroundColor: theme.backgroundElement }]}
            >
              <ThemedText type="smallBold" themeColor="textSecondary">
                {currency}
              </ThemedText>
              <Icon name="chevron-expand" size={12} color={theme.textTertiary} />
            </PressableScale>
          </FormRow>
          <FormRow icon="layers" tone="neutral" label="Quantity">
            <Stepper value={quantity} onChange={setQuantity} />
          </FormRow>
          <FormRow icon="calendar" tone="green" label="Purchased" required error={errors.purchaseDate}>
            <DateValue
              label="purchase date"
              value={purchaseDate}
              onChange={(date) => {
                setPurchaseDate(date);
                clearError("purchaseDate");
              }}
              maximumDate={endOfToday()}
              suggest={() => new Date()}
            />
          </FormRow>
          <FormRow icon="storefront" tone="amber" label="Store" required error={errors.store}>
            <RowInput
              placeholder="e.g. Best Buy"
              accessibilityLabel="Store"
              value={store}
              onChangeText={(text) => {
                setStore(text);
                clearError("store");
              }}
            />
          </FormRow>
        </FormGroup>

        <FormGroup
          title={dateKind === "warranty" ? "Warranty" : "Expiry"}
          step={5}
          footer={coverageFooter}
          footerColor={lapsed ? "amber" : "textSecondary"}
        >
          {dateKind === "warranty" ? (
            <FormRow
              icon="shield-checkmark"
              tone="green"
              label="Ends"
              required
              error={errors.warrantyExpiresAt}
            >
              <DateValue
                label="warranty end date"
                value={warrantyExpiresAt}
                onChange={(date) => {
                  setWarrantyExpiresAt(date);
                  clearError("warrantyExpiresAt");
                }}
                minimumDate={purchaseDate ?? undefined}
                suggest={() => aYearAfter(purchaseDate)}
              />
            </FormRow>
          ) : (
            <FormRow icon="time" tone="coral" label="Expires" required error={errors.expiryDate}>
              <DateValue
                label="expiry date"
                value={expiryDate}
                onChange={(date) => {
                  setExpiryDate(date);
                  clearError("expiryDate");
                }}
                minimumDate={purchaseDate ?? undefined}
                suggest={() => new Date()}
              />
            </FormRow>
          )}
          <View style={styles.block}>
            <View style={styles.blockHead}>
              <RowBadge icon="notifications" tone="amber" />
              <ThemedText type="default">Remind me</ThemedText>
            </View>
            <SegmentedControl
              accessibilityLabel="How many days before to remind you"
              options={REMIND_OPTIONS.map((days) => ({
                label: `${days} days`,
                value: days,
                locked: !isPro && days !== FREE_REMIND_DAYS,
              }))}
              value={remindDays}
              onChange={(days) => {
                if (!isPro && days !== FREE_REMIND_DAYS) {
                  openPaywall("reminders");
                  return;
                }
                setRemindDays(days);
              }}
            />
          </View>
        </FormGroup>

        <FormGroup title="Identifiers" step={6} footer='Type "N/A" for anything the item doesn&apos;t have.'>
          <FormRow icon="finger-print" tone="neutral" label="Serial" required error={errors.serialNumber}>
            <RowInput
              placeholder="N/A if none"
              autoCapitalize="characters"
              accessibilityLabel="Serial number"
              value={serialNumber}
              onChangeText={(text) => {
                setSerialNumber(text);
                clearError("serialNumber");
              }}
            />
          </FormRow>
          <FormRow icon="barcode" tone="neutral" label="Barcode" required error={errors.barcode}>
            <RowInput
              placeholder="Scan or type"
              autoCapitalize="characters"
              accessibilityLabel="Barcode"
              value={barcode}
              onChangeText={(text) => {
                setBarcode(text);
                clearError("barcode");
              }}
            />
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel="Scan barcode"
              hitSlop={8}
              scaleTo={0.85}
              onPress={openScanner}
            >
              <Icon name="scan" size={IconSize.md} color={theme.primary} />
            </PressableScale>
          </FormRow>
        </FormGroup>

        <FormGroup title="Notes" step={7}>
          <TextInput
            placeholder="Condition, where it lives, who it's for…"
            placeholderTextColor={theme.textTertiary}
            accessibilityLabel="Notes"
            value={notes}
            onChangeText={setNotes}
            multiline
            style={[styles.notes, { color: theme.text }]}
          />
        </FormGroup>
      </Screen>

      <ReceiptViewer
        uri={viewingReceipt ? receiptUri : null}
        onClose={() => setViewingReceipt(false)}
      />
    </>
  );
}

/* ---------- Local building blocks (UI only) ---------- */

/**
 * The page's hero. With a photo, the photo. Without one, a product-shot stage:
 * the category's line glyph under a soft spotlight, standing on a faint floor
 * shadow. One round glass camera button in the corner says "tap to change".
 */
function HeroStage({
  category,
  imageUri,
  onPress,
}: {
  category: Category;
  imageUri: string | null;
  onPress: () => void;
}) {
  const theme = useTheme();
  const tone = categoryTone(theme, category);
  // Unique ids so the SVG gradients never collide with another instance.
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={imageUri ? "Change photo" : "Add a photo"}
      scaleTo={0.98}
      onPress={onPress}
      style={[styles.stage, { backgroundColor: tone.bg }]}
    >
      {imageUri ? (
        <Image source={{ uri: imageUri }} style={StyleSheet.absoluteFill} contentFit="cover" />
      ) : (
        <>
          <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
            <Defs>
              <RadialGradient id={`spot-${uid}`} cx="50%" cy="38%" rx="55%" ry="70%">
                <Stop offset="0" stopColor={theme.card} stopOpacity={0.7} />
                <Stop offset="1" stopColor={theme.card} stopOpacity={0} />
              </RadialGradient>
              <RadialGradient id={`floor-${uid}`} cx="50%" cy="50%" r="50%">
                <Stop offset="0" stopColor={tone.fg} stopOpacity={0.22} />
                <Stop offset="1" stopColor={tone.fg} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Rect x="0" y="0" width="100%" height="100%" fill={`url(#spot-${uid})`} />
            <Ellipse cx="50%" cy="76%" rx="22%" ry="6%" fill={`url(#floor-${uid})`} />
          </Svg>
          {/* Keyed by category, so a new category springs its glyph in. */}
          <Animated.View key={category} entering={ZoomIn.springify().damping(18)}>
            <Icon name={glyphForCategory(category)} size={STAGE_GLYPH} color={tone.fg} />
          </Animated.View>
        </>
      )}
      <GlassCard padding="none" radius="pill" style={[styles.stageButton, { backgroundColor: theme.card }]}>
        <Icon name="camera" size={IconSize.md} color={theme.text} />
      </GlassCard>
    </PressableScale>
  );
}

/** A small pill above the title showing the item's current category, in its own colour. */
function CategoryPill({ category, label }: { category: Category; label: string }) {
  const theme = useTheme();
  const tone = categoryTone(theme, category);
  return (
    <View style={[styles.categoryPill, { backgroundColor: tone.bg }]}>
      <Icon name={glyphForCategory(category)} size={14} color={tone.fg} />
      <ThemedText type="smallBold" style={{ color: tone.fg }}>
        {label}
      </ThemedText>
    </View>
  );
}

/** A borderless text field set in display type, for the name and brand. */
function TitleInput({
  variant,
  label,
  required,
  error,
  ...rest
}: TextInputProps & {
  variant: "title" | "subtitle";
  label: string;
  required?: boolean;
  error?: string;
}) {
  const theme = useTheme();
  // The placeholder vanishes the moment you type, so once the field has text we
  // float its name above it — the field stays self-labelling while filled.
  const filled = typeof rest.value === "string" && rest.value.length > 0;
  return (
    <View>
      {filled ? (
        <ThemedText type="caption" themeColor="textTertiary" style={styles.floatingLabel}>
          {required ? `${label} *` : label}
        </ThemedText>
      ) : null}
      <TextInput
        placeholderTextColor={theme.textTertiary}
        {...rest}
        style={[
          variant === "title" ? styles.titleInput : styles.subtitleInput,
          { color: variant === "title" ? theme.text : theme.textSecondary },
        ]}
      />
      {error ? (
        <ThemedText type="caption" themeColor="coral">
          {error}
        </ThemedText>
      ) : null}
    </View>
  );
}

/** A half-width card that fills part of the form from something you scan. */
function ActionTile({
  icon,
  tint,
  fg,
  title,
  subtitle,
  thumbnailUri,
  busy,
  locked,
  onPress,
  accessibilityLabel,
}: {
  icon: IconName;
  tint: ThemeColor;
  fg: ThemeColor;
  title: string;
  subtitle: string;
  thumbnailUri?: string | null;
  busy?: boolean;
  /** Needs Pro: shows the PRO tag, and the tap opens the Pro screen. */
  locked?: boolean;
  onPress: () => void;
  accessibilityLabel: string;
}) {
  const theme = useTheme();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={locked ? `${accessibilityLabel}. Needs storr Pro` : accessibilityLabel}
      accessibilityState={{ busy }}
      disabled={busy}
      onPress={onPress}
      style={[styles.tile, { backgroundColor: theme.card, borderColor: theme.border }]}
    >
      {locked ? (
        <View style={styles.tileBadgePro}>
          <ProBadge />
        </View>
      ) : null}
      <View style={[styles.tileBadge, { backgroundColor: theme[tint] }]}>
        {thumbnailUri ? (
          <Image source={{ uri: thumbnailUri }} style={styles.tileThumb} contentFit="cover" />
        ) : busy ? (
          <ActivityIndicator color={theme[fg]} />
        ) : (
          <Icon name={icon} size={IconSize.lg} color={theme[fg]} />
        )}
        {/* While the receipt is being read, keep the photo in view and dim it
            under a spinner, rather than swapping it out for a bare loader. */}
        {busy && thumbnailUri ? (
          <View style={[styles.tileBusy, { backgroundColor: theme.overlay }]}>
            <ActivityIndicator color={theme[fg]} />
          </View>
        ) : null}
      </View>
      <ThemedText type="bodyMedium" numberOfLines={1}>
        {title}
      </ThemedText>
      <ThemedText type="caption" themeColor="textSecondary" numberOfLines={2}>
        {subtitle}
      </ThemedText>
    </PressableScale>
  );
}

/** One category in the horizontal picker, drawn in that category's own colours. */
function CategoryTile({
  category,
  label,
  selected,
  onPress,
}: {
  category: Category;
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  const tone = categoryTone(theme, category);
  return (
    <PressableScale
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      scaleTo={0.94}
      onPress={onPress}
      style={[
        styles.categoryTile,
        selected
          ? { backgroundColor: tone.bg, borderColor: tone.fg }
          : { backgroundColor: theme.card, borderColor: theme.border },
      ]}
    >
      <Icon
        name={glyphForCategory(category)}
        size={IconSize.lg}
        color={selected ? tone.fg : theme.textSecondary}
      />
      <ThemedText type="caption" themeColor={selected ? "text" : "textSecondary"} numberOfLines={1}>
        {label}
      </ThemedText>
    </PressableScale>
  );
}

/** An inset grouped list: a caption title, rows on one card, an optional footer. */
function FormGroup({
  title,
  step,
  footer,
  footerColor = "textSecondary",
  children,
}: {
  title: string;
  step: number;
  footer?: string;
  footerColor?: ThemeColor;
  children: ReactNode;
}) {
  const theme = useTheme();
  const rows = Children.toArray(children);
  return (
    <Animated.View entering={enter(step)} style={styles.group}>
      <ThemedText type="label" themeColor="textTertiary" style={styles.groupTitle}>
        {title}
      </ThemedText>
      <View style={[styles.groupCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
        {rows.map((row, index) => (
          <Fragment key={index}>
            {index > 0 ? (
              <View style={[styles.separator, { backgroundColor: theme.border }]} />
            ) : null}
            {row}
          </Fragment>
        ))}
      </View>
      {footer ? (
        <ThemedText type="caption" themeColor={footerColor} style={styles.groupFooter}>
          {footer}
        </ThemedText>
      ) : null}
    </Animated.View>
  );
}

type RowTone = "green" | "amber" | "coral" | "neutral";

const ROW_TONES: Record<RowTone, { bg: ThemeColor; fg: ThemeColor }> = {
  green: { bg: "primaryTint", fg: "primary" },
  amber: { bg: "amberTint", fg: "amber" },
  coral: { bg: "coralTint", fg: "coral" },
  neutral: { bg: "backgroundElement", fg: "textSecondary" },
};

/** The small coloured icon square at the start of a row. */
function RowBadge({ icon, tone }: { icon: IconName; tone: RowTone }) {
  const theme = useTheme();
  const colors = ROW_TONES[tone];
  return (
    <View style={[styles.rowBadge, { backgroundColor: theme[colors.bg] }]}>
      <Icon name={icon} size={16} color={theme[colors.fg]} />
    </View>
  );
}

/** One row: badge and label on the left, the value or control on the right. */
function FormRow({
  icon,
  tone,
  label,
  required,
  error,
  children,
}: {
  icon: IconName;
  tone: RowTone;
  label: string;
  required?: boolean;
  error?: string;
  children: ReactNode;
}) {
  return (
    <View style={styles.row}>
      <RowBadge icon={icon} tone={tone} />
      <View style={styles.rowLabel}>
        <ThemedText type="default" themeColor={error ? "coral" : "text"} numberOfLines={1}>
          {label}
          {/* A quiet marker that sets the expectation before a failed save; it
              steps aside once the row is actually in error. */}
          {required && !error ? (
            <ThemedText type="default" themeColor="textTertiary">
              {" *"}
            </ThemedText>
          ) : null}
        </ThemedText>
        {error ? (
          <ThemedText type="caption" themeColor="coral">
            {error}
          </ThemedText>
        ) : null}
      </View>
      <View style={styles.rowValue}>{children}</View>
    </View>
  );
}

/** A right-aligned, borderless input for a row's value. */
function RowInput(props: TextInputProps) {
  const theme = useTheme();
  return (
    <TextInput
      placeholderTextColor={theme.textTertiary}
      {...props}
      style={[styles.rowInput, { color: theme.text }]}
    />
  );
}

/** A compact − value + stepper. */
function Stepper({ value, onChange }: { value: number; onChange: (next: number) => void }) {
  const theme = useTheme();
  return (
    <View style={[styles.stepper, { backgroundColor: theme.backgroundElement }]}>
      <StepButton
        icon="remove"
        label="Decrease quantity"
        disabled={value <= 1}
        onPress={() => {
          hapticSelection();
          onChange(Math.max(1, value - 1));
        }}
      />
      <ThemedText type="bodyMedium" style={styles.stepValue}>
        {value}
      </ThemedText>
      <StepButton
        icon="add"
        label="Increase quantity"
        onPress={() => {
          hapticSelection();
          onChange(value + 1);
        }}
      />
    </View>
  );
}

function StepButton({
  icon,
  label,
  onPress,
  disabled,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const theme = useTheme();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      scaleTo={0.85}
      onPress={onPress}
      style={[styles.stepButton, disabled && styles.dimmed]}
    >
      <Icon name={icon} size={IconSize.md} color={theme.text} />
    </PressableScale>
  );
}

function formatDate(date: Date): string {
  return date.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/**
 * A row's date value. Empty: an "Add date" pill that fills in a sensible
 * suggestion. Set: the native compact picker on iOS (a dialog elsewhere), and a
 * clear button.
 */
function DateValue({
  label,
  value,
  onChange,
  minimumDate,
  maximumDate,
  suggest,
}: {
  label: string;
  value: Date | null;
  onChange: (next: Date | null) => void;
  minimumDate?: Date;
  maximumDate?: Date;
  /** The date to start from when the row is empty. */
  suggest: () => Date;
}) {
  const theme = useTheme();
  const scheme = useColorScheme();
  const [show, setShow] = useState(false);

  if (!value) {
    return (
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={`Add ${label}`}
        scaleTo={0.94}
        onPress={() => {
          hapticSelection();
          onChange(suggest());
        }}
        style={[styles.addDate, { backgroundColor: theme.primaryTint }]}
      >
        <ThemedText type="smallBold" themeColor="primary">
          Add date
        </ThemedText>
      </PressableScale>
    );
  }

  return (
    <>
      {Platform.OS === "ios" ? (
        <DateTimePicker
          value={value}
          mode="date"
          display="compact"
          minimumDate={minimumDate}
          maximumDate={maximumDate}
          accentColor={theme.primary}
          themeVariant={scheme === "dark" ? "dark" : "light"}
          onValueChange={(_event, selected) => onChange(selected)}
        />
      ) : (
        <Pressable accessibilityRole="button" accessibilityLabel={`Change ${label}`} onPress={() => setShow(true)}>
          <ThemedText type="bodyMedium" themeColor="primary">
            {formatDate(value)}
          </ThemedText>
        </Pressable>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Clear ${label}`}
        hitSlop={8}
        onPress={() => onChange(null)}
      >
        <Icon name="close-circle" size={IconSize.md} color={theme.textTertiary} />
      </Pressable>
      {show && Platform.OS !== "ios" ? (
        <DateTimePicker
          value={value}
          mode="date"
          minimumDate={minimumDate}
          maximumDate={maximumDate}
          onValueChange={(_event, selected) => {
            setShow(false);
            onChange(selected);
          }}
          onDismiss={() => setShow(false)}
        />
      ) : null}
    </>
  );
}

function FeedbackBanner({
  tone,
  icon,
  message,
}: {
  tone: "error" | "success";
  icon: IconName;
  message: string;
}) {
  const theme = useTheme();
  const bg = tone === "error" ? theme.coralTint : theme.primaryTint;
  const fg = tone === "error" ? theme.coral : theme.primary;
  return (
    <View accessibilityLiveRegion="polite" style={[styles.banner, { backgroundColor: bg }]}>
      <Icon name={icon} size={IconSize.md} color={fg} />
      <ThemedText type="smallBold" style={[styles.flex, { color: fg }]}>
        {message}
      </ThemedText>
    </View>
  );
}

const ROW_BADGE = 28;
// The hero's category glyph: big enough to read as the subject of the stage.
const STAGE_GLYPH = 88;

const styles = StyleSheet.create({
  stage: {
    height: 224,
    marginTop: Spacing.lg,
    borderRadius: Radius.xl,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  stageButton: {
    position: "absolute",
    right: Spacing.md,
    bottom: Spacing.md,
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  limitNote: {
    textAlign: "center",
  },
  titleBlock: {
    marginTop: Spacing.xl,
    gap: Spacing.xs,
  },
  floatingLabel: {
    marginBottom: Spacing.xxs,
  },
  categoryPill: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xxs,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xxs,
    borderRadius: Radius.pill,
    marginBottom: Spacing.xs,
  },
  // Display type: tight tracking at size, like a page title.
  titleInput: {
    fontFamily: Fonts.display,
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: -0.6,
    padding: 0,
  },
  subtitleInput: {
    fontFamily: Fonts.bodyMedium,
    fontSize: 17,
    lineHeight: 22,
    padding: 0,
  },
  tiles: {
    flexDirection: "row",
    gap: Spacing.md,
    marginTop: Spacing.xl,
  },
  tile: {
    flex: 1,
    borderRadius: Radius.lg,
    padding: Spacing.lg,
    gap: Spacing.xxs,
    ...Elevation.soft,
  },
  tileBadge: {
    width: 44,
    height: 44,
    borderRadius: Radius.md,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: Spacing.sm,
  },
  tileThumb: {
    width: "100%",
    height: "100%",
  },
  tileBadgePro: {
    position: "absolute",
    top: Spacing.md,
    right: Spacing.md,
  },
  tileBusy: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  group: {
    marginTop: Spacing.xxl,
    gap: Spacing.sm,
  },
  groupTitle: {
    paddingHorizontal: Spacing.xs,
  },
  groupCard: {
    borderRadius: Radius.xl,
    overflow: "hidden",
    ...Elevation.soft,
  },
  groupFooter: {
    paddingHorizontal: Spacing.xs,
  },
  // The picker runs edge to edge, past the page padding.
  bleed: {
    marginHorizontal: -Layout.screenPadding,
  },
  categoryRow: {
    gap: Spacing.sm,
    paddingHorizontal: Layout.screenPadding,
  },
  categoryTile: {
    minWidth: 84,
    alignItems: "center",
    gap: Spacing.xs,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.md,
    borderWidth: 1.5,
    borderRadius: Radius.lg,
  },
  // Inset so the hairline starts where the labels do, like iOS lists.
  separator: {
    height: StyleSheet.hairlineWidth,
    marginLeft: Spacing.lg + ROW_BADGE + Spacing.md,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    minHeight: 52,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.xs,
  },
  rowBadge: {
    width: ROW_BADGE,
    height: ROW_BADGE,
    borderRadius: Radius.sm - 2,
    alignItems: "center",
    justifyContent: "center",
  },
  rowLabel: {
    flexShrink: 1,
  },
  rowValue: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: Spacing.sm,
  },
  rowInput: {
    flex: 1,
    minHeight: 40,
    textAlign: "right",
    fontFamily: Fonts.body,
    fontSize: 15,
    padding: 0,
  },
  currencyPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xxs,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.pill,
  },
  stepper: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: Radius.sm,
    padding: Spacing.xxs,
  },
  stepButton: {
    width: 34,
    height: 30,
    alignItems: "center",
    justifyContent: "center",
  },
  stepValue: {
    minWidth: 28,
    textAlign: "center",
  },
  dimmed: {
    opacity: 0.35,
  },
  addDate: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs + 2,
    borderRadius: Radius.pill,
  },
  block: {
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  blockHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
  },
  notes: {
    minHeight: 96,
    padding: Spacing.lg,
    fontFamily: Fonts.body,
    fontSize: 15,
    lineHeight: 21,
    textAlignVertical: "top",
  },
  flex: {
    flex: 1,
  },
  footer: {
    gap: Spacing.md,
  },
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.md,
  },
});
