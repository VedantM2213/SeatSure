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

// GET /api/admin/overview : the numbers at the top of the dashboard
router.get("/overview", async (req, res) => {
  try {
    // 1. Totals across all events
    const totalsResult = await pool.query(
      `SELECT
         (SELECT COUNT(*) FROM seats WHERE booking_id IS NOT NULL)::int AS tickets_sold,
         (SELECT COALESCE(SUM(total_amount), 0) FROM bookings WHERE status = 'confirmed')::int AS revenue,
         (SELECT COUNT(*) FROM payments WHERE status = 'refunded')::int AS refunds,
         (SELECT COALESCE(SUM(amount), 0) FROM payments WHERE status = 'refunded')::int AS refunded_amount`
    );

    // 2. How full the upcoming events are ("today" means today in India)
    const fillResult = await pool.query(
      `SELECT COUNT(*) FILTER (WHERE s.booking_id IS NOT NULL)::int AS booked_seats,
              COUNT(*)::int AS total_seats
       FROM seats s
       JOIN events e ON e.id = s.event_id
       WHERE e.event_date >= (NOW() AT TIME ZONE 'Asia/Kolkata')::date`
    );

    // 3. Tickets sold on each of the last 14 days (days with no sales count as 0)
    const dailyResult = await pool.query(
      `WITH days AS (
         SELECT generate_series(
           (NOW() AT TIME ZONE 'Asia/Kolkata')::date - 13,
           (NOW() AT TIME ZONE 'Asia/Kolkata')::date,
           INTERVAL '1 day'
         )::date AS day
       ),
       sales AS (
         SELECT (b.created_at AT TIME ZONE 'Asia/Kolkata')::date AS day, COUNT(s.id) AS tickets
         FROM bookings b
         JOIN seats s ON s.booking_id = b.id
         WHERE b.status = 'confirmed' AND b.created_at >= NOW() - INTERVAL '15 days'
         GROUP BY 1
       )
       SELECT to_char(days.day, 'YYYY-MM-DD') AS day, COALESCE(sales.tickets, 0)::int AS tickets
       FROM days
       LEFT JOIN sales ON sales.day = days.day
       ORDER BY days.day`
    );

    // 4. The latest bookings, for the live feed
    const recentResult = await pool.query(
      `SELECT b.id, b.created_at, u.name, e.title,
              COUNT(s.id)::int AS seats,
              string_agg(DISTINCT t.name, ', ') AS tiers
       FROM bookings b
       JOIN users u ON u.id = b.user_id
       JOIN events e ON e.id = b.event_id
       JOIN seats s ON s.booking_id = b.id
       JOIN ticket_tiers t ON t.id = s.tier_id
       WHERE b.status = 'confirmed'
       GROUP BY b.id, u.name, e.title
       ORDER BY b.created_at DESC
       LIMIT 6`
    );

    // Only first name + first letter of the surname leaves the server
    const recent = recentResult.rows.map((booking) => {
      const [first, last = ""] = booking.name.trim().split(/\s+/);
      return {
        id: booking.id,
        created_at: booking.created_at,
        name: last ? `${first} ${last[0]}.` : first,
        initials: (first[0] + (last[0] ?? "")).toUpperCase(),
        title: booking.title,
        seats: booking.seats,
        tiers: booking.tiers,
      };
    });

    res.json({
      ...totalsResult.rows[0],
      ...fillResult.rows[0],
      daily: dailyResult.rows,
      recent,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Something went wrong" });
  }
});

export default router;