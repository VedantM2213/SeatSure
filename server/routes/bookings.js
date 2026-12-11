import express from "express";
import pool from "../db.js";
import { requireAuth } from "../middleware/auth.js";
import { getHolders, releaseSeats } from "../holds.js";
import { bookSeats, checkSeatRequest, priceOfSeats } from "../bookSeats.js";
import { getRazorpay } from "../payments.js";
import { sendCancellationEmail, sendTicketEmail } from "../email.js";
import { notifySalesChanged, notifySeatsChanged } from "../realtime.js";

const router = express.Router();

// POST /api/bookings : book FREE seats (paid seats go through /api/payments)
router.post("/", requireAuth, async (req, res) => {
  const problem = checkSeatRequest(req.body);
  if (problem) {
    return res.status(400).json({ error: problem });
  }

  const { event_id, seat_ids } = req.body;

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
    // Seats that cost money must be paid for first
    const price = await priceOfSeats(client, event_id, seat_ids);
    if (price.total > 0) {
      return res.status(402).json({ error: "These seats need to be paid for." });
    }

    await client.query("BEGIN");

    const result = await bookSeats(client, { userId: req.user.userId, eventId: event_id, seatIds: seat_ids });

    if (result.error) {
      await client.query("ROLLBACK");
      return res.status(result.status).json({ error: result.error });
    }

    await client.query("COMMIT");

    // The seats are booked now, so their holds are no longer needed
    releaseSeats(event_id, seat_ids, req.user.userId).catch((err) => {
      console.error("Could not release holds after booking:", err.message);
    });

    // Everyone watching this event: these seats are booked now
    notifySeatsChanged(event_id);
    notifySalesChanged();

    // Email the ticket in the background
    sendTicketEmail(result.booking.id, result.seatLabels).catch((err) => {
      console.error("Could not send ticket email:", err.message);
    });

    res.status(201).json({ ...result.booking, seats: result.seatLabels });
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
              e.id AS event_id, e.title, e.venue, e.event_date, e.start_time,
              COALESCE(
                array_agg(s.row_label || s.seat_number ORDER BY s.id) FILTER (WHERE s.id IS NOT NULL),
                '{}'
              ) AS seats,
              p.status AS payment_status
       FROM bookings b
       JOIN events e ON e.id = b.event_id
       LEFT JOIN seats s ON s.booking_id = b.id
       LEFT JOIN payments p ON p.booking_id = b.id
       WHERE b.user_id = $1
       GROUP BY b.id, e.id, p.status
       ORDER BY b.created_at DESC`,
      [req.user.userId]
    );

    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Something went wrong" });
  }
});

// GET /api/bookings/:id : one of MY bookings, with everything the ticket needs
router.get("/:id", requireAuth, async (req, res) => {
  const id = Number(req.params.id);

  if (!Number.isInteger(id)) {
    return res.status(400).json({ error: "Booking id must be a number" });
  }

  try {
    const bookingResult = await pool.query(
      `SELECT b.id, b.status, b.total_amount, b.created_at, b.ticket_code, b.checked_in_at,
              e.id AS event_id, e.title, e.venue, e.event_date, e.start_time
       FROM bookings b
       JOIN events e ON e.id = b.event_id
       WHERE b.id = $1 AND b.user_id = $2`,
      [id, req.user.userId]
    );

    // Not found, or it belongs to someone else: same answer either way
    if (bookingResult.rows.length === 0) {
      return res.status(404).json({ error: "Booking not found" });
    }

    const seatsResult = await pool.query(
      `SELECT s.row_label, s.seat_number, t.name AS tier, t.color
       FROM seats s
       JOIN ticket_tiers t ON t.id = s.tier_id
       WHERE s.booking_id = $1
       ORDER BY s.row_label, s.seat_number`,
      [id]
    );

    const paymentResult = await pool.query(
      "SELECT razorpay_payment_id, status FROM payments WHERE booking_id = $1",
      [id]
    );

    res.json({
      ...bookingResult.rows[0],
      seats: seatsResult.rows,
      payment: paymentResult.rows[0] ?? null,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Something went wrong" });
  }
});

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
    
    // Already scanned in at the gate: too late to cancel
    if (booking.checked_in_at) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "This ticket was already used at the entrance, so it can't be cancelled" });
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

    // Was this booking paid for? Then give the money back before we finish cancelling.
    const paymentResult = await client.query(
      "SELECT * FROM payments WHERE booking_id = $1 AND status = 'paid' FOR UPDATE",
      [id]
    );
    const payment = paymentResult.rows[0];
    let refundedAmount = 0;

    if (payment) {
      try {
        await getRazorpay().payments.refund(payment.razorpay_payment_id, { amount: payment.amount * 100 });
      } catch (refundErr) {
        // No refund means no cancellation: undo everything so the user keeps their seats
        await client.query("ROLLBACK");
        console.error("Refund failed for booking", id, refundErr);
        return res.status(502).json({ error: "We couldn't process your refund right now, so your booking is still active. Please try again." });
      }

      await client.query("UPDATE payments SET status = 'refunded' WHERE id = $1", [payment.id]);
      refundedAmount = payment.amount;
    }

    await client.query("COMMIT");

    // Everyone watching this event: these seats are free again
    notifySeatsChanged(booking.event_id);
    notifySalesChanged();

    const freedSeats = freedResult.rows.map((seat) => seat.row_label + seat.seat_number);
    
    // Email the cancellation (and refund) in the background
    sendCancellationEmail(id, freedSeats, refundedAmount).catch((err) => {
      console.error("Could not send cancellation email:", err.message);
    });
    
    res.json({ message: "Booking cancelled", freed_seats: freedSeats, refunded_amount: refundedAmount });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error(err);
    res.status(500).json({ error: "Something went wrong" });
  } finally {
    client.release();
  }
});

export default router;