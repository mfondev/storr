import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import authRoutes from "./routes/authRoutes.ts";
import itemRoutes from "./routes/itemRoutes.ts";
import stripeRoutes, { stripeWebhook } from "./routes/stripeRoutes.ts";
import { errorHandler } from "./middleware/errorMiddleware.ts";
import { config } from "dotenv";

import { connectDB, disconnectDB } from "./config/db.ts";

// Create an Express application
// The app will handle requests and responses from clients
const app = express();

config();
connectDB();

// Allow the frontend (browser/web) to call this API and send the auth cookie.
app.use(
  cors({
    origin: process.env.FRONTEND_URL ?? "http://localhost:8081",
    credentials: true,
  }),
);

// Stripe's webhook must see the raw request bytes to verify its signature, so
// it's registered before express.json() turns the body into an object.
app.post("/stripe/webhook", express.raw({ type: "application/json" }), stripeWebhook);

// enable Json body parsing, tells express whenevr a request comes in with json data
// parse the json data and put the request in a req.body.
// The limit is raised above Express's 100kb default because item/profile photos
// travel as base64 data URIs inside the JSON body (validators cap them at ~3MB).
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));

app.use(cookieParser());

//API Routes
app.use("/auth", authRoutes);
app.use("/items", itemRoutes);
app.use("/stripe", stripeRoutes);

// Error handler — must be last, after all routes.
app.use(errorHandler);

const PORT = 3000;

const server = app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});

// Handle unhandled promise rejections (e.g., database connection errors)
process.on("unhandledRejection", (err) => {
  console.error("Unhandled Rejection:", err);
  server.close(async () => {
    await disconnectDB();
    process.exit(1);
  });
});

// Handle uncaught exceptions
process.on("uncaughtException", async (err) => {
  console.error("Uncaught Exception:", err);
  await disconnectDB();
  process.exit(1);
});

// Graceful shutdown
process.on("SIGTERM", async () => {
  console.log("SIGTERM received, shutting down gracefully");
  server.close(async () => {
    await disconnectDB();
    process.exit(0);
  });
});
