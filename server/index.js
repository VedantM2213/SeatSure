import express from "express";
import { createServer } from "node:http";
import pool from "./db.js";
import eventsRouter from "./routes/events.js";
import authRouter from "./routes/auth.js";
import bookingsRouter from "./routes/bookings.js";
import cors from "cors";
import adminRouter from "./routes/admin.js";
import redis from "./redis.js";
import holdsRouter from "./routes/holds.js";
import { startRealtime } from "./realtime.js";
import paymentsRouter from "./routes/payments.js";
import checkinRouter from "./routes/checkin.js";

const app = express();
app.use(cors({ origin: process.env.CLIENT_URL }));
const PORT = process.env.PORT || 4000;

app.use(express.json());
app.use("/api/payments", paymentsRouter);
app.use("/api/holds", holdsRouter);
app.use("/api/checkin", checkinRouter);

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

// Any request that didn't match a route above
app.use((req, res) => {
  res.status(404).json({ error: "Route not found" });
});

// Express and Socket.IO share one HTTP server (one port)
const httpServer = createServer(app);
startRealtime(httpServer);

httpServer.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
});