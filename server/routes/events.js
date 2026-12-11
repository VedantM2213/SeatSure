import express from "express";
import pool from "../db.js";
import { requireAuth, requireAdmin } from "../middleware/auth.js";
import { getHolders } from "../holds.js";

const router = express.Router();

const CATEGORIES = ["music", "comedy", "theatre", "sports", "talks", "other"];
const TIER_COLORS = ["gold", "silver", "balcony"];

// Checks the tiers sent by the admin.
// Returns { error } if something is wrong, or { tiers } if everything is fine.
function checkTiers(tiers) {
  if (!Array.isArray(tiers) || tiers.length < 1 || tiers.length > 4) {
    return { error: "Add between 1 and 4 ticket tiers" };
  }

  const names = new Set();
  let totalRows = 0;

  for (const tier of tiers) {
    const name = typeof tier.name === "string" ? tier.name.trim() : "";

    if (name.length < 1 || name.length > 40) {
      return { error: "Every tier needs a name of up to 40 characters" };
    }
    if (names.has(name.toLowerCase())) {
      return { error: `Two tiers are both called "${name}"` };
    }
    if (!Number.isInteger(tier.price) || tier.price < 0 || tier.price > 100000) {
      return { error: `The price for "${name}" must be a whole number from 0 to 100000` };
    }
    if (!TIER_COLORS.includes(tier.color)) {
      return { error: `The colour for "${name}" must be gold, silver or balcony` };
    }
    if (!Number.isInteger(tier.rows) || tier.rows < 1) {
      return { error: `"${name}" needs at least 1 row` };
    }

    names.add(name.toLowerCase());
    totalRows += tier.rows;
  }

  if (totalRows > 26) {
    return { error: "All tiers together can have at most 26 rows" };
  }

  return { tiers: tiers.map((tier) => ({ ...tier, name: tier.name.trim() })) };
}
// Today's date in India, like "2026-12-11" (the server itself may run on UTC)
function indiaToday() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

// "2026-12-11" + 3 days → "2026-12-14"
function addDays(dateString, days) {
  const date = new Date(dateString + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

// The date range for each "when" filter: [from, to] (to = null means no end)
function dateRange(when) {
  const today = indiaToday();

  if (when === "today") return [today, today];
  if (when === "month") return [today, addDays(today, 30)];
  if (when === "weekend") {
    const weekday = new Date(today + "T00:00:00Z").getUTCDay(); // 0 = Sunday, 1 = Monday ... 6 = Saturday
    if (weekday === 0) return [today, today]; // it's Sunday: only today is left
    const saturday = addDays(today, 6 - weekday);
    return [saturday, addDays(saturday, 1)];
  }
  if (when === "upcoming") return [today, null];
  return null; // no date filter
}

// The allowed ways to sort (ORDER BY can't use $1, so we only ever pick from this list)
const SORTS = {
  date: "event_date, start_time",
  price: "price, event_date",
  popular: "(total_seats - seats_left)::float / GREATEST(total_seats, 1) DESC, event_date",
};

const WHENS = ["upcoming", "today", "weekend", "month"];

// GET /api/events : all events, or filtered:
//   ?q=jazz  &category=music  &when=weekend  &max_price=1000  &sort=price  &limit=12
router.get("/", async (req, res) => {
  const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
  const { category, when, sort = "date" } = req.query;
  const maxPrice = req.query.max_price === undefined ? null : Number(req.query.max_price);
  const limit = req.query.limit === undefined ? 100 : Number(req.query.limit);

  // 1. Check every filter before touching the database
  if (q.length > 100) {
    return res.status(400).json({ error: "Search text is too long" });
  }
  if (category !== undefined && !CATEGORIES.includes(category)) {
    return res.status(400).json({ error: `Category must be one of: ${CATEGORIES.join(", ")}` });
  }
  if (when !== undefined && !WHENS.includes(when)) {
    return res.status(400).json({ error: `When must be one of: ${WHENS.join(", ")}` });
  }
  if (maxPrice !== null && (!Number.isInteger(maxPrice) || maxPrice < 0)) {
    return res.status(400).json({ error: "max_price must be a whole number" });
  }
  if (!Object.hasOwn(SORTS, sort)) {
    return res.status(400).json({ error: `Sort must be one of: ${Object.keys(SORTS).join(", ")}` });
  }
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    return res.status(400).json({ error: "limit must be a whole number from 1 to 100" });
  }

  // 2. Build the WHERE part one filter at a time.
  //    The values go in `params`; the SQL only ever contains $1, $2, ... placeholders.
  const conditions = [];
  const params = [];

  if (q) {
    // Escape \ % _ so they're searched as normal characters
    params.push("%" + q.replace(/[\\%_]/g, "\\$&") + "%");
    conditions.push(`(title ILIKE $${params.length} OR venue ILIKE $${params.length})`);
  }

  if (category) {
    params.push(category);
    conditions.push(`category = $${params.length}`);
  }

  const range = dateRange(when);
  if (range) {
    params.push(range[0]);
    conditions.push(`event_date >= $${params.length}`);
    if (range[1]) {
      params.push(range[1]);
      conditions.push(`event_date <= $${params.length}`);
    }
  }

  if (maxPrice !== null) {
    params.push(maxPrice);
    conditions.push(`price <= $${params.length}`);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  params.push(limit);

  try {
    // The inner query adds seat counts to every event; the outer one filters, sorts and limits
    const result = await pool.query(
      `SELECT * FROM (
         SELECT e.*,
                COUNT(s.id)::int AS total_seats,
                COUNT(s.id) FILTER (WHERE s.booking_id IS NULL)::int AS seats_left
         FROM events e
         LEFT JOIN seats s ON s.event_id = e.id
         GROUP BY e.id
       ) AS events_with_seats
       ${where}
       ORDER BY ${SORTS[sort]}
       LIMIT $${params.length}`,
      params
    );

    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Something went wrong" });
  }
});

// GET /api/events/:id : get one event
router.get("/:id", async (req, res) => {
  const id = Number(req.params.id);

  if (!Number.isInteger(id)) {
    return res.status(400).json({ error: "Event id must be a number" });
  }

  try {
    const result = await pool.query("SELECT * FROM events WHERE id = $1", [id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Event not found" });
    }

    // The event's ticket tiers, with how many seats each has left
    const tiersResult = await pool.query(
      `SELECT t.id, t.name, t.price, t.color,
              COUNT(s.id)::int AS total_seats,
              COUNT(s.id) FILTER (WHERE s.booking_id IS NULL)::int AS seats_left
       FROM ticket_tiers t
       LEFT JOIN seats s ON s.tier_id = t.id
       WHERE t.event_id = $1
       GROUP BY t.id
       ORDER BY t.price DESC`,
      [id]
    );

    res.json({ ...result.rows[0], tiers: tiersResult.rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Something went wrong" });
  }
});

// POST /api/events : create an event, its ticket tiers and its seats (admin only)
router.post("/", requireAuth, requireAdmin, async (req, res) => {
  const {
    title,
    venue,
    event_date,
    start_time = "19:00",
    category = "other",
    description = "",
    seats_per_row,
    price,
    rows,
  } = req.body;

  if (!title || !venue || !event_date || !seats_per_row) {
    return res.status(400).json({ error: "title, venue, event_date and seats_per_row are required" });
  }

  if (!CATEGORIES.includes(category)) {
    return res.status(400).json({ error: `Category must be one of: ${CATEGORIES.join(", ")}` });
  }

  if (!/^\d{2}:\d{2}$/.test(start_time)) {
    return res.status(400).json({ error: "Start time must look like 19:30" });
  }

  if (typeof description !== "string" || description.length > 2000) {
    return res.status(400).json({ error: "Description must be text of up to 2000 characters" });
  }

  if (!Number.isInteger(seats_per_row) || seats_per_row < 1 || seats_per_row > 30) {
    return res.status(400).json({ error: "Seats per row must be a whole number from 1 to 30" });
  }

  // Old style (one price for everything) still works: turn it into one "Standard" tier
  const tiersInput = req.body.tiers ?? [{ name: "Standard", price, color: "silver", rows }];

  const checked = checkTiers(tiersInput);
  if (checked.error) {
    return res.status(400).json({ error: checked.error });
  }
  const tiers = checked.tiers;

  // The event's "from" price is its cheapest tier
  const fromPrice = Math.min(...tiers.map((tier) => tier.price));
  const totalRows = tiers.reduce((sum, tier) => sum + tier.rows, 0);

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const eventResult = await client.query(
      `INSERT INTO events (title, venue, event_date, price, start_time, category, description)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [title, venue, event_date, fromPrice, start_time, category, description]
    );
    const event = eventResult.rows[0];

    // Tiers fill the rows from the front: first tier gets rows A, B..., the next tier the rows after
    let firstRow = 1;

    for (const tier of tiers) {
      const tierResult = await client.query(
        "INSERT INTO ticket_tiers (event_id, name, price, color) VALUES ($1, $2, $3, $4) RETURNING id",
        [event.id, tier.name, tier.price, tier.color]
      );
      const tierId = tierResult.rows[0].id;
      const lastRow = firstRow + tier.rows - 1;

      await client.query(
        `INSERT INTO seats (event_id, row_label, seat_number, tier_id)
         SELECT $1, chr(64 + r), n, $2
         FROM generate_series($3::int, $4::int) AS r,
              generate_series(1, $5::int) AS n`,
        [event.id, tierId, firstRow, lastRow, seats_per_row]
      );

      firstRow = lastRow + 1;
    }

    await client.query("COMMIT");

    res.status(201).json({ ...event, total_seats: totalRows * seats_per_row });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error(err);
    res.status(500).json({ error: "Something went wrong" });
  } finally {
    client.release();
  }
});

// DELETE /api/events/:id : delete an event
router.delete("/:id", requireAuth, requireAdmin, async (req, res) => {
  const id = Number(req.params.id);

  if (!Number.isInteger(id)) {
    return res.status(400).json({ error: "Event id must be a number" });
  }

  try {
    const result = await pool.query("DELETE FROM events WHERE id = $1", [id]);

    if (result.rowCount === 0) {
      return res.status(404).json({ error: "Event not found" });
    }

    res.json({ message: "Event deleted" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Something went wrong" });
  }
});

// GET /api/events/:id/seats : the seat map for one event (public)
router.get("/:id/seats", async (req,res) => {
    const id = Number(req.params.id);

    if(!Number.isInteger(id)){
        return res.status(400).json({error:"Event id must be a number "});
    }

    try{
        const result = await pool.query(
            `SELECT id, row_label, seat_number, tier_id, booking_id IS NOT NULL AS is_booked
            FROM seats
            WHERE event_id = $1
            ORDER BY row_label, seat_number`,
            [id]
        );

        // Ask Redis which seats are on hold right now.
        // If Redis is down, still show the map (just without holds).
        let holders = [];
        try {
            holders = await getHolders(id, result.rows.map((seat) => seat.id));
        } catch (err) {
            console.error("Could not read holds:", err.message);
        }

        const seats = result.rows.map((seat, index) => ({
            ...seat,
            is_held: !seat.is_booked && Boolean(holders[index]),
        }));

        res.json(seats);
    }catch(err){
        console.error(err);
        res.status(500).json({error:"Something went wrong"});
    }
});

export default router;