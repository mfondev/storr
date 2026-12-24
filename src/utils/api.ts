import axios from "axios";
import Constants from "expo-constants";
import { getStored, usesCookieSession } from "@/utils/storage";

// A physical phone (and Expo Go) can't reach "localhost" — that's the device
// itself. Derive the dev machine's LAN host from the Metro URL the app already
// loaded from (e.g. "192.168.1.3:8081" -> "192.168.1.3"). Order of preference:
//   1. EXPO_PUBLIC_API_URL  — an explicit override / production backend.
//   2. the Metro host        — works automatically in Expo Go on device + simulator.
//   3. localhost             — last resort (web / simulator).
const metroHost = Constants.expoConfig?.hostUri?.split(":")[0];
const base_url =
  process.env.EXPO_PUBLIC_API_URL?.trim() ||
  (metroHost ? `http://${metroHost}:3000` : "http://localhost:3000");

// Authenticated requests (protected routes like /auth/me, /items).
const axiosInstance = axios.create({
  baseURL: base_url,
  // Generous enough to carry a base64 photo in the request body over a phone's
  // connection without timing out.
  timeout: 15000,
  // On web the session is an httpOnly cookie, which is only sent when asked for.
  withCredentials: usesCookieSession,
  headers: {
    "Content-Type": "application/json",
  },
});

// Attach the stored token so protected routes see `Authorization: Bearer <token>`.
// Web has no stored token; its cookie travels with the request instead.
axiosInstance.interceptors.request.use(async (config) => {
  if (usesCookieSession) return config;
  const token = await getStored("token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Unauthenticated requests (login, register).
const authInstance = axios.create({
  baseURL: base_url,
  // Lets the browser keep the session cookie that sign-in sends back.
  withCredentials: usesCookieSession,
});

export { axiosInstance, authInstance };
