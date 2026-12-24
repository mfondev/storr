import type { ReactNode } from 'react';

/**
 * Web counterpart of stripe-provider.tsx. Stripe's React Native package has no
 * web build, and importing it stops the whole web app from bundling. Checkout
 * opens Stripe's own page in the browser, so web needs no provider.
 */
export default function ExpoStripeProvider({ children }: { children: ReactNode }) {
  return children;
}
