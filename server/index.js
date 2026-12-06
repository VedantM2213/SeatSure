import express from "express";
import pool from "./db.js";
import eventsRouter from "./routes/events.js";
import authRouter from "./routes/auth.js";
import bookingsRouter from "./routes/bookings.js";
import cors from "cors";

const app = express();
app.use(cors({ origin: process.env.CLIENT_URL }));
const PORT = 4000;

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

app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
});