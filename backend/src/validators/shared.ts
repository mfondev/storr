import { z } from "zod";

// An image reference accepted by the API: either a base64 data URI (how the app
// uploads a captured/picked photo) or an http(s) URL. Capped in length so a
// single request body can't grow without bound (~3MB of base64).
export const imageSource = z
  .string()
  .max(3_000_000, "Image is too large — use a smaller photo")
  .refine(
    (value) =>
      value.startsWith("data:image/") || /^https?:\/\//i.test(value),
    "Must be an image URL or a data URI",
  );
