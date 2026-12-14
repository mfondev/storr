import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { AppButton } from '@/components/ui/appButton';
import { Avatar } from '@/components/ui/avatar';
import { Icon } from '@/components/ui/icon';
import { InputField } from '@/components/ui/inputField';
import { Screen } from '@/components/ui/screen';
import { ScreenHeader } from '@/components/ui/screenHeader';
import { IconSize, Radius, Spacing } from '@/constants/theme';
import { displayNameOf, useAuth } from '@/hooks/use-auth';
import { useTheme } from '@/hooks/use-theme';
import { updateProfile } from '@/utils/auth';
import { PhotoPermissionError, pickPhotoDataUri, presentPhotoMenu, type PhotoSource } from '@/utils/photo';

export default function EditProfile() {
  const theme = useTheme();
  const { user, updateUser } = useAuth();
  const [firstName, setFirstName] = useState(user?.firstName ?? '');
  const [lastName, setLastName] = useState(user?.lastName ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(user?.avatarUrl ?? null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const previewName = displayNameOf({
    id: user?.id ?? '',
    email: email.trim(),
    firstName: firstName.trim(),
    lastName: lastName.trim(),
  });

  // Take or pick a photo and keep it as a data URI until the user saves.
  const handlePickPhoto = async (source: PhotoSource) => {
    setErrorMessage(null);
    try {
      const dataUri = await pickPhotoDataUri(source, { aspect: [1, 1] });
      if (dataUri) setAvatarUrl(dataUri);
    } catch (error) {
      if (error instanceof PhotoPermissionError) setErrorMessage(error.message);
      else setErrorMessage('Could not open the photo. Please try again.');
    }
  };

  const openPhotoMenu = () => {
    if (isSubmitting || success) return;
    presentPhotoMenu({
      onPick: handlePickPhoto,
      onRemove: avatarUrl ? () => setAvatarUrl(null) : undefined,
    });
  };

  const handleSave = async () => {
    setErrorMessage(null);

    if (!firstName.trim() || !lastName.trim() || !email.trim()) {
      setErrorMessage('Please complete the fields.');
      return;
    }

    setIsSubmitting(true);
    try {
      const updated = await updateProfile({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.trim(),
        avatarUrl, // string to set, null to remove
      });
      await updateUser(updated);
      setSuccess(true);
      setTimeout(() => router.back(), 700);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Something went wrong.');
      setIsSubmitting(false);
    }
  };

  return (
    <Screen variant="stack" avoidKeyboard>
      <ScreenHeader title="Profile details" />

      <View style={styles.identity}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Change profile photo"
          onPress={openPhotoMenu}
          style={({ pressed }) => pressed && styles.avatarPressed}>
          <Avatar name={previewName || '?'} size={88} uri={avatarUrl} />
          <View style={[styles.editBadge, { backgroundColor: theme.primary, borderColor: theme.background }]}>
            <Icon name="camera" size={IconSize.sm} color={theme.onPrimary} />
          </View>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={openPhotoMenu} hitSlop={8}>
          <ThemedText type="linkPrimary">
            {avatarUrl ? 'Change photo' : 'Add photo'}
          </ThemedText>
        </Pressable>
      </View>

      <View style={styles.form}>
        <InputField
          label="First name"
          placeholder="First name"
          autoComplete="given-name"
          value={firstName}
          onChangeText={setFirstName}
          editable={!isSubmitting && !success}
        />
        <InputField
          label="Last name"
          placeholder="Last name"
          autoComplete="family-name"
          value={lastName}
          onChangeText={setLastName}
          editable={!isSubmitting && !success}
        />
        <InputField
          label="Email"
          icon="mail-outline"
          placeholder="you@example.com"
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          textContentType="emailAddress"
          value={email}
          onChangeText={setEmail}
          editable={!isSubmitting && !success}
          returnKeyType="done"
          onSubmitEditing={handleSave}
        />
      </View>

      {errorMessage && (
        <ThemedText type="small" themeColor="coral" style={styles.message}>
          {errorMessage}
        </ThemedText>
      )}

      <AppButton
        label={success ? 'Saved' : 'Save changes'}
        icon={success ? 'checkmark' : undefined}
        onPress={handleSave}
        loading={isSubmitting}
        disabled={isSubmitting || success}
        style={[styles.submit, errorMessage ? styles.submitTight : null]}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  identity: {
    alignItems: 'center',
    gap: Spacing.sm,
    marginTop: Spacing.md,
    marginBottom: Spacing.xxl,
  },
  avatarPressed: {
    opacity: 0.85,
  },
  editBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 30,
    height: 30,
    borderRadius: Radius.pill,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  form: {
    gap: Spacing.xl,
  },
  message: {
    marginTop: Spacing.xxl,
    textAlign: 'center',
  },
  submit: {
    marginTop: Spacing.xxxl,
  },
  submitTight: {
    marginTop: Spacing.lg,
  },
});
