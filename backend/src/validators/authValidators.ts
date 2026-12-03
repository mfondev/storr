import { z } from "zod";

import { imageSource } from "./shared.ts";

// Body for POST /auth/register — mirrors the User model's required fields.
export const registerSchema = z.object({
  email: z.email("A valid email is required").max(255),
  password: z
    .string()
    .min(6, "Password must be at least 6 characters")
    .max(100),
  firstName: z.string().min(1, "First name is required").max(50),
  lastName: z.string().min(1, "Last name is required").max(50),
});

// Body for POST /auth/login.
export const loginSchema = z.object({
  email: z.email("A valid email is required"),
  password: z.string().min(1, "Password is required"),
});

// Body for POST /auth/google — the ID token the app gets back from Google.
export const googleSchema = z.object({
  idToken: z.string().min(1, "A Google ID token is required"),
});

// Body for POST /auth/reset-password — identify the account by email and set a
// new password directly (no email verification step, so this is for dev/demo
// use; a production flow would verify ownership via an emailed token first).
export const resetPasswordSchema = z.object({
  email: z.email("A valid email is required"),
  password: z
    .string()
    .min(6, "Password must be at least 6 characters")
    .max(100),
});

// Body for PATCH /auth/me — update the signed-in user's profile. Patch
// semantics: every field is optional, but any field present must be valid.
export const updateProfileSchema = z
  .object({
    email: z.email("A valid email is required").max(255),
    firstName: z.string().min(1, "First name is required").max(50),
    lastName: z.string().min(1, "Last name is required").max(50),
    // A new profile photo (data URI / URL), or null to remove the current one.
    avatarUrl: imageSource.nullable(),
  })
  .partial();

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type GoogleInput = z.infer<typeof googleSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
