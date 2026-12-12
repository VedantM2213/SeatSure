import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import app from "../app.js";
import pool from "../db.js";
import { api, createEvent, createUser, daysFromNow, resetData, startServer, stopServer } from "./helpers.js";

let server;
let baseUrl;

before(async () => {
  ({ server, baseUrl } = await startServer(app));
  await resetData();
  const admin = await createUser(baseUrl, "Admin Person", "admin");

  await createEvent(baseUrl, admin.token, { title: "Jazz Night", category: "music", event_date: daysFromNow(3), tiers: [{ name: "Standard", price: 499, color: "silver", rows: 1 }] });
  await createEvent(baseUrl, admin.token, { title: "Stand-up Special", category: "comedy", event_date: daysFromNow(5), tiers: [{ name: "Standard", price: 299, color: "silver", rows: 1 }] });
  await createEvent(baseUrl, admin.token, { title: "Rock Arena", category: "music", event_date: daysFromNow(60), tiers: [{ name: "Standard", price: 2499, color: "silver", rows: 1 }] });
  // A past event (the API won't create one, so it goes straight into the database)
  await pool.query("INSERT INTO events (title, venue, event_date, price, category) VALUES ('Old Show', 'Somewhere', $1, 0, 'music')", [daysFromNow(-10)]);
});

after(async () => {
  await stopServer(server);
});

async function titles(query) {
  const res = await api(baseUrl, "GET", `/api/events?${query}`);
  assert.equal(res.status, 200);
  return res.body.map((event) => event.title);
}

describe("Finding events", () => {
  it("hides past events when asked for upcoming ones", async () => {
    assert.deepEqual(await titles("when=upcoming"), ["Jazz Night", "Stand-up Special", "Rock Arena"]);
  });

  it("filters by category", async () => {
    assert.deepEqual(await titles("when=upcoming&category=music"), ["Jazz Night", "Rock Arena"]);
  });

  it("filters by maximum price", async () => {
    assert.deepEqual(await titles("when=upcoming&max_price=500"), ["Jazz Night", "Stand-up Special"]);
  });

  it("filters to the next 30 days", async () => {
    assert.deepEqual(await titles("when=month"), ["Jazz Night", "Stand-up Special"]);
  });

  it("sorts by price", async () => {
    assert.deepEqual(await titles("when=upcoming&sort=price"), ["Stand-up Special", "Jazz Night", "Rock Arena"]);
  });

  it("searches titles, treating % as a normal character", async () => {
    assert.deepEqual(await titles("q=jazz"), ["Jazz Night"]);
    assert.deepEqual(await titles("q=%25"), []);
  });

  it("includes seat counts for every event", async () => {
    const res = await api(baseUrl, "GET", "/api/events?when=upcoming");
    assert.equal(res.body[0].total_seats, 5);
    assert.equal(res.body[0].seats_left, 5);
  });

  it("rejects sort values that aren't on the allowed list (like SQL injection attempts)", async () => {
    const res = await api(baseUrl, "GET", `/api/events?sort=${encodeURIComponent("title; DROP TABLE events")}`);
    const stillThere = await api(baseUrl, "GET", "/api/events");

    assert.equal(res.status, 400);
    assert.equal(stillThere.status, 200);
  });

  it("treats a SQL-looking search as plain text", async () => {
    assert.deepEqual(await titles(`q=${encodeURIComponent("'; DROP TABLE events; --")}`), []);
    assert.equal((await titles("when=upcoming")).length, 3);
  });
});