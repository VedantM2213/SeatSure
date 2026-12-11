"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import Button from "@/components/Button";
import { API_URL } from "@/lib/api";
import { getToken } from "@/lib/auth";
import { formatDate, formatPrice, formatTime } from "@/lib/format";
import { useAuth } from "@/context/AuthContext";

// "6a732d174bee..." → "SS-6A73-2D17": short and easy to read out at the gate
function bookingReference(ticketCode) {
  return `SS-${ticketCode.slice(0, 4)}-${ticketCode.slice(4, 8)}`.toUpperCase();
}

// A Google Calendar link with the event filled in (we assume a 3-hour show)
function calendarLink(booking) {
  const day = booking.event_date.slice(0, 10).replaceAll("-", "");
  const [hours, minutes] = booking.start_time.split(":").map(Number);
  const pad = (n) => String(n).padStart(2, "0");
  const start = `${day}T${pad(hours)}${pad(minutes)}00`;
  const end = `${day}T${pad(Math.min(hours + 3, 23))}${pad(minutes)}00`;

  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: booking.title,
    dates: `${start}/${end}`,
    ctz: "Asia/Kolkata",
    location: booking.venue,
    details: `SeatSure booking ${bookingReference(booking.ticket_code)}`,
  });

  return `https://calendar.google.com/calendar/render?${params}`;
}

export default function TicketView({ bookingId }) {
  const { user, ready, logout } = useAuth();

  const [booking, setBooking] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!ready) return;

    if (!user) {
      setLoading(false);
      return;
    }

    async function loadBooking() {
      try {
        const res = await fetch(`${API_URL}/api/bookings/${bookingId}`, {
          headers: { Authorization: `Bearer ${getToken()}` },
        });

        if (res.status === 401) {
          logout();
          return;
        }
        if (res.status === 404) {
          setError("We couldn't find this booking.");
          return;
        }
        if (!res.ok) throw new Error("Bad response");

        setBooking(await res.json());
      } catch (err) {
        setError("Could not load your ticket. Please try again.");
      } finally {
        setLoading(false);
      }
    }

    loadBooking();
  }, [ready, user, bookingId]);

  // ---------- Loading, logged out, errors ----------
  if (!ready || loading) {
    return (
      <div className="mx-auto grid max-w-6xl items-center gap-12 px-6 py-14 lg:grid-cols-2">
        <div className="h-72 animate-pulse rounded-3xl bg-line" />
        <div className="mx-auto h-[560px] w-full max-w-[420px] animate-pulse rounded-[28px] bg-line" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-md px-6 py-20 text-center">
        <h1 className="text-3xl font-bold">Log in to see your ticket</h1>
        <Button href="/login" size="lg" className="mt-8">
          Log in
        </Button>
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-md px-6 py-20 text-center">
        <h1 className="text-3xl font-bold">{error}</h1>
        <Button href="/my-bookings" size="lg" className="mt-8">
          Go to My tickets
        </Button>
      </div>
    );
  }

  const cancelled = booking.status === "cancelled";
  const reference = bookingReference(booking.ticket_code);
  const seatLabels = booking.seats.map((seat) => seat.row_label + seat.seat_number);
  const tierNames = [...new Set(booking.seats.map((seat) => seat.tier))].join(" + ");

  // ---------- The ticket ----------
  return (
    <div className="mx-auto grid max-w-6xl items-center gap-12 px-6 py-14 lg:grid-cols-2">
      {/* Left: the message and actions */}
      <div>
        {cancelled ? (
          <span className="inline-block rounded-full bg-line px-3 py-1.5 text-sm font-semibold text-ink-soft">Cancelled</span>
        ) : (
          <span aria-hidden="true" className="flex h-16 w-16 items-center justify-center rounded-full bg-success">
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2.6">
              <path d="m5 12 5 5 9-10" />
            </svg>
          </span>
        )}

        <h1 className="mt-6 text-5xl font-bold leading-none sm:text-6xl">{cancelled ? "Booking cancelled." : "You’re going."}</h1>

        <p className="mt-5 max-w-md text-lg leading-relaxed text-ink-soft">
          {cancelled
            ? "These seats have been released. This ticket can no longer be used."
            : `Booking ${reference} is confirmed. Show the QR code at the entrance.`}
        </p>

        {!cancelled && (
          <div className="mt-8 flex flex-wrap gap-3">
            <Button href={calendarLink(booking)} target="_blank" rel="noopener noreferrer" variant="dark" size="lg">
              Add to Google Calendar
            </Button>
            <Button variant="outline" size="lg" onClick={() => window.print()}>
              Print ticket
            </Button>
          </div>
        )}

        <dl className="mt-10 grid max-w-md gap-3 text-[15px]">
          <div className="flex justify-between gap-4 border-b border-line pb-3">
            <dt className="text-ink-soft">{booking.payment ? "Paid" : "Total"}</dt>
            <dd className="font-semibold">{formatPrice(booking.total_amount)}</dd>
          </div>
          {booking.payment && (
            <div className="flex justify-between gap-4 border-b border-line pb-3">
              <dt className="text-ink-soft">Payment ID</dt>
              <dd className="font-mono text-sm">{booking.payment.razorpay_payment_id}</dd>
            </div>
          )}
          <div className="flex justify-between gap-4">
            <dt className="text-ink-soft">Booked on</dt>
            <dd className="font-semibold">{new Date(booking.created_at).toLocaleDateString("en-IN")}</dd>
          </div>
        </dl>

        <Link href="/my-bookings" className="mt-8 inline-block font-semibold text-brand hover:text-brand-dark">
          ← All my tickets
        </Link>
      </div>

      {/* Right: the ticket itself */}
      <div className={`order-first mx-auto w-full max-w-[420px] drop-shadow-2xl lg:order-none ${cancelled ? "opacity-50 grayscale" : ""}`}>
        <div className="relative overflow-hidden rounded-t-[28px] bg-brand p-7 text-white">
          <div aria-hidden="true" className="absolute -right-12 -top-12 h-44 w-44 rounded-full bg-black/25" />
          <p className="relative text-[13px] font-bold tracking-[0.12em]">
            ADMIT {booking.seats.length || "—"}
            {tierNames && ` · ${tierNames.toUpperCase()}`}
          </p>
          <p className="relative mt-10 line-clamp-2 font-display text-4xl font-bold leading-[0.98] tracking-tight">
            {booking.title}
          </p>
        </div>

        <dl className="grid grid-cols-3 gap-4 bg-white px-7 py-6">
          <TicketDetail label="Date" value={formatDate(booking.event_date)} wide />
          <TicketDetail label="Time" value={formatTime(booking.start_time)} />
          <TicketDetail label="Venue" value={booking.venue} wide />
          <TicketDetail label="Seats" value={seatLabels.join(", ") || "—"} />
        </dl>

        {/* The tear-off line */}
        <div className="relative h-6 bg-white" aria-hidden="true">
          <div className="absolute -left-3 top-0 h-6 w-6 rounded-full bg-ground" />
          <div className="absolute -right-3 top-0 h-6 w-6 rounded-full bg-ground" />
          <div className="absolute inset-x-6 top-[11px] border-t-2 border-dashed border-line" />
        </div>

        <div className="flex items-center gap-5 rounded-b-[28px] bg-white px-7 pb-7 pt-4">
          <QRCodeSVG
            value={`SEATSURE:${booking.ticket_code}`}
            size={112}
            marginSize={0}
            title={`Ticket QR code for booking ${reference}`}
            className="shrink-0"
          />
          <div className="text-sm leading-relaxed text-ink-soft">
            {cancelled
              ? "This ticket was cancelled."
              : booking.checked_in_at
                ? `Checked in at ${new Date(booking.checked_in_at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}. Enjoy the show!`
                : "Show this at the entrance. Turn your screen brightness up."}
            <p className="mt-2 font-display text-base font-bold text-ink">{reference}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

// One label + value on the ticket
function TicketDetail({ label, value, wide = false }) {
  return (
    <div className={wide ? "col-span-2" : ""}>
      <dt className="text-xs font-semibold tracking-wide text-muted">{label.toUpperCase()}</dt>
      <dd className="mt-0.5 font-semibold">{value}</dd>
    </div>
  );
}