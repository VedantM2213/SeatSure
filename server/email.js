import { Resend } from "resend";
import pool from "./db.js";

let resend = null;

// The Resend client, created the first time it's needed (null if no key is set)
function getResend() {
  if (!process.env.RESEND_API_KEY) return null;
  if (!resend) resend = new Resend(process.env.RESEND_API_KEY);
  return resend;
}

// ---------- Small formatting helpers (the server's own copies) ----------

// Text typed by people (event titles, names) must never be read as HTML
function escapeHtml(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function formatDate(dateString) {
  return new Date(dateString).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function formatTime(timeString) {
  const [hours, minutes] = timeString.split(":").map(Number);
  const period = hours >= 12 ? "PM" : "AM";
  const hours12 = hours % 12 === 0 ? 12 : hours % 12;
  return `${hours12}:${String(minutes).padStart(2, "0")} ${period}`;
}

function formatPrice(price) {
  return price === 0 ? "Free" : `₹${price.toLocaleString("en-IN")}`;
}

function bookingReference(ticketCode) {
  return `SS-${ticketCode.slice(0, 4)}-${ticketCode.slice(4, 8)}`.toUpperCase();
}

// ---------- Load everything an email needs about one booking ----------
async function loadBooking(bookingId) {
  const result = await pool.query(
    `SELECT b.id, b.total_amount, b.ticket_code,
            u.name AS user_name, u.email AS user_email,
            e.title, e.venue, e.event_date, e.start_time
     FROM bookings b
     JOIN users u ON u.id = b.user_id
     JOIN events e ON e.id = b.event_id
     WHERE b.id = $1`,
    [bookingId]
  );
  return result.rows[0];
}

// ---------- The shared look of every SeatSure email ----------
// Emails use tables and inline styles because many email apps ignore modern CSS.
function emailLayout({ preheader, heading, intro, rows, buttonText, buttonUrl, footer }) {
  const detailRows = rows
    .map(
      ([label, value]) => `
        <tr>
          <td style="padding:8px 0;color:#5B5F68;font-size:14px;">${escapeHtml(label)}</td>
          <td style="padding:8px 0;font-size:14px;font-weight:600;text-align:right;">${escapeHtml(value)}</td>
        </tr>`
    )
    .join("");

  return `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:0;background:#F7F6F3;font-family:Arial,Helvetica,sans-serif;color:#0E1014;">
    <span style="display:none;max-height:0;overflow:hidden;">${escapeHtml(preheader)}</span>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F7F6F3;padding:32px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#FFFFFF;border-radius:20px;overflow:hidden;">
            <tr>
              <td style="background:#D13F22;padding:28px 32px;color:#FFFFFF;">
                <div style="font-size:14px;font-weight:700;letter-spacing:1px;">SEATSURE</div>
                <div style="margin-top:18px;font-size:28px;font-weight:700;line-height:1.15;">${escapeHtml(heading)}</div>
              </td>
            </tr>
            <tr>
              <td style="padding:28px 32px;">
                <p style="margin:0 0 20px;font-size:16px;line-height:1.55;color:#33363D;">${escapeHtml(intro)}</p>
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #E6E3DD;border-bottom:1px solid #E6E3DD;">
                  ${detailRows}
                </table>
                <p style="margin:28px 0 0;">
                  <a href="${escapeHtml(buttonUrl)}" style="display:inline-block;background:#0E1014;color:#FFFFFF;text-decoration:none;font-weight:700;font-size:15px;padding:14px 24px;border-radius:12px;">${escapeHtml(buttonText)}</a>
                </p>
                <p style="margin:24px 0 0;font-size:13px;line-height:1.5;color:#5B5F68;">${escapeHtml(footer)}</p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

// ---------- Send an email (never throws: emails must not break bookings) ----------
async function send({ to, subject, html, text, idempotencyKey }) {
  const client = getResend();
  if (!client) {
    console.log(`Email skipped (no RESEND_API_KEY): "${subject}" to ${to}`);
    return;
  }

  const { data, error } = await client.emails.send(
    {
      from: process.env.EMAIL_FROM || "SeatSure <onboarding@resend.dev>",
      to: [to],
      subject,
      html,
      text,
    },
    { idempotencyKey }
  );

  if (error) {
    console.error(`Email failed: "${subject}" to ${to}:`, error.message);
    return;
  }

  console.log(`Email sent: "${subject}" to ${to} (id ${data.id})`);
}

// ---------- The two emails SeatSure sends ----------

export async function sendTicketEmail(bookingId, seatLabels) {
  const booking = await loadBooking(bookingId);
  const reference = bookingReference(booking.ticket_code);
  const ticketUrl = `${process.env.CLIENT_URL}/bookings/${booking.id}`;
  const firstName = booking.user_name.split(" ")[0];

  const rows = [
    ["Event", booking.title],
    ["Date", formatDate(booking.event_date)],
    ["Time", formatTime(booking.start_time)],
    ["Venue", booking.venue],
    ["Seats", seatLabels.join(", ")],
    [booking.total_amount > 0 ? "Paid" : "Total", formatPrice(booking.total_amount)],
    ["Booking", reference],
  ];

  await send({
    to: booking.user_email,
    subject: `Your tickets for ${booking.title} (${reference})`,
    idempotencyKey: `ticket-${booking.id}`,
    html: emailLayout({
      preheader: `Seats ${seatLabels.join(", ")} · ${formatDate(booking.event_date)}`,
      heading: "You’re going.",
      intro: `Hi ${firstName}, your booking is confirmed. Show the QR code on your ticket page at the entrance.`,
      rows,
      buttonText: "View your ticket",
      buttonUrl: ticketUrl,
      footer: "Need to cancel? Open My tickets on SeatSure. Paid bookings are refunded automatically.",
    }),
    text: [
      `Hi ${firstName}, your booking is confirmed.`,
      ...rows.map(([label, value]) => `${label}: ${value}`),
      `View your ticket: ${ticketUrl}`,
    ].join("\n"),
  });
}

export async function sendCancellationEmail(bookingId, freedSeats, refundedAmount) {
  const booking = await loadBooking(bookingId);
  const reference = bookingReference(booking.ticket_code);
  const firstName = booking.user_name.split(" ")[0];

  const rows = [
    ["Event", booking.title],
    ["Date", formatDate(booking.event_date)],
    ["Released seats", freedSeats.join(", ")],
    ["Refund", refundedAmount > 0 ? formatPrice(refundedAmount) : "Not applicable"],
    ["Booking", reference],
  ];

  await send({
    to: booking.user_email,
    subject: `Booking cancelled: ${booking.title} (${reference})`,
    idempotencyKey: `cancel-${booking.id}`,
    html: emailLayout({
      preheader: refundedAmount > 0 ? `${formatPrice(refundedAmount)} is on its way back to you` : "Your booking was cancelled",
      heading: "Booking cancelled.",
      intro:
        refundedAmount > 0
          ? `Hi ${firstName}, your booking is cancelled and ${formatPrice(refundedAmount)} is on its way back to you. Refunds usually take 5–7 working days.`
          : `Hi ${firstName}, your booking is cancelled and the seats have been released.`,
      rows,
      buttonText: "Find another event",
      buttonUrl: `${process.env.CLIENT_URL}/#events`,
      footer: "You're getting this email because of a booking on SeatSure.",
    }),
    text: [
      `Hi ${firstName}, your booking is cancelled.`,
      ...rows.map(([label, value]) => `${label}: ${value}`),
    ].join("\n"),
  });
}