import { StripeProvider } from '@stripe/stripe-react-native';
import Constants from 'expo-constants';
import type { ComponentProps } from 'react';

/**
 * Stripe's config lives in app.json under the @stripe/stripe-react-native plugin,
 * so we read it from there rather than repeating it here. The publishable key is a
 * public test key (safe to ship); the merchant id enables Apple Pay / Google Pay.
 */
type StripePluginConfig = {
  publishableKey?: string;
  merchantIdentifier?: string;
};

const stripePlugin = Constants.expoConfig?.plugins?.find(
  (plugin): plugin is [string, StripePluginConfig] =>
    Array.isArray(plugin) && plugin[0] === '@stripe/stripe-react-native',
);
const stripeConfig = stripePlugin?.[1];

if (!stripeConfig?.publishableKey || !stripeConfig.merchantIdentifier) {
  throw new Error('Missing Stripe config in app.json for "@stripe/stripe-react-native"');
}

// Captured as plain strings so the narrowing survives into the component below.
const publishableKey: string = stripeConfig.publishableKey;
const merchantIdentifier: string = stripeConfig.merchantIdentifier;

// The app's deep-link scheme, used by Stripe to return from 3-D Secure / redirect flows.
const scheme = Constants.expoConfig?.scheme;
const urlScheme = typeof scheme === 'string' ? scheme : undefined;

type ExpoStripeProviderProps = Omit<
  ComponentProps<typeof StripeProvider>,
  'publishableKey' | 'merchantIdentifier' | 'urlScheme'
>;

export default function ExpoStripeProvider(props: ExpoStripeProviderProps) {
  return (
    <StripeProvider
      publishableKey={publishableKey}
      merchantIdentifier={merchantIdentifier}
      urlScheme={urlScheme}
      {...props}
    />
  );
}
