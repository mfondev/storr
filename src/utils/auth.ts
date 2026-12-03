import type { AxiosResponse } from "axios";
import { AxiosError } from "axios";
import * as SecureStore from "expo-secure-store";
import { authInstance, axiosInstance } from "./api";
import type { AuthResponse, AuthUser, LoginInput, RegisterInput } from "./types";

const USER_KEY = "user";

const registerUser = async (data: RegisterInput): Promise<AuthResponse> => {
  try {
    const response: AxiosResponse = await authInstance.post(
      "/auth/register",
      data,
    );
    return response.data;
  } catch (error) {
    if (error instanceof AxiosError) {
      throw new Error(
        error.response?.data?.message ||
          "An error occurred during registration.",
      );
    } else {
      throw new Error("An unexpected error occurred.");
    }
  }
};

const loginUser = async (data: LoginInput): Promise<AuthResponse> => {
  try {
    const response: AxiosResponse = await authInstance.post(
      "/auth/login",
      data,
    );
    return response.data;
  } catch (error) {
    if (error instanceof AxiosError) {
      throw new Error(
        error.response?.data?.message || "An error occurred during login.",
      );
    } else {
      throw new Error("An unexpected error occurred.");
    }
  }
};

/** Exchange a Google ID token for our own session (JWT + user). */
const googleSignIn = async (idToken: string): Promise<AuthResponse> => {
  try {
    const response: AxiosResponse = await authInstance.post("/auth/google", {
      idToken,
    });
    return response.data;
  } catch (error) {
    if (error instanceof AxiosError) {
      throw new Error(
        error.response?.data?.message ||
          "Could not sign in with Google. Please try again.",
      );
    } else {
      throw new Error("An unexpected error occurred.");
    }
  }
};

/** Set a new password for an account, identified by its email (direct reset). */
const resetPassword = async (data: {
  email: string;
  password: string;
}): Promise<void> => {
  try {
    await authInstance.post("/auth/reset-password", data);
  } catch (error) {
    if (error instanceof AxiosError) {
      throw new Error(
        error.response?.data?.message ||
          "Could not reset your password. Please try again.",
      );
    } else {
      throw new Error("An unexpected error occurred.");
    }
  }
};

/** Update the signed-in user's profile (name / email) and return the new user. */
const updateProfile = async (data: {
  firstName?: string;
  lastName?: string;
  email?: string;
  // A new photo (data URI), or null to remove the current one.
  avatarUrl?: string | null;
}): Promise<AuthUser> => {
  try {
    const response: AxiosResponse = await axiosInstance.patch(
      "/auth/me",
      data,
    );
    return response.data.data.user;
  } catch (error) {
    if (error instanceof AxiosError) {
      throw new Error(
        error.response?.data?.message || "Could not update your profile.",
      );
    } else {
      throw new Error("An unexpected error occurred.");
    }
  }
};

async function save(key: string, value: string) {
  await SecureStore.setItemAsync(key, value);
}

/** Read the signed-in user saved at login; null if none is stored. */
async function getUser(): Promise<AuthUser | null> {
  try {
    const stored = await SecureStore.getItemAsync(USER_KEY);
    return stored ? (JSON.parse(stored) as AuthUser) : null;
  } catch {
    return null;
  }
}

/** Thrown when the token is rejected (expired/invalid) — the session is over. */
export class SessionExpiredError extends Error {}

/** Fetch the current user from the backend using the stored token. */
const getCurrentUser = async (): Promise<AuthUser> => {
  try {
    const response: AxiosResponse = await axiosInstance.get("/auth/me");
    return response.data.data.user;
  } catch (error) {
    if (error instanceof AxiosError) {
      const status = error.response?.status;
      if (status === 401 || status === 403) {
        throw new SessionExpiredError("Your session has expired.");
      }
      throw new Error(
        error.response?.data?.message || "Could not load your profile.",
      );
    } else {
      throw new Error("An unexpected error occurred.");
    }
  }
};

export {
  registerUser,
  loginUser,
  googleSignIn,
  resetPassword,
  updateProfile,
  save,
  getUser,
  getCurrentUser,
};
