import { Alert, type AlertButton } from 'react-native';
import * as ImagePicker from 'expo-image-picker';

export type PhotoSource = 'camera' | 'library';

/** Thrown when the user hasn't granted the camera / photo-library permission. */
export class PhotoPermissionError extends Error {
  constructor(source: PhotoSource) {
    super(
      source === 'camera'
        ? 'Camera access is off. Enable it in Settings to take a photo.'
        : 'Photo access is off. Enable it in Settings to choose a photo.',
    );
    this.name = 'PhotoPermissionError';
  }
}

/**
 * The longest data URI the API accepts for a photo (see `imageSource` in the
 * backend's validators/shared.ts). A bigger photo would fail the whole save.
 */
const MAX_UPLOAD_LENGTH = 3_000_000;

/** Ask for camera or photo-library access. Throws PhotoPermissionError if refused. */
async function ensurePermission(source: PhotoSource): Promise<void> {
  const permission =
    source === 'camera'
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    throw new PhotoPermissionError(source);
  }
}

/**
 * Take a photo with the camera, or pick one from the library, and return it as a
 * base64 data URI (e.g. "data:image/jpeg;base64,…") ready to store on the backend.
 * Returns null if the user cancels. Throws PhotoPermissionError if access is denied.
 *
 * Kept at a low quality on purpose: the image travels inside a JSON request body,
 * so a smaller photo means a smaller, faster upload.
 */
export async function pickPhotoDataUri(
  source: PhotoSource,
  options?: { aspect?: [number, number]; allowsEditing?: boolean },
): Promise<string | null> {
  // 1. Ask for the matching permission (camera vs. media library).
  await ensurePermission(source);

  // 2. Open the camera or the library. base64 so we can store it without a file
  //    server. allowsEditing lets the user crop (square for avatars); turn it off to
  //    keep the photo's natural shape — iOS always crops to a square when editing is on,
  //    regardless of `aspect`, so a portrait photo needs editing off.
  const allowsEditing = options?.allowsEditing ?? true;
  const settings: ImagePicker.ImagePickerOptions = {
    mediaTypes: ['images'],
    allowsEditing,
    quality: 0.4,
    base64: true,
    ...(allowsEditing && options?.aspect ? { aspect: options.aspect } : {}),
  };
  const result =
    source === 'camera'
      ? await ImagePicker.launchCameraAsync(settings)
      : await ImagePicker.launchImageLibraryAsync(settings);

  if (result.canceled || result.assets.length === 0) return null;

  // 3. Build the data URI from the asset's base64 payload.
  const asset = result.assets[0];
  if (!asset.base64) return asset.uri; // fallback (shouldn't happen with base64: true)
  const mime = asset.mimeType ?? 'image/jpeg';
  return `data:${mime};base64,${asset.base64}`;
}

/** A receipt photo: the local file (for on-device text reading) and the copy to save. */
export type ReceiptPhoto = {
  fileUri: string;
  /** The photo as a data URI to save with the item, or null if it's too large to upload. */
  dataUri: string | null;
};

/**
 * Take or pick a receipt photo, uncropped. Returns both the local file, which
 * on-device OCR reads, and a data URI to save with the item. Returns null if the
 * user cancels; throws PhotoPermissionError if access is denied.
 */
export async function pickReceiptPhoto(source: PhotoSource): Promise<ReceiptPhoto | null> {
  await ensurePermission(source);

  // Same quality as item photos: small enough to upload, sharp enough to read.
  const settings: ImagePicker.ImagePickerOptions = {
    mediaTypes: ['images'],
    allowsEditing: false,
    quality: 0.4,
    base64: true,
  };
  const result =
    source === 'camera'
      ? await ImagePicker.launchCameraAsync(settings)
      : await ImagePicker.launchImageLibraryAsync(settings);

  if (result.canceled || result.assets.length === 0) return null;

  const asset = result.assets[0];
  const dataUri = asset.base64
    ? `data:${asset.mimeType ?? 'image/jpeg'};base64,${asset.base64}`
    : null;
  return {
    fileUri: asset.uri,
    dataUri: dataUri != null && dataUri.length <= MAX_UPLOAD_LENGTH ? dataUri : null,
  };
}

/**
 * Show the native "Take photo / Choose from library / Remove" menu. The caller
 * handles each choice — this only presents the options.
 */
export function presentPhotoMenu(opts: {
  onPick: (source: PhotoSource) => void;
  onRemove?: () => void;
  /** Menu title. Defaults to "Photo". */
  title?: string;
  /** Label of the remove option. Defaults to "Remove photo". */
  removeLabel?: string;
  /** Offer a "view" option first, e.g. to open an attached receipt full screen. */
  onView?: () => void;
  viewLabel?: string;
}): void {
  const buttons: AlertButton[] = [];
  if (opts.onView) {
    buttons.push({ text: opts.viewLabel ?? 'View photo', onPress: opts.onView });
  }
  buttons.push(
    { text: 'Take photo', onPress: () => opts.onPick('camera') },
    { text: 'Choose from library', onPress: () => opts.onPick('library') },
  );
  if (opts.onRemove) {
    buttons.push({ text: opts.removeLabel ?? 'Remove photo', style: 'destructive', onPress: opts.onRemove });
  }
  buttons.push({ text: 'Cancel', style: 'cancel' });
  Alert.alert(opts.title ?? 'Photo', undefined, buttons);
}
