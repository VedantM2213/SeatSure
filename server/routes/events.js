import express from "express";
import pool from "../db.js";
import { requireAuth, requireAdmin } from "../middleware/auth.js";

const router = express.Router();

// GET /api/events : get all events
router.get("/", async (req, res) => {
  try {
    const result = await pool.query("SELECT * FROM events ORDER BY event_date");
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

// POST /api/events : create an event
router.post("/", requireAuth, requireAdmin, async (req, res) => {
  const { title, venue, event_date, price } = req.body;

  if (!title || !venue || !event_date || price === undefined) {
    return res.status(400).json({ error: "title, venue, event_date and price are required" });
  }

  try {
    const result = await pool.query(
      "INSERT INTO events (title, venue, event_date, price) VALUES ($1, $2, $3, $4) RETURNING *",
      [title, venue, event_date, price]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    if (err.code === "23514") {
      return res.status(400).json({ error: "Price must be 0 or more" });
    }
    console.error(err);
    res.status(500).json({ error: "Something went wrong" });
  }
});

// DELETE /api/events/:id : delete an event
router.delete("/:id", requireAuth, requireAuth, async (req, res) => {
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

export default router;