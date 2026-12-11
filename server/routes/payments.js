import express from "express";
import pool from "../db.js";
import { requireAuth } from "../middleware/auth.js";
import { getHolders, releaseSeats } from "../holds.js";
import { bookSeats, checkSeatRequest, priceOfSeats } from "../bookSeats.js";
import { getRazorpay, isGenuinePayment } from "../payments.js";
import { sendTicketEmail } from "../email.js";
import { notifySalesChanged, notifySeatsChanged } from "../realtime.js";

const router = express.Router();

// POST /api/payments/order : start paying for seats you are holding
router.post("/order", requireAuth, async (req, res) => {
  const problem = checkSeatRequest(req.body);
  if (problem) {
    return res.status(400).json({ error: problem });
  }

  const razorpay = getRazorpay();
  if (!razorpay) {
    return res.status(503).json({ error: "Payments are not set up yet." });
  }

  const { event_id, seat_ids } = req.body;
  const userId = req.user.userId;

  try {
    // 1. You can only pay for seats you are holding
    const holders = await getHolders(event_id, seat_ids);
    if (!holders.every((holder) => holder === String(userId))) {
      return res.status(409).json({ error: "Your hold on these seats has ended. Please pick your seats again." });
    }

    // 2. The server works out the price. Never trust a price sent by the browser.
    const price = await priceOfSeats(pool, event_id, seat_ids);

    if (price.found !== seat_ids.length) {
      return res.status(400).json({ error: "Some seats do not exist for this event" });
    }
    if (price.booked > 0) {
      return res.status(409).json({ error: "Some of these seats were just booked. Please pick again." });
    }
    if (price.total === 0) {
      return res.status(400).json({ error: "These seats are free, so no payment is needed." });
    }

    // 3. Ask Razorpay for an order. Razorpay counts money in paise: ₹1 = 100 paise.
    const order = await razorpay.orders.create({
      amount: price.total * 100,
      currency: "INR",
      receipt: `seatsure_${userId}_${Date.now()}`,
      notes: { event_id: String(event_id), user_id: String(userId) },
    });

    // 4. Remember what this order is for
    await pool.query(
      `INSERT INTO payments (razorpay_order_id, user_id, event_id, seat_ids, amount)
       VALUES ($1, $2, $3, $4, $5)`,
      [order.id, userId, event_id, seat_ids, price.total]
    );

    // The key ID is public (it identifies your account). The key SECRET never leaves the server.
    res.status(201).json({
      order_id: order.id,
      amount: order.amount,
      currency: order.currency,
      key_id: process.env.RAZORPAY_KEY_ID,
    });
  } catch (err) {
    console.error(err);
    res.status(502).json({ error: "Could not start the payment. Please try again." });
  }
});

// POST /api/payments/verify : Razorpay says the payment worked. Check it, then book.
router.post("/verify", requireAuth, async (req, res) => {
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;

  if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
    return res.status(400).json({ error: "Missing payment details" });
  }

  // 1. Is this really from Razorpay? Only someone with our secret key can make this signature.
  if (!isGenuinePayment(razorpay_order_id, razorpay_payment_id, razorpay_signature)) {
    return res.status(400).json({ error: "This payment could not be verified." });
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // 2. Find our record of this order, and lock it so it's only processed once
    const paymentResult = await client.query(
      "SELECT * FROM payments WHERE razorpay_order_id = $1 AND user_id = $2 FOR UPDATE",
      [razorpay_order_id, req.user.userId]
    );
    const payment = paymentResult.rows[0];

    if (!payment) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Payment not found" });
    }

    // 3. Already done (e.g. the browser sent this twice)? Return the same booking again.
    if (payment.status === "paid") {
      const existing = await client.query("SELECT * FROM bookings WHERE id = $1", [payment.booking_id]);
      const seats = await client.query("SELECT row_label, seat_number FROM seats WHERE booking_id = $1", [payment.booking_id]);
      await client.query("ROLLBACK");
      return res.json({
        ...existing.rows[0],
        seats: seats.rows.map((seat) => seat.row_label + seat.seat_number),
      });
    }

    // 4. Book the seats
    const result = await bookSeats(client, {
      userId: req.user.userId,
      eventId: payment.event_id,
      seatIds: payment.seat_ids,
    });

    // 5. Paid, but the seats were taken (very rare: the hold ran out). Give the money back.
    if (result.error) {
      await client.query("ROLLBACK");

      let refunded = false;
      try {
        await getRazorpay().payments.refund(razorpay_payment_id, { amount: payment.amount * 100 });
        await pool.query(
          "UPDATE payments SET status = 'refunded', razorpay_payment_id = $1 WHERE id = $2",
          [razorpay_payment_id, payment.id]
        );
        refunded = true;
      } catch (refundErr) {
        console.error("REFUND FAILED, refund manually:", razorpay_payment_id, refundErr);
      }

      releaseSeats(payment.event_id, payment.seat_ids, req.user.userId).catch(() => {});
      notifySeatsChanged(payment.event_id);
      notifySalesChanged();

      return res.status(409).json({
        error: refunded
          ? `${result.error}. Your payment has been refunded.`
          : `${result.error}. We'll refund your payment shortly.`,
      });
    }

    // 6. Mark the payment as paid and link it to the booking
    await client.query(
      "UPDATE payments SET status = 'paid', razorpay_payment_id = $1, booking_id = $2 WHERE id = $3",
      [razorpay_payment_id, result.booking.id, payment.id]
    );

    await client.query("COMMIT");

    releaseSeats(payment.event_id, payment.seat_ids, req.user.userId).catch((err) => {
      console.error("Could not release holds after payment:", err.message);
    });
    notifySeatsChanged(payment.event_id);

    // Email the ticket in the background: the user doesn't wait for it, and a failure can't undo the booking
    sendTicketEmail(result.booking.id, result.seatLabels).catch((err) => {
      console.error("Could not send ticket email:", err.message);
    });

    res.status(201).json({ ...result.booking, seats: result.seatLabels });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error(err);
    res.status(500).json({ error: "Something went wrong. If you were charged, it will be refunded." });
  } finally {
    client.release();
  }
});

export default router;