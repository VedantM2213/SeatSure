import express from "express";
import pool from "../db.js";
import { requireAuth } from "../middleware/auth.js";
import { HOLD_SECONDS, getHolders, holdExpiresAt, holdSeats, releaseSeats } from "../holds.js";
import { notifySeatsChanged } from "../realtime.js";

const router = express.Router();

// Checks event_id and seat_ids in the request body. Returns an error message, or null if fine.
function checkHoldRequest(body) {
  const { event_id, seat_ids } = body;

  if (!Number.isInteger(event_id)) return "event_id must be a number";
  if (!Array.isArray(seat_ids) || seat_ids.length === 0) return "seat_ids must be a list with at least one seat";
  if (seat_ids.length > 6) return "You can hold at most 6 seats at a time";
  if (!seat_ids.every((id) => Number.isInteger(id))) return "Every seat id must be a number";
  if (new Set(seat_ids).size !== seat_ids.length) return "The same seat is listed twice";
  return null;
}

// POST /api/holds : hold seats for 10 minutes while the user checks out
router.post("/", requireAuth, async (req, res) => {
  const problem = checkHoldRequest(req.body);
  if (problem) {
    return res.status(400).json({ error: problem });
  }

  const { event_id, seat_ids } = req.body;

  try {
    // 1. The seats must exist in this event and not be booked yet
    const seatsResult = await pool.query(
      `SELECT id, row_label, seat_number, booking_id
       FROM seats
       WHERE id = ANY($1) AND event_id = $2`,
      [seat_ids, event_id]
    );

    if (seatsResult.rows.length !== seat_ids.length) {
      return res.status(400).json({ error: "Some seats do not exist for this event" });
    }

    const booked = seatsResult.rows.filter((seat) => seat.booking_id !== null);
    if (booked.length > 0) {
      const labels = booked.map((seat) => seat.row_label + seat.seat_number).join(", ");
      return res.status(409).json({ error: `Sorry, these seats are already booked: ${labels}` });
    }

    // 2. Hold them all, or none of them
    const result = await holdSeats(event_id, seat_ids, req.user.userId);

    if (!result.ok) {
      const seat = seatsResult.rows.find((row) => row.id === result.takenSeatId);
      return res.status(409).json({
        error: `Seat ${seat.row_label}${seat.seat_number} is being held by someone else. Please pick another.`,
      });
    }

    const expiresAt = await holdExpiresAt(event_id, seat_ids);

    // Everyone else watching this event: these seats are now on hold
    notifySeatsChanged(event_id);

    // Redis deletes the hold by itself, but doesn't tell us, so remind everyone when it ends.
    // unref(): this reminder alone shouldn't keep the program running (so it can shut down cleanly).
    setTimeout(() => notifySeatsChanged(event_id), HOLD_SECONDS * 1000 + 1000).unref();

    res.status(201).json({ event_id, seat_ids, expires_at: expiresAt.toISOString() });
  } catch (err) {
    console.error(err);
    res.status(503).json({ error: "Could not hold seats right now. Please try again." });
  }
});

// DELETE /api/holds : let go of seats (e.g. "Change seats")
router.delete("/", requireAuth, async (req, res) => {
  const problem = checkHoldRequest(req.body);
  if (problem) {
    return res.status(400).json({ error: problem });
  }

  try {
    const released = await releaseSeats(req.body.event_id, req.body.seat_ids, req.user.userId);

    if (released > 0) {
      notifySeatsChanged(req.body.event_id);
    }

    res.json({ released });
  } catch (err) {
    console.error(err);
    res.status(503).json({ error: "Could not release seats right now. Please try again." });
  }
});

// GET /api/holds/:eventId : which seats in this event am I holding, and until when?
router.get("/:eventId", requireAuth, async (req, res) => {
  const eventId = Number(req.params.eventId);

  if (!Number.isInteger(eventId)) {
    return res.status(400).json({ error: "Event id must be a number" });
  }

  try {
    const seatsResult = await pool.query(
      "SELECT id FROM seats WHERE event_id = $1 AND booking_id IS NULL",
      [eventId]
    );
    const seatIds = seatsResult.rows.map((row) => row.id);
    const holders = await getHolders(eventId, seatIds);

    const myId = String(req.user.userId);
    const mySeatIds = seatIds.filter((seatId, index) => holders[index] === myId);

    if (mySeatIds.length === 0) {
      return res.json({ event_id: eventId, seat_ids: [], expires_at: null });
    }

    const expiresAt = await holdExpiresAt(eventId, mySeatIds);

    res.json({ event_id: eventId, seat_ids: mySeatIds, expires_at: expiresAt.toISOString() });
  } catch (err) {
    console.error(err);
    res.status(503).json({ error: "Could not check your held seats right now." });
  }
});

export default router;