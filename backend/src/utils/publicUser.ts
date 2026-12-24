import type { User } from "../../generated/prisma/client.ts";
import { itemLimitFor } from "../config/plans.ts";

/**
 * The user as the app sees it. One shape for every auth response, so a new
 * field (like the plan) can't be returned by one endpoint and missed by another.
 * Never includes the password hash or the Stripe ids.
 */
export const toPublicUser = (user: User) => ({
  id: user.id,
  email: user.email,
  firstName: user.firstName,
  lastName: user.lastName,
  avatarUrl: user.avatarUrl,
  plan: user.plan,
  itemLimit: itemLimitFor(user.plan),
});
