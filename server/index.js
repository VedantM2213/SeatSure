import express from "express";
import pool from "./db.js";
import eventsRouter from "./routes/events.js";
import authRouter from "./routes/auth.js";
import bookingsRouter from "./routes/bookings.js";
import cors from "cors";
import adminRouter from "./routes/admin.js";

const app = express();
app.use(cors({ origin: process.env.CLIENT_URL }));
const PORT = process.env.PORT || 4000;

app.use(express.json());

app.get("/", (req, res) => {
  res.send("Welcome to SeatSure!");
});

// Health check: is the server up, and can it reach the database?
app.get("/health", async (req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({ status: "ok", database: "connected" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ status: "error", database: "not connected" });
  }
});

// Plug in the routers
app.use("/api/events", eventsRouter);
app.use("/api/auth", authRouter);
app.use("/api/bookings", bookingsRouter);
app.use("/api/admin", adminRouter);

// Any request that didn't match a route above
app.use((req, res) => {
  res.status(404).json({ error: "Route not found" });
});

app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
});