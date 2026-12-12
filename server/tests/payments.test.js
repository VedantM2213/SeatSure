import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import app from "../app.js";
import pool from "../db.js";
import { setRazorpayClient } from "../payments.js";
import { api, createEvent, createUser, resetData, seatIds, startServer, stopServer } from "./helpers.js";

// A pretend Razorpay: it remembers what it was asked, and never touches the internet
const createdOrders = [];
const refunds = [];
let orderNumber = 0; // never reset, so every order id is different (like the real Razorpay)

const fakeRazorpay = {
  orders: {
    create: async (order) => {
      orderNumber += 1;
      const created = { id: `order_test_${orderNumber}`, amount: order.amount, currency: order.currency };
      createdOrders.push(created);
      return created;
    },
  },
  payments: {
    refund: async (paymentId, options) => {
      refunds.push({ paymentId, amount: options.amount });
      return { id: `rfnd_test_${refunds.length}` };
    },
  },
};

// What Razorpay's checkout would send back after a successful payment
function signedPayment(orderId, paymentId) {
  const signature = crypto
    .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");
  return { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature };
}

let server;
let baseUrl;
let admin;
let asha;
let ravi;

before(async () => {
  setRazorpayClient(fakeRazorpay);
  ({ server, baseUrl } = await startServer(app));
  await resetData();
  admin = await createUser(baseUrl, "Admin Person", "admin");
  asha = await createUser(baseUrl, "Asha Rao");
  ravi = await createUser(baseUrl, "Ravi Iyer");
});

beforeEach(() => {
  createdOrders.length = 0; // empty the lists before each test
  refunds.length = 0;
});

after(async () => {
  await stopServer(server);
});

// Make a Gold event, hold two seats as Asha, and start paying
async function startPayment(extraBody = {}) {
  const event = await createEvent(baseUrl, admin.token, {
    tiers: [{ name: "Gold", price: 599, color: "gold", rows: 1 }],
  });
  const ids = (await seatIds(baseUrl, event.id)).slice(0, 2);
  const body = { event_id: event.id, seat_ids: ids };

  await api(baseUrl, "POST", "/api/holds", { token: asha.token, body });
  const order = await api(baseUrl, "POST", "/api/payments/order", { token: asha.token, body: { ...body, ...extraBody } });
  return { event, ids, order };
}

describe("Paying for seats", () => {
  it("works out the price on the server, ignoring any price the browser sends", async () => {
    const { order } = await startPayment({ price: 1, total: 1 });

    assert.equal(order.status, 201);
    assert.equal(order.body.amount, 2 * 599 * 100); // in paise
    assert.equal(createdOrders[0].amount, 119800);
  });

  it("refuses to start a payment for seats you are not holding", async () => {
    const event = await createEvent(baseUrl, admin.token, {
      tiers: [{ name: "Gold", price: 599, color: "gold", rows: 1 }],
    });
    const [a1] = await seatIds(baseUrl, event.id);

    const res = await api(baseUrl, "POST", "/api/payments/order", {
      token: asha.token,
      body: { event_id: event.id, seat_ids: [a1] },
    });

    assert.equal(res.status, 409);
    assert.equal(createdOrders.length, 0);
  });

  it("rejects a payment with a forged signature and books nothing", async () => {
    const { order } = await startPayment();
    const forged = { ...signedPayment(order.body.order_id, "pay_1"), razorpay_signature: "0".repeat(64) };

    const res = await api(baseUrl, "POST", "/api/payments/verify", { token: asha.token, body: forged });
    const bookings = await pool.query("SELECT COUNT(*)::int AS count FROM bookings WHERE user_id = $1 AND total_amount > 0", [asha.id]);

    assert.equal(res.status, 400);
    assert.equal(bookings.rows[0].count, 0);
  });

  it("books the seats after a genuine payment, and only once if it's confirmed twice", async () => {
    const { order } = await startPayment();
    const payment = signedPayment(order.body.order_id, "pay_2");

    const first = await api(baseUrl, "POST", "/api/payments/verify", { token: asha.token, body: payment });
    const second = await api(baseUrl, "POST", "/api/payments/verify", { token: asha.token, body: payment });
    const bookings = await pool.query("SELECT COUNT(*)::int AS count FROM bookings WHERE event_id = $1", [first.body.event_id]);

    assert.equal(first.status, 201);
    assert.equal(first.body.total_amount, 1198);
    assert.equal(second.body.id, first.body.id);
    assert.equal(bookings.rows[0].count, 1);
  });

  it("does not let another user confirm your payment", async () => {
    const { order } = await startPayment();

    const res = await api(baseUrl, "POST", "/api/payments/verify", {
      token: ravi.token,
      body: signedPayment(order.body.order_id, "pay_3"),
    });

    assert.equal(res.status, 404);
  });

  it("refunds the full amount when a paid booking is cancelled", async () => {
    const { order } = await startPayment();
    const booking = await api(baseUrl, "POST", "/api/payments/verify", {
      token: asha.token,
      body: signedPayment(order.body.order_id, "pay_4"),
    });

    const cancel = await api(baseUrl, "PATCH", `/api/bookings/${booking.body.id}/cancel`, { token: asha.token });

    assert.equal(cancel.status, 200);
    assert.equal(cancel.body.refunded_amount, 1198);
    assert.deepEqual(refunds, [{ paymentId: "pay_4", amount: 119800 }]);
  });
});