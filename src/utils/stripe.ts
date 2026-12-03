import type { AxiosResponse } from "axios";
import { AxiosError } from "axios";
import * as WebBrowser from "expo-web-browser";
import { axiosInstance } from "./api";

type Plan = "monthly" | "yearly";

/**
 * Start Stripe Checkout for the chosen plan: asks the backend to create a
 * session (POST /stripe/subscribe) and opens the returned payment URL in the
 * in-app browser.
 */
export const stripeCheckOut = async (plan: Plan): Promise<void> => {
  try {
    const response: AxiosResponse<{ url?: string }> = await axiosInstance.post(
      "/stripe/subscribe",
      { plan },
    );
    const { url } = response.data;
    if (!url) {
      throw new Error("Stripe did not return a checkout link.");
    }
    await WebBrowser.openBrowserAsync(url);
  } catch (error) {
    if (error instanceof AxiosError) {
      throw new Error(
        error.response?.data?.error || "Could not start checkout. Please try again.",
      );
    }
    // Re-throw our own errors (e.g. missing URL) unchanged; wrap anything else.
    throw error instanceof Error
      ? error
      : new Error("An unexpected error occurred.");
  }
};
