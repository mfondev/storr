import type { Plan } from "../../generated/prisma/enums.ts";

/** How many items a FREE account can track. PRO has no limit. */
export const FREE_ITEM_LIMIT = 25;

/** The item limit for a plan, or null when there is none. */
export const itemLimitFor = (plan: Plan): number | null =>
  plan === "PRO" ? null : FREE_ITEM_LIMIT;
