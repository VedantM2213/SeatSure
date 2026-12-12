import express from "express";
import cors from "cors";
import pool from "./db.js";
import redis from "./redis.js";
import eventsRouter from "./routes/events.js";
import authRouter from "./routes/auth.js";
import bookingsRouter from "./routes/bookings.js";
import adminRouter from "./routes/admin.js";
import holdsRouter from "./routes/holds.js";
import paymentsRouter from "./routes/payments.js";
import checkinRouter from "./routes/checkin.js";

// The Express app: every route, but no port and no Socket.IO.
// index.js starts it for real; the tests start it on a random port.
const app = express();

app.use(cors({ origin: process.env.CLIENT_URL }));
app.use(express.json());

app.get("/", (req, res) => {
  res.send("Welcome to SeatSure!");
});

// Health check: is the server up, and can it reach the database and Redis?
app.get("/health", async (req, res) => {
  const redisStatus = redis.status === "ready" ? "connected" : "not connected";

  try {
    await pool.query("SELECT 1");
    res.json({ status: "ok", database: "connected", redis: redisStatus });
  } catch (err) {
    console.error(err);
    res.status(500).json({ status: "error", database: "not connected", redis: redisStatus });
  }
});

// Plug in the routers
app.use("/api/events", eventsRouter);
app.use("/api/auth", authRouter);
app.use("/api/bookings", bookingsRouter);
app.use("/api/admin", adminRouter);
app.use("/api/holds", holdsRouter);
app.use("/api/payments", paymentsRouter);
app.use("/api/checkin", checkinRouter);

// Any request that didn't match a route above
app.use((req, res) => {
  res.status(404).json({ error: "Route not found" });
});

export default app;