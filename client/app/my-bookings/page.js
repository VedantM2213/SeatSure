"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Button from "@/components/Button";
import { API_URL } from "@/lib/api";
import { getToken } from "@/lib/auth";
import { formatDate, dateParts, formatPrice, formatTime } from "@/lib/format";
import { useAuth } from "@/context/AuthContext";

const TABS = ["Upcoming", "Past", "Cancelled"];

// Which tab does this booking belong in?
function tabFor(booking, today) {
  if (booking.status === "cancelled") return "Cancelled";
  return booking.event_date.slice(0, 10) < today ? "Past" : "Upcoming";
}

export default function MyTicketsPage() {
  const { user, ready, logout } = useAuth();

  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [cancellingId, setCancellingId] = useState(null);
  const [tab, setTab] = useState("Upcoming");
  const [today, setToday] = useState("");

  // Read today's date in the browser only (the clock differs between server and browser)
  useEffect(() => {
    setToday(new Date().toISOString().slice(0, 10));
  }, []);

  // ---------- Load my bookings once we know who is logged in ----------
  async function loadBookings() {
    try {
      const res = await fetch(`${API_URL}/api/bookings/my`, {
        headers: { Authorization: `Bearer ${getToken()}` },
      });

      if (res.status === 401) {
        logout();
        return;
      }
      if (!res.ok) throw new Error("Bad response");

      setBookings(await res.json());
    } catch (err) {
      setError("Could not load your tickets. Please try again later.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!ready) return;

    if (!user) {
      setLoading(false);
      return;
    }

    loadBookings();
  }, [ready, user]);

  // ---------- Cancel a booking (and get a refund if it was paid) ----------
  async function handleCancel(booking) {
    const refundNote = booking.payment_status === "paid" ? ` You'll get ${formatPrice(booking.total_amount)} back.` : "";
    const ok = window.confirm(`Cancel your booking for ${booking.title} (seats ${booking.seats.join(", ")})?${refundNote}`);
    if (!ok) return;

    setError("");
    setNotice("");
    setCancellingId(booking.id);

    try {
      const res = await fetch(`${API_URL}/api/bookings/${booking.id}/cancel`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${getToken()}` },
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Could not cancel this booking.");
        return;
      }

      setNotice(
        data.refunded_amount > 0
          ? `Booking cancelled. ${formatPrice(data.refunded_amount)} is on its way back to you (usually 5–7 working days).`
          : "Booking cancelled. Your seats are free for others now."
      );
      await loadBookings();
    } catch (err) {
      setError("Could not reach the server. Please try again.");
    } finally {
      setCancellingId(null);
    }
  }

  // ---------- Loading and logged-out states ----------
  if (!ready || loading || !today) {
    return (
      <main className="mx-auto max-w-5xl px-6 py-12">
        <div className="h-12 w-60 animate-pulse rounded-xl bg-line" />
        <div className="mt-8 flex flex-col gap-4">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-44 animate-pulse rounded-3xl bg-line" />
          ))}
        </div>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="mx-auto max-w-md px-6 py-20 text-center">
        <h1 className="text-4xl font-bold">Log in to see your tickets</h1>
        <p className="mt-3 text-ink-soft">Your tickets will appear here after you book.</p>
        <Button href="/login" size="lg" className="mt-8">
          Log in
        </Button>
      </main>
    );
  }

  // ---------- Sort bookings into the three tabs ----------
  const byTab = { Upcoming: [], Past: [], Cancelled: [] };
  for (const booking of bookings) {
    byTab[tabFor(booking, today)].push(booking);
  }

  // Upcoming: soonest first. Past and cancelled: most recent first.
  byTab.Upcoming.sort((a, b) => a.event_date.localeCompare(b.event_date));
  byTab.Past.sort((a, b) => b.event_date.localeCompare(a.event_date));

  const shown = byTab[tab];

  return (
    <main className="mx-auto max-w-5xl px-6 py-12">
      <h1 className="text-5xl font-bold">My tickets</h1>

      {/* Tabs */}
      <div role="tablist" aria-label="Ticket status" className="mt-8 inline-flex flex-wrap gap-1 rounded-2xl bg-line/60 p-1">
        {TABS.map((name) => {
          const active = tab === name;
          return (
            <button
              key={name}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(name)}
              className={`flex h-11 items-center gap-2 rounded-xl px-4 text-[15px] font-semibold ${
                active ? "bg-white text-ink shadow-sm" : "text-ink-soft hover:text-ink"
              }`}
            >
              {name}
              <span className={`rounded-full px-2 py-0.5 text-xs ${active ? "bg-ground" : "bg-white/70"}`}>{byTab[name].length}</span>
            </button>
          );
        })}
      </div>

      {notice && (
        <p role="status" className="mt-6 rounded-xl bg-success/10 px-4 py-3 font-semibold text-success">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-6 rounded-xl bg-brand/10 px-4 py-3 font-semibold text-brand-dark">
          {error}
        </p>
      )}

      {/* The list */}
      {shown.length === 0 ? (
        <EmptyState tab={tab} />
      ) : (
        <ul className="mt-8 flex flex-col gap-4">
          {shown.map((booking) => (
            <TicketCard
              key={booking.id}
              booking={booking}
              tab={tab}
              onCancel={handleCancel}
              cancelling={cancellingId === booking.id}
            />
          ))}
        </ul>
      )}
    </main>
  );
}

// One booking, drawn like a ticket stub
function TicketCard({ booking, tab, onCancel, cancelling }) {
  const { month, day } = dateParts(booking.event_date);
  const upcoming = tab === "Upcoming";
  const cancelled = tab === "Cancelled";

  let badge = { text: "Confirmed", style: "bg-success/10 text-success" };
  if (tab === "Past") badge = { text: "Attended", style: "bg-tier-silver/10 text-tier-silver" };
  if (cancelled) {
    badge =
      booking.payment_status === "refunded"
        ? { text: `Refunded ${formatPrice(booking.total_amount)}`, style: "bg-line text-ink-soft" }
        : { text: "Cancelled", style: "bg-line text-ink-soft" };
  }

  return (
    <li className={`flex flex-wrap overflow-hidden rounded-3xl border border-line bg-white ${cancelled ? "opacity-70" : ""}`}>
      {/* Date block */}
      <div
        className={`flex w-full flex-col justify-between p-5 sm:w-36 ${
          cancelled ? "bg-line text-ink-soft" : upcoming ? "bg-brand text-white" : "bg-ink text-white"
        }`}
      >
        <span className="text-sm font-bold tracking-wide">{month}</span>
        <span className="font-display text-6xl font-bold leading-none">{day}</span>
      </div>

      {/* Details */}
      <div className="min-w-0 flex-1 p-5 sm:p-6">
        <span className={`inline-block rounded-full px-2.5 py-1 text-xs font-bold ${badge.style}`}>{badge.text}</span>
        <h2 className="mt-2 text-xl font-bold">{booking.title}</h2>
        <p className="mt-1 text-sm text-ink-soft">
          {formatDate(booking.event_date)} · {formatTime(booking.start_time)} · {booking.venue}
        </p>
        <p className="mt-2 text-sm font-semibold">
          {booking.seats.length > 0 ? `Seats ${booking.seats.join(", ")}` : "Seats released"} · {formatPrice(booking.total_amount)}
        </p>
      </div>

      {/* Actions, after a dashed "tear-off" line */}
      <div className="flex w-full flex-col justify-center gap-2 border-t-2 border-dashed border-line p-5 sm:w-52 sm:border-l-2 sm:border-t-0">
        <Button href={`/bookings/${booking.id}`} variant={cancelled ? "outline" : "dark"} className="w-full">
          View ticket
        </Button>
        {upcoming && (
          <Button variant="ghost" onClick={() => onCancel(booking)} disabled={cancelling} className="w-full">
            {cancelling ? "Cancelling…" : "Cancel booking"}
          </Button>
        )}
      </div>
    </li>
  );
}

// What to show when a tab has no tickets
function EmptyState({ tab }) {
  const messages = {
    Upcoming: "No upcoming tickets yet. Find an event and pick your seats.",
    Past: "Events you've been to will show up here.",
    Cancelled: "You haven't cancelled any bookings.",
  };

  return (
    <div className="mt-8 rounded-3xl border border-line bg-white p-10 text-center">
      <p className="text-lg font-semibold">{messages[tab]}</p>
      {tab === "Upcoming" && (
        <Button href="/#events" size="lg" className="mt-6">
          Browse events
        </Button>
      )}
    </div>
  );
}