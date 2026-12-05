import express from "express";
import pool from "../db.js";
import { requireAuth } from "../middleware/auth.js";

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

    // 2. Work out the total price
    const eventResult = await client.query("SELECT price FROM events WHERE id = $1", [event_id]);
    const total = eventResult.rows[0].price * seat_ids.length;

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

export default router;