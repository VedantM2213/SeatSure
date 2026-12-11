import express from "express";
import pool from "../db.js";
import { requireAuth, requireAdmin } from "../middleware/auth.js";

const router = express.Router();

// Only admins (the gate staff) can scan tickets
router.use(requireAuth, requireAdmin);

// "6a732d174bee..." → "SS-6A73-2D17" (same as the ticket page and the email)
function bookingReference(ticketCode) {
  return `SS-${ticketCode.slice(0, 4)}-${ticketCode.slice(4, 8)}`.toUpperCase();
}

// Turn whatever was scanned or typed into something we can look up
//   "SEATSURE:6a73...(32 characters)" → { code: "6a73..." }   (from the QR code)
//   "SS-6A73-2D17"                     → { prefix: "6a732d17" } (typed in by hand)
function readTicketInput(input) {
  const text = String(input ?? "").trim().toLowerCase().replace(/^seatsure:/, "");

  if (/^[0-9a-f]{32}$/.test(text)) {
    return { code: text };
  }

  const match = text.match(/^ss-([0-9a-f]{4})-([0-9a-f]{4})$/);
  if (match) {
    return { prefix: match[1] + match[2] };
  }

  return null;
}

// POST /api/checkin : scan one ticket at the gate of one event
router.post("/", async (req, res) => {
  const eventId = Number(req.body.event_id);
  if (!Number.isInteger(eventId)) {
    return res.status(400).json({ error: "event_id must be a number" });
  }

  const ticket = readTicketInput(req.body.code);
  if (!ticket) {
    return res.json({ result: "invalid", message: "This isn't a SeatSure ticket." });
  }

  try {
    // 1. Find the booking (a typed reference only searches this event)
    const findResult = ticket.code
      ? await pool.query(
          `SELECT b.id, b.event_id, b.status, b.ticket_code, u.name, e.title
           FROM bookings b
           JOIN users u ON u.id = b.user_id
           JOIN events e ON e.id = b.event_id
           WHERE b.ticket_code = $1`,
          [ticket.code]
        )
      : await pool.query(
          `SELECT b.id, b.event_id, b.status, b.ticket_code, u.name, e.title
           FROM bookings b
           JOIN users u ON u.id = b.user_id
           JOIN events e ON e.id = b.event_id
           WHERE b.event_id = $1 AND b.ticket_code LIKE $2 || '%'
           LIMIT 2`,
          [eventId, ticket.prefix]
        );

    if (findResult.rows.length === 0) {
      return res.json({ result: "invalid", message: "No booking matches this ticket." });
    }
    if (findResult.rows.length > 1) {
      return res.json({ result: "invalid", message: "Two bookings match. Please scan the QR code instead." });
    }

    const booking = findResult.rows[0];
    const reference = bookingReference(booking.ticket_code);

    // 2. Is it for the right event, and still active?
    if (booking.event_id !== eventId) {
      return res.json({ result: "wrong_event", message: `This ticket is for "${booking.title}".`, reference, name: booking.name });
    }
    if (booking.status === "cancelled") {
      return res.json({ result: "cancelled", message: "This booking was cancelled.", reference, name: booking.name });
    }

    // 3. Check in: only works if nobody has checked this ticket in yet
    const checkInResult = await pool.query(
      `UPDATE bookings SET checked_in_at = NOW()
       WHERE id = $1 AND status = 'confirmed' AND checked_in_at IS NULL
       RETURNING checked_in_at`,
      [booking.id]
    );

    // The seats on this booking (shown to the gate staff)
    const seatsResult = await pool.query(
      "SELECT row_label || seat_number AS label FROM seats WHERE booking_id = $1 ORDER BY row_label, seat_number",
      [booking.id]
    );
    const seats = seatsResult.rows.map((seat) => seat.label);

    // 0 rows updated: it was already checked in (maybe a second ago, at another gate)
    if (checkInResult.rows.length === 0) {
      const usedResult = await pool.query("SELECT checked_in_at FROM bookings WHERE id = $1", [booking.id]);
      return res.json({
        result: "already_used",
        message: "This ticket was already scanned.",
        reference,
        name: booking.name,
        seats,
        checked_in_at: usedResult.rows[0].checked_in_at,
      });
    }

    res.json({
      result: "valid",
      message: `Welcome! Admit ${seats.length}.`,
      reference,
      name: booking.name,
      seats,
      checked_in_at: checkInResult.rows[0].checked_in_at,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Something went wrong" });
  }
});

// GET /api/checkin/:eventId : how many people are in so far
router.get("/:eventId", async (req, res) => {
  const eventId = Number(req.params.eventId);
  if (!Number.isInteger(eventId)) {
    return res.status(400).json({ error: "Event id must be a number" });
  }

  try {
    const result = await pool.query(
      `SELECT COUNT(s.id)::int AS booked_seats,
              COUNT(s.id) FILTER (WHERE b.checked_in_at IS NOT NULL)::int AS checked_in_seats
       FROM seats s
       JOIN bookings b ON b.id = s.booking_id
       WHERE s.event_id = $1`,
      [eventId]
    );

    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Something went wrong" });
  }
});

export default router;