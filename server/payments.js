import crypto from "node:crypto";
import Razorpay from "razorpay";

let razorpay = null;

// The Razorpay client, created the first time it's needed.
// Returns null if the keys aren't set, so the rest of the site keeps working.
export function getRazorpay() {
  if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) {
    return null;
  }

  if (!razorpay) {
    razorpay = new Razorpay({
      key_id: process.env.RAZORPAY_KEY_ID,
      key_secret: process.env.RAZORPAY_KEY_SECRET,
    });
  }

  return razorpay;
}

// Tests hand in a pretend Razorpay here, so no real network call or money is involved
export function setRazorpayClient(client) {
  razorpay = client;
}

// Did this payment really come from Razorpay?
// Razorpay signs "order_id|payment_id" with our secret key. We do the same and compare.
export function isGenuinePayment(orderId, paymentId, signature) {
  const expected = crypto
    .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");

  const expectedBuffer = Buffer.from(expected);
  const signatureBuffer = Buffer.from(String(signature));

  return (
    expectedBuffer.length === signatureBuffer.length &&
    crypto.timingSafeEqual(expectedBuffer, signatureBuffer)
  );
}