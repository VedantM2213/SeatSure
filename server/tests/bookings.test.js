import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import app from "../app.js";
import { api, createEvent, createUser, holdAndBook, resetData, seatIds, startServer, stopServer } from "./helpers.js";

let server;
let baseUrl;
let admin;
let asha;
let ravi;

before(async () => {
  ({ server, baseUrl } = await startServer(app));
  await resetData();
  admin = await createUser(baseUrl, "Admin Person", "admin");
  asha = await createUser(baseUrl, "Asha Rao");
  ravi = await createUser(baseUrl, "Ravi Iyer");
});

after(async () => {
  await stopServer(server);
});

describe("Holding and booking seats", () => {
  it("lets a user hold and book free seats", async () => {
    const event = await createEvent(baseUrl, admin.token);
    const [a1, a2] = await seatIds(baseUrl, event.id);

    const res = await holdAndBook(baseUrl, asha.token, event.id, [a1, a2]);

    assert.equal(res.status, 201);
    assert.deepEqual(res.body.seats.sort(), ["A1", "A2"]);
  });

  it("refuses to book seats you are not holding", async () => {
    const event = await createEvent(baseUrl, admin.token);
    const [a1] = await seatIds(baseUrl, event.id);

    const res = await api(baseUrl, "POST", "/api/bookings", {
      token: asha.token,
      body: { event_id: event.id, seat_ids: [a1] },
    });

    assert.equal(res.status, 409);
  });

  it("does not let a second person hold a seat someone else is holding", async () => {
    const event = await createEvent(baseUrl, admin.token);
    const [a1] = await seatIds(baseUrl, event.id);
    const body = { event_id: event.id, seat_ids: [a1] };

    const first = await api(baseUrl, "POST", "/api/holds", { token: asha.token, body });
    const second = await api(baseUrl, "POST", "/api/holds", { token: ravi.token, body });

    assert.equal(first.status, 201);
    assert.equal(second.status, 409);
  });

  it("gives a seat to exactly one person when ten try at the same moment", async () => {
    const event = await createEvent(baseUrl, admin.token);
    const [a1] = await seatIds(baseUrl, event.id);
    const users = await Promise.all(
      Array.from({ length: 10 }, (_, i) => createUser(baseUrl, `Racer ${i}`))
    );

    // Fire all ten requests together, without waiting for each other
    const results = await Promise.all(
      users.map((user) =>
        api(baseUrl, "POST", "/api/holds", { token: user.token, body: { event_id: event.id, seat_ids: [a1] } })
      )
    );
    const statuses = results.map((res) => res.status);

    assert.equal(statuses.filter((status) => status === 201).length, 1, `statuses: ${statuses}`);
    assert.equal(statuses.filter((status) => status === 409).length, 9);
  });

  it("does not let anyone hold a seat that is already booked", async () => {
    const event = await createEvent(baseUrl, admin.token);
    const [a1] = await seatIds(baseUrl, event.id);
    await holdAndBook(baseUrl, asha.token, event.id, [a1]);

    const res = await api(baseUrl, "POST", "/api/holds", {
      token: ravi.token,
      body: { event_id: event.id, seat_ids: [a1] },
    });

    assert.equal(res.status, 409);
  });

  it("sends paid seats to the payment flow instead of booking them for free", async () => {
    const event = await createEvent(baseUrl, admin.token, {
      tiers: [{ name: "Gold", price: 599, color: "gold", rows: 1 }],
    });
    const [a1] = await seatIds(baseUrl, event.id);

    const res = await holdAndBook(baseUrl, asha.token, event.id, [a1]);

    assert.equal(res.status, 402);
  });
});

describe("Viewing and cancelling bookings", () => {
  it("hides your booking from other users", async () => {
    const event = await createEvent(baseUrl, admin.token);
    const [a1] = await seatIds(baseUrl, event.id);
    const booking = await holdAndBook(baseUrl, asha.token, event.id, [a1]);

    const mine = await api(baseUrl, "GET", `/api/bookings/${booking.body.id}`, { token: asha.token });
    const theirs = await api(baseUrl, "GET", `/api/bookings/${booking.body.id}`, { token: ravi.token });

    assert.equal(mine.status, 200);
    assert.equal(theirs.status, 404);
  });

  it("frees the seats when a booking is cancelled, so someone else can book them", async () => {
    const event = await createEvent(baseUrl, admin.token);
    const [a1] = await seatIds(baseUrl, event.id);
    const booking = await holdAndBook(baseUrl, asha.token, event.id, [a1]);

    const cancel = await api(baseUrl, "PATCH", `/api/bookings/${booking.body.id}/cancel`, { token: asha.token });
    const rebook = await holdAndBook(baseUrl, ravi.token, event.id, [a1]);

    assert.equal(cancel.status, 200);
    assert.deepEqual(cancel.body.freed_seats, ["A1"]);
    assert.equal(rebook.status, 201);
  });

  it("refuses to cancel the same booking twice", async () => {
    const event = await createEvent(baseUrl, admin.token);
    const [a1] = await seatIds(baseUrl, event.id);
    const booking = await holdAndBook(baseUrl, asha.token, event.id, [a1]);

    await api(baseUrl, "PATCH", `/api/bookings/${booking.body.id}/cancel`, { token: asha.token });
    const again = await api(baseUrl, "PATCH", `/api/bookings/${booking.body.id}/cancel`, { token: asha.token });

    assert.equal(again.status, 400);
  });
});