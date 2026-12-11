import express from "express";
import pool from "../db.js";
import { requireAuth } from "../middleware/auth.js";
import { getHolders, releaseSeats } from "../holds.js";
import { notifySeatsChanged } from "../realtime.js";

const router = express.Router();

// POST /api/bookings : book seats (logged-in users only)
router.post("/", requireAuth, async (req, res) => {
  const { event_id, seat_ids } = req.body;

  if (!Number.isInteger(event_id)) {
    return res.status(400).json({ error: "event_id must be a number" });
  }

  if (!Array.isArray(seat_ids) || seat_ids.length === 0) {
    return res.status(400).json({ error: "seat_ids must be a list with at least one seat" });
  }

  if (seat_ids.length > 6) {
    return res.status(400).json({ error: "You can book at most 6 seats at a time" });
  }

  if (!seat_ids.every((id) => Number.isInteger(id))) {
    return res.status(400).json({ error: "Every seat id must be a number" });
  }

  if (new Set(seat_ids).size !== seat_ids.length) {
    return res.status(400).json({ error: "The same seat is listed twice" });
  }

  // 0. The user must be holding every one of these seats
  try {
    const holders = await getHolders(event_id, seat_ids);
    const myId = String(req.user.userId);

    if (!holders.every((holder) => holder === myId)) {
      return res.status(409).json({ error: "Your hold on these seats has ended. Please pick your seats again." });
    }
  } catch (err) {
    console.error(err);
    return res.status(503).json({ error: "Could not check your seat hold. Please try again." });
  }
  
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // 1. Find the seats and check they are free
    const seatsResult = await client.query(
      `SELECT id, row_label, seat_number, booking_id
       FROM seats
       WHERE id = ANY($1) AND event_id = $2
       ORDER BY id
       FOR UPDATE`,
      [seat_ids, event_id]
    );

    if (seatsResult.rows.length !== seat_ids.length) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "Some seats do not exist for this event" });
    }

    const takenSeats = seatsResult.rows.filter((seat) => seat.booking_id !== null);

    if (takenSeats.length > 0) {
      await client.query("ROLLBACK");
      const takenLabels = takenSeats.map((seat) => seat.row_label + seat.seat_number).join(", ");
      return res.status(409).json({ error: `Sorry, these seats were just booked: ${takenLabels}` });
    }

    // 2. Work out the total: add up each seat's own tier price
    const priceResult = await client.query(
      `SELECT COALESCE(SUM(t.price), 0)::int AS total
       FROM seats s
       JOIN ticket_tiers t ON t.id = s.tier_id
       WHERE s.id = ANY($1)`,
      [seat_ids]
    );
    const total = priceResult.rows[0].total;

    // 3. Create the booking
    const bookingResult = await client.query(
      "INSERT INTO bookings (user_id, event_id, total_amount) VALUES ($1, $2, $3) RETURNING *",
      [req.user.userId, event_id, total]
    );
    const booking = bookingResult.rows[0];

    // 4. Mark the seats as booked
    await client.query(
      "UPDATE seats SET booking_id = $1 WHERE id = ANY($2)",
      [booking.id, seat_ids]
    );

    await client.query("COMMIT");

     // 5. The seats are booked now, so their holds are no longer needed
    releaseSeats(event_id, seat_ids, req.user.userId).catch((err) => {
      console.error("Could not release holds after booking:", err.message);
    });
    
    // Everyone watching this event: these seats are booked now
    notifySeatsChanged(event_id);

    const seatLabels = seatsResult.rows.map((seat) => seat.row_label + seat.seat_number);
    res.status(201).json({ ...booking, seats: seatLabels });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error(err);
    res.status(500).json({ error: "Something went wrong" });
  } finally {
    client.release();
  }
});

// GET /api/bookings/my : the logged-in user's bookings
router.get("/my", requireAuth, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT b.id, b.status, b.total_amount, b.created_at,
              e.id AS event_id, e.title, e.venue, e.event_date,
              COALESCE(
                array_agg(s.row_label || s.seat_number ORDER BY s.id) FILTER (WHERE s.id IS NOT NULL),
                '{}'
              ) AS seats
       FROM bookings b
       JOIN events e ON e.id = b.event_id
       LEFT JOIN seats s ON s.booking_id = b.id
       WHERE b.user_id = $1
       GROUP BY b.id, e.id
       ORDER BY b.created_at DESC`,
      [req.user.userId]
    );

    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Something went wrong" });
  }
});

// PATCH /api/bookings/:id/cancel : cancel your own booking and free its seats
// PATCH /api/bookings/:id/cancel : cancel your own booking and free its seats
router.patch("/:id/cancel", requireAuth, async (req, res) => {
  const id = Number(req.params.id);

  if (!Number.isInteger(id)) {
    return res.status(400).json({ error: "Booking id must be a number" });
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // CHANGE 1: also get the event's date, and lock only the booking row
    const bookingResult = await client.query(
      `SELECT b.*, e.event_date
       FROM bookings b
       JOIN events e ON e.id = b.event_id
       WHERE b.id = $1
       FOR UPDATE OF b`,
      [id]
    );
    const booking = bookingResult.rows[0];

    if (!booking || booking.user_id !== req.user.userId) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Booking not found" });
    }

    if (booking.status === "cancelled") {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "This booking is already cancelled" });
    }

    // CHANGE 2: past events can't be cancelled
    const today = new Date().toISOString().slice(0, 10);

    if (booking.event_date < today) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "This event has already happened, so it can't be cancelled" });
    }

    await client.query("UPDATE bookings SET status = 'cancelled' WHERE id = $1", [id]);

    const freedResult = await client.query(
      "UPDATE seats SET booking_id = NULL WHERE booking_id = $1 RETURNING row_label, seat_number",
      [id]
    );

    await client.query("COMMIT");

    // Everyone watching this event: these seats are free again
    notifySeatsChanged(booking.event_id);

    const freedSeats = freedResult.rows.map((seat) => seat.row_label + seat.seat_number);
    res.json({ message: "Booking cancelled", freed_seats: freedSeats });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error(err);
    res.status(500).json({ error: "Something went wrong" });
  } finally {
    client.release();
  }
});

export default router;