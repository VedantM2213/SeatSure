import express from "express";
import pool from "../db.js";
import { requireAuth, requireAdmin } from "../middleware/auth.js";

const router = express.Router();

// GET /api/events : get all events, or search with ?q=jazz
router.get("/", async (req, res) => {
  const q = typeof req.query.q === "string" ? req.query.q.trim() : "";

  if (q.length > 100) {
    return res.status(400).json({ error: "Search text is too long" });
  }

  try {
    let result;

    if (q) {
      // Escape \ % _ so they're searched as normal characters
      const pattern = "%" + q.replace(/[\\%_]/g, "\\$&") + "%";

      result = await pool.query(
        `SELECT * FROM events
         WHERE title ILIKE $1 OR venue ILIKE $1
         ORDER BY event_date`,
        [pattern]
      );
    } else {
      result = await pool.query("SELECT * FROM events ORDER BY event_date");
    }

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

    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Something went wrong" });
  }
});

// POST /api/events : create an event and its seats (admin only)
router.post("/", requireAuth, requireAdmin, async (req, res) => {
  const { title, venue, event_date, price, rows, seats_per_row } = req.body;

  if (!title || !venue || !event_date || price === undefined || !rows || !seats_per_row) {
    return res.status(400).json({ error: "title, venue, event_date, price, rows and seats_per_row are required" });
  }

  if(!Number.isInteger(rows) || rows<1 || rows>26){
    return res.status(400).json({error:"Rows must be a whole number from 1 to 26"});
  }

  if(!Number.isInteger(seats_per_row) || seats_per_row < 1 || seats_per_row > 30){
    return res.status(400).json({error:"Seats per row must be a whole number from 1 to 30"});
  }

  const client = await pool.connect();

  try {

    await client.query("BEGIN");

    const eventResult = await client.query(
      "INSERT INTO events (title, venue, event_date, price) VALUES ($1, $2, $3, $4) RETURNING *",
      [title, venue, event_date, price]
    );

    const event = eventResult.rows[0];

    // Every new event starts with one "Standard" tier at the given price
    const tierResult = await client.query(
      "INSERT INTO ticket_tiers (event_id, name, price) VALUES ($1, 'Standard', $2) RETURNING id",
      [event.id, price]
    );
    const tierId = tierResult.rows[0].id;

    // Create all the seats in ONE query: rows A, B, C... × seats 1, 2, 3...
    await client.query(
      `INSERT INTO seats (event_id, row_label, seat_number, tier_id)
       SELECT $1, chr(64 + r), n, $2
       FROM generate_series(1, $3::int) AS r,
            generate_series(1, $4::int) AS n`,
      [event.id, tierId, rows, seats_per_row]
    );

    await client.query("COMMIT");

    res.status(201).json({...event, total_seats: rows*seats_per_row});

    }catch(err){
        await client.query("ROLLBACK");

        if(err.code==="23514"){
            return res.status(400).json({error:"Price must be 0 or more"});
        }
        console.error(err);
        res.status(500).json({error:"Something went wrong"});
    }finally{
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
            `SELECT id, row_label, seat_number, booking_id IS NOT NULL AS is_booked
            FROM seats
            WHERE event_id = $1
            ORDER BY row_label, seat_number`,
            [id]
        );

        res.json(result.rows);
    }catch(err){
        console.error(err);
        res.status(500).json({error:"Something went wrong"});
    }
});

export default router;