// Books seats for a user. Must be called INSIDE a transaction (after BEGIN),
// using the same database client, so it's all-or-nothing with the caller's work.
// Returns { booking, seatLabels } on success, or { status, error } if it can't.
export async function bookSeats(client, { userId, eventId, seatIds }) {
  // 1. Lock the seats so nobody else can book them at the same moment
  const seatsResult = await client.query(
    `SELECT id, row_label, seat_number, booking_id
     FROM seats
     WHERE id = ANY($1) AND event_id = $2
     ORDER BY id
     FOR UPDATE`,
    [seatIds, eventId]
  );

  if (seatsResult.rows.length !== seatIds.length) {
    return { status: 400, error: "Some seats do not exist for this event" };
  }

  const takenSeats = seatsResult.rows.filter((seat) => seat.booking_id !== null);

  if (takenSeats.length > 0) {
    const takenLabels = takenSeats.map((seat) => seat.row_label + seat.seat_number).join(", ");
    return { status: 409, error: `Sorry, these seats were just booked: ${takenLabels}` };
  }

  // 2. Work out the total: add up each seat's own tier price
  const priceResult = await client.query(
    `SELECT COALESCE(SUM(t.price), 0)::int AS total
     FROM seats s
     JOIN ticket_tiers t ON t.id = s.tier_id
     WHERE s.id = ANY($1)`,
    [seatIds]
  );
  const total = priceResult.rows[0].total;

  // 3. Create the booking
  const bookingResult = await client.query(
    "INSERT INTO bookings (user_id, event_id, total_amount) VALUES ($1, $2, $3) RETURNING *",
    [userId, eventId, total]
  );
  const booking = bookingResult.rows[0];

  // 4. Mark the seats as booked
  await client.query("UPDATE seats SET booking_id = $1 WHERE id = ANY($2)", [booking.id, seatIds]);

  const seatLabels = seatsResult.rows.map((seat) => seat.row_label + seat.seat_number);
  return { booking, seatLabels };
}

// Works out what these seats cost (without booking them)
export async function priceOfSeats(db, eventId, seatIds) {
  const result = await db.query(
    `SELECT COUNT(*)::int AS found,
            COUNT(*) FILTER (WHERE s.booking_id IS NOT NULL)::int AS booked,
            COALESCE(SUM(t.price), 0)::int AS total
     FROM seats s
     JOIN ticket_tiers t ON t.id = s.tier_id
     WHERE s.id = ANY($1) AND s.event_id = $2`,
    [seatIds, eventId]
  );
  return result.rows[0];
}

// Checks event_id and seat_ids in a request body. Returns an error message, or null if fine.
export function checkSeatRequest(body) {
  const { event_id, seat_ids } = body;

  if (!Number.isInteger(event_id)) return "event_id must be a number";
  if (!Array.isArray(seat_ids) || seat_ids.length === 0) return "seat_ids must be a list with at least one seat";
  if (seat_ids.length > 6) return "You can book at most 6 seats at a time";
  if (!seat_ids.every((id) => Number.isInteger(id))) return "Every seat id must be a number";
  if (new Set(seat_ids).size !== seat_ids.length) return "The same seat is listed twice";
  return null;
}