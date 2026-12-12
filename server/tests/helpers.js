// Shared tools for every test file
import Redis from "ioredis";
import pool from "../db.js";
import redis from "../redis.js";

// Start the app on a random free port (0 = "any free port") and return its address
export async function startServer(app) {
  const server = await new Promise((resolve) => {
    const started = app.listen(0, () => resolve(started));
  });
  return { server, baseUrl: `http://localhost:${server.address().port}` };
}

// Stop everything so the test process can finish
export async function stopServer(server) {
  await new Promise((resolve) => server.close(resolve));
  await pool.end();
  redis.disconnect();
}

// Call the API: api(baseUrl, "POST", "/api/holds", { token, body }) → { status, body }
export async function api(baseUrl, method, path, { token, body } = {}) {
  const headers = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(baseUrl + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

// Empty every table and this test run's Redis keys, so each test file starts clean
export async function resetData() {
  await pool.query(
    "TRUNCATE users, events, seats, bookings, ticket_tiers, payments RESTART IDENTITY CASCADE"
  );

  // A second Redis connection without the key prefix, to find and delete our test keys
  const cleaner = new Redis(process.env.REDIS_URL);
  const keys = await cleaner.keys(`${process.env.REDIS_PREFIX}:*`);
  if (keys.length > 0) await cleaner.del(...keys);
  cleaner.disconnect();
}

// Sign up and log in a user (role "admin" makes them an admin). Returns { id, token }.
export async function createUser(baseUrl, name, role = "user") {
  const email = `${name.toLowerCase().replace(/\s+/g, ".")}@example.com`;
  const password = "test-password-123";

  const signup = await api(baseUrl, "POST", "/api/auth/signup", { body: { name, email, password } });
  if (role === "admin") {
    await pool.query("UPDATE users SET role = 'admin' WHERE id = $1", [signup.body.id]);
  }

  const login = await api(baseUrl, "POST", "/api/auth/login", { body: { email, password } });
  return { id: signup.body.id, token: login.body.token };
}

// A date this many days from today, like "2027-01-15"
export function daysFromNow(days) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

// Create an event as an admin. Pass only what you want to change from these defaults.
export async function createEvent(baseUrl, adminToken, changes = {}) {
  const event = {
    title: "Test Concert",
    venue: "Test Hall, Mumbai",
    event_date: daysFromNow(10),
    start_time: "19:00",
    category: "music",
    seats_per_row: 5,
    tiers: [{ name: "Standard", price: 0, color: "silver", rows: 2 }],
    ...changes,
  };

  const res = await api(baseUrl, "POST", "/api/events", { token: adminToken, body: event });
  if (res.status !== 201) throw new Error(`Could not create event: ${JSON.stringify(res.body)}`);
  return res.body;
}

// The ids of an event's seats, in order (A1, A2, ...)
export async function seatIds(baseUrl, eventId) {
  const res = await api(baseUrl, "GET", `/api/events/${eventId}/seats`);
  return res.body.map((seat) => seat.id);
}

// Hold the seats, then book them (free events). Returns the booking response.
export async function holdAndBook(baseUrl, token, eventId, ids) {
  await api(baseUrl, "POST", "/api/holds", { token, body: { event_id: eventId, seat_ids: ids } });
  return api(baseUrl, "POST", "/api/bookings", { token, body: { event_id: eventId, seat_ids: ids } });
}