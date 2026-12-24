import { router } from 'expo-router';
import { useCallback } from 'react';

import type { ProFeatureId } from '@/constants/pro';
import { useAuth } from '@/hooks/use-auth';
import { useItem } from '@/hooks/use-item';

/**
 * What the signed-in user's plan allows. The plan comes from the backend (kept
 * in step with Stripe by its webhook); the app only reads it, so a locked
 * control here is a convenience and the server still enforces the item limit.
 */
export function usePro() {
  const { user } = useAuth();
  const { itemLength } = useItem();

  const isPro = user?.plan === 'PRO';
  // null = no limit. A user stored before plans existed has no itemLimit yet;
  // leave them unblocked here and let the server decide.
  const itemLimit = isPro ? null : (user?.itemLimit ?? null);
  const atItemLimit = itemLimit !== null && itemLength >= itemLimit;

  /** Open the Pro screen, leading with the feature that was tapped. */
  const openPaywall = useCallback((feature?: ProFeatureId) => {
    router.push({ pathname: '/subscription', params: feature ? { feature } : {} });
  }, []);

  return { isPro, itemLimit, itemCount: itemLength, atItemLimit, openPaywall };
}
