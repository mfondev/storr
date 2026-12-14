import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { AppButton } from '@/components/ui/appButton';
import { BrandMark } from '@/components/ui/brandMark';
import { Icon } from '@/components/ui/icon';
import { InputField } from '@/components/ui/inputField';
import { Screen } from '@/components/ui/screen';
import { ScreenHeader } from '@/components/ui/screenHeader';
import { IconSize, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { resetPassword } from '@/utils/auth';

export default function ForgotPassword() {
  const theme = useTheme();
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const handleReset = async () => {
    setErrorMessage(null);

    if (!email.trim() || !password || !confirm) {
      setErrorMessage('Please complete the fields.');
      return;
    }
    if (password.length < 6) {
      setErrorMessage('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirm) {
      setErrorMessage('The passwords do not match.');
      return;
    }

    setIsSubmitting(true);
    try {
      await resetPassword({ email: email.trim(), password });
      setDone(true);
      // Give them a moment to read the confirmation, then back to sign in.
      setTimeout(() => router.replace('/sign-in'), 1200);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Something went wrong.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Screen variant="stack" avoidKeyboard>
      <ScreenHeader />

      <View style={styles.brand}>
        <BrandMark size={56} />
        <View style={styles.heading}>
          <ThemedText type="title">Reset your password</ThemedText>
          <ThemedText type="default" themeColor="textSecondary">
            Enter your email and choose a new password to get back in.
          </ThemedText>
        </View>
      </View>

      <View style={styles.form}>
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
          editable={!isSubmitting && !done}
        />
        <InputField
          label="New password"
          icon="lock-closed-outline"
          placeholder="Create a new password"
          hint="At least 6 characters"
          secureTextEntry={!isPasswordVisible}
          autoComplete="new-password"
          textContentType="newPassword"
          value={password}
          onChangeText={setPassword}
          editable={!isSubmitting && !done}
          rightSlot={
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={isPasswordVisible ? 'Hide password' : 'Show password'}
              onPress={() => setIsPasswordVisible((value) => !value)}
              hitSlop={8}>
              <Icon
                name={isPasswordVisible ? 'eye-off-outline' : 'eye-outline'}
                size={IconSize.md}
                color={theme.textTertiary}
              />
            </Pressable>
          }
        />
        <InputField
          label="Confirm new password"
          icon="lock-closed-outline"
          placeholder="Re-enter the new password"
          secureTextEntry={!isPasswordVisible}
          autoComplete="new-password"
          textContentType="newPassword"
          value={confirm}
          onChangeText={setConfirm}
          editable={!isSubmitting && !done}
          returnKeyType="go"
          onSubmitEditing={handleReset}
        />
      </View>

      {errorMessage && (
        <ThemedText type="small" themeColor="coral" style={styles.error}>
          {errorMessage}
        </ThemedText>
      )}
      {done && (
        <ThemedText type="small" themeColor="primary" style={styles.error}>
          Password updated. Taking you to sign in…
        </ThemedText>
      )}

      <AppButton
        label={done ? 'Password updated' : 'Reset password'}
        icon={done ? 'checkmark' : undefined}
        onPress={handleReset}
        loading={isSubmitting}
        disabled={isSubmitting || done}
        style={[styles.submit, errorMessage ? styles.submitTight : null]}
      />

      <Pressable
        accessibilityRole="button"
        onPress={() => router.replace('/sign-in')}
        hitSlop={8}
        style={styles.switchRow}>
        <ThemedText type="small" themeColor="textSecondary">
          Remembered it?{' '}
        </ThemedText>
        <ThemedText type="linkPrimary">Back to sign in</ThemedText>
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  brand: {
    gap: Spacing.xxl,
    marginTop: Spacing.lg,
    marginBottom: Spacing.xxl,
  },
  heading: {
    gap: Spacing.xs,
  },
  form: {
    gap: Spacing.xl,
  },
  error: {
    marginTop: Spacing.xxxl,
    textAlign: 'center',
  },
  submit: {
    marginTop: Spacing.xxxl,
  },
  submitTight: {
    marginTop: Spacing.lg,
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: Spacing.xxl,
  },
});
