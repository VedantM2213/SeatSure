import express from "express";
import pool from "../db.js";
import { requireAuth, requireAdmin } from "../middleware/auth.js";

const router = express.Router();

// Every route in this file is admin-only
router.use(requireAuth, requireAdmin);

// GET /api/admin/events : every event with seats sold and revenue
router.get("/events", async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT e.id, e.title, e.venue, e.event_date, e.price,
              (SELECT COUNT(*) FROM seats s
                WHERE s.event_id = e.id)::int AS total_seats,
              (SELECT COUNT(*) FROM seats s
                WHERE s.event_id = e.id AND s.booking_id IS NOT NULL)::int AS booked_seats,
              (SELECT COALESCE(SUM(b.total_amount), 0) FROM bookings b
                WHERE b.event_id = e.id AND b.status = 'confirmed')::int AS revenue
       FROM events e
       ORDER BY e.event_date`
    );

    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Something went wrong" });
  }
});

export default router;