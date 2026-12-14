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
  const permission =
    source === 'camera'
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    throw new PhotoPermissionError(source);
  }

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

/**
 * Take or pick a photo and return its local file URI (not a data URI). Needed by
 * on-device OCR, which reads a file path rather than base64. Returns null if the
 * user cancels; throws PhotoPermissionError if access is denied.
 */
export async function pickPhotoFileUri(source: PhotoSource): Promise<string | null> {
  const permission =
    source === 'camera'
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    throw new PhotoPermissionError(source);
  }

  const settings: ImagePicker.ImagePickerOptions = {
    mediaTypes: ['images'],
    allowsEditing: false,
    quality: 0.6,
  };
  const result =
    source === 'camera'
      ? await ImagePicker.launchCameraAsync(settings)
      : await ImagePicker.launchImageLibraryAsync(settings);

  if (result.canceled || result.assets.length === 0) return null;
  return result.assets[0].uri;
}

/**
 * Show the native "Take photo / Choose from library / Remove" menu. The caller
 * handles each choice — this only presents the options.
 */
export function presentPhotoMenu(opts: {
  onPick: (source: PhotoSource) => void;
  onRemove?: () => void;
}): void {
  const buttons: AlertButton[] = [
    { text: 'Take photo', onPress: () => opts.onPick('camera') },
    { text: 'Choose from library', onPress: () => opts.onPick('library') },
  ];
  if (opts.onRemove) {
    buttons.push({ text: 'Remove photo', style: 'destructive', onPress: opts.onRemove });
  }
  buttons.push({ text: 'Cancel', style: 'cancel' });
  Alert.alert('Photo', undefined, buttons);
}
