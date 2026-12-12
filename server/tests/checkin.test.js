import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import app from "../app.js";
import pool from "../db.js";
import { api, createEvent, createUser, holdAndBook, resetData, seatIds, startServer, stopServer } from "./helpers.js";

let server;
let baseUrl;
let admin;
let asha;
let event;

before(async () => {
  ({ server, baseUrl } = await startServer(app));
  await resetData();
  admin = await createUser(baseUrl, "Admin Person", "admin");
  asha = await createUser(baseUrl, "Asha Rao");
  event = await createEvent(baseUrl, admin.token);
});

after(async () => {
  await stopServer(server);
});

// Book a seat for Asha and return what her QR code would contain
async function bookTicket(seatIndex) {
  const ids = await seatIds(baseUrl, event.id);
  const booking = await holdAndBook(baseUrl, asha.token, event.id, [ids[seatIndex]]);
  const result = await pool.query("SELECT ticket_code FROM bookings WHERE id = $1", [booking.body.id]);
  return { booking: booking.body, qr: `SEATSURE:${result.rows[0].ticket_code}` };
}

function scan(code, token = admin.token, eventId = event.id) {
  return api(baseUrl, "POST", "/api/checkin", { token, body: { event_id: eventId, code } });
}

describe("Checking tickets at the gate", () => {
  it("lets a ticket in once, then says it was already used", async () => {
    const { qr } = await bookTicket(0);

    const first = await scan(qr);
    const second = await scan(qr);

    assert.equal(first.body.result, "valid");
    assert.equal(second.body.result, "already_used");
  });

  it("lets exactly one gate win when five scan the same ticket at once", async () => {
    const { qr } = await bookTicket(1);

    const results = await Promise.all([1, 2, 3, 4, 5].map(() => scan(qr)));
    const outcomes = results.map((res) => res.body.result);

    assert.equal(outcomes.filter((outcome) => outcome === "valid").length, 1, `outcomes: ${outcomes}`);
    assert.equal(outcomes.filter((outcome) => outcome === "already_used").length, 4);
  });

  it("rejects a ticket for a different event", async () => {
    const { qr } = await bookTicket(2);
    const otherEvent = await createEvent(baseUrl, admin.token, { title: "Another Show" });

    const res = await scan(qr, admin.token, otherEvent.id);

    assert.equal(res.body.result, "wrong_event");
  });

  it("rejects a cancelled ticket", async () => {
    const { booking, qr } = await bookTicket(3);
    await api(baseUrl, "PATCH", `/api/bookings/${booking.id}/cancel`, { token: asha.token });

    const res = await scan(qr);

    assert.equal(res.body.result, "cancelled");
  });

  it("rejects codes that aren't SeatSure tickets", async () => {
    const random = await scan("https://example.com");
    const unknown = await scan(`SEATSURE:${"0".repeat(32)}`);

    assert.equal(random.body.result, "invalid");
    assert.equal(unknown.body.result, "invalid");
  });

  it("only lets admins scan tickets", async () => {
    const { qr } = await bookTicket(4);

    const res = await scan(qr, asha.token);

    assert.equal(res.status, 403);
  });

  it("does not allow cancelling a ticket after it was used at the entrance", async () => {
    const { booking, qr } = await bookTicket(5);
    await scan(qr);

    const res = await api(baseUrl, "PATCH", `/api/bookings/${booking.id}/cancel`, { token: asha.token });

    assert.equal(res.status, 400);
  });
});