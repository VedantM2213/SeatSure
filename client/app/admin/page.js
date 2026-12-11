"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { io } from "socket.io-client";
import Button from "@/components/Button";
import CreateEventForm from "@/components/admin/CreateEventForm";
import SalesChart from "@/components/admin/SalesChart";
import { API_URL } from "@/lib/api";
import { getToken } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { useAuth } from "@/context/AuthContext";

// 188100 → "₹1,88,100"
function rupees(amount) {
  return "₹" + amount.toLocaleString("en-IN");
}

// How long ago, in words: "just now", "5 min ago", "3 hr ago", "2 days ago"
function timeAgo(timestamp, now) {
  const minutes = Math.floor((now - new Date(timestamp)) / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.floor(hours / 24);
  return days === 1 ? "yesterday" : `${days} days ago`;
}

// An event's status, worked out from its date and how full it is
const STATUS_STYLES = {
  ended: { label: "Ended", className: "bg-ground text-muted" },
  soldOut: { label: "Sold out", className: "bg-ink text-white" },
  almostFull: { label: "Almost full", className: "bg-brand/10 text-brand-dark" },
  onSale: { label: "On sale", className: "bg-success/10 text-success" },
};

function eventStatus(event, today, percent) {
  if (event.event_date.slice(0, 10) < today) return STATUS_STYLES.ended;
  if (percent === 100) return STATUS_STYLES.soldOut;
  if (percent >= 80) return STATUS_STYLES.almostFull;
  return STATUS_STYLES.onSale;
}

export default function AdminPage() {
  const { user, ready } = useAuth();
  const isAdmin = user?.role === "admin";

  const [overview, setOverview] = useState(null);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [now, setNow] = useState(0); // the real time is set in the browser after loading

  // ---------- Load the dashboard numbers and the events table together ----------
  async function loadDashboard() {
    try {
      const headers = { Authorization: `Bearer ${getToken()}` };
      const [overviewRes, eventsRes] = await Promise.all([
        fetch(`${API_URL}/api/admin/overview`, { headers }),
        fetch(`${API_URL}/api/admin/events`, { headers }),
      ]);
      if (!overviewRes.ok || !eventsRes.ok) throw new Error("Bad response");

      setOverview(await overviewRes.json());
      setEvents(await eventsRes.json());
      setNow(Date.now());
    } catch (err) {
      setError("Could not load the dashboard.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!ready) return;
    if (!isAdmin) {
      setLoading(false);
      return;
    }
    loadDashboard();
  }, [ready, isAdmin]);

  // ---------- Live: reload when someone books or cancels ----------
  useEffect(() => {
    if (!isAdmin) return;

    const socket = io(API_URL);
    socket.on("connect", () => socket.emit("join-admin"));
    socket.on("sales-changed", () => loadDashboard());

    return () => socket.disconnect();
  }, [isAdmin]);

  // ---------- Keep "5 min ago" up to date ----------
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  // ---------- After the form creates an event ----------
  async function handleCreated(event) {
    setError("");
    setShowForm(false);
    setNotice(`Created "${event.title}" with ${event.total_seats} seats.`);
    await loadDashboard();
  }

  // ---------- Delete an event ----------
  async function handleDelete(event) {
    const ok = window.confirm(
      `Delete "${event.title}"? This also deletes all its seats and ${event.booked_seats} booked seat(s). This cannot be undone.`
    );
    if (!ok) return;

    setError("");
    setNotice("");

    try {
      const res = await fetch(`${API_URL}/api/events/${event.id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${getToken()}` },
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Could not delete the event.");
        return;
      }

      setNotice(`Deleted "${event.title}".`);
      await loadDashboard();
    } catch (err) {
      setError("Could not reach the server. Please try again.");
    }
  }

  // ---------- What to show ----------
  if (!ready || loading) {
    return (
      <main className="mx-auto max-w-6xl px-6 py-10">
        <div className="h-12 w-56 animate-pulse rounded-lg bg-line" />
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-32 animate-pulse rounded-3xl bg-line" />
          ))}
        </div>
        <div className="mt-4 h-80 animate-pulse rounded-3xl bg-line" />
      </main>
    );
  }

  if (!isAdmin) {
    return (
      <main className="mx-auto max-w-md px-6 py-20 text-center">
        <h1 className="font-display text-3xl font-bold">Admins only</h1>
        <p className="mt-3 text-muted">You need an admin account to see this page.</p>
        <Button href="/" className="mt-8">Back to events</Button>
      </main>
    );
  }

  const today = new Date(now).toISOString().slice(0, 10);
  const sellThrough = overview?.total_seats ? Math.round((overview.booked_seats / overview.total_seats) * 100) : 0;

  const stats = overview
    ? [
        { label: "Tickets sold", value: overview.tickets_sold.toLocaleString("en-IN"), note: `Across ${events.length} events` },
        { label: "Revenue", value: rupees(overview.revenue), note: "From confirmed bookings" },
        { label: "Upcoming sell-through", value: `${sellThrough}%`, note: `${overview.booked_seats} of ${overview.total_seats} seats` },
        { label: "Refunds", value: overview.refunds, note: `${rupees(overview.refunded_amount)} returned` },
      ]
    : [];

  return (
    <main className="mx-auto max-w-6xl px-6 py-10">
      {/* Title and actions */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-muted">Organizer</p>
          <h1 className="mt-1 font-display text-4xl font-bold tracking-tight">Overview</h1>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button href="/admin/scan" variant="outline">Gate scanner</Button>
          <Button onClick={() => setShowForm(!showForm)} aria-expanded={showForm}>
            {showForm ? "Close form" : "+ Create event"}
          </Button>
        </div>
      </div>

      {notice && (
        <p role="status" className="mt-6 rounded-xl bg-success/10 px-4 py-3 font-semibold text-success">{notice}</p>
      )}
      {error && (
        <p role="alert" className="mt-6 rounded-xl bg-brand/10 px-4 py-3 font-semibold text-brand-dark">{error}</p>
      )}

      {showForm && <CreateEventForm onCreated={handleCreated} />}

      {overview && (
        <>
          {/* The four big numbers */}
          <div className="mt-8 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {stats.map((stat) => (
              <div key={stat.label} className="rounded-3xl border border-line bg-white p-4 sm:p-6">
                <p className="text-sm font-medium text-muted">{stat.label}</p>
                <p className="mt-2 font-display text-2xl font-bold tracking-tight sm:text-3xl">{stat.value}</p>
                <p className="mt-1 text-sm text-muted">{stat.note}</p>
              </div>
            ))}
          </div>

          {/* Chart and live feed side by side on big screens */}
          <div className="mt-4 grid gap-4 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <SalesChart daily={overview.daily} />
            </div>

            <section className="rounded-3xl border border-line bg-white p-6">
              <h2 className="flex items-center gap-2 font-display text-xl font-bold">
                <span aria-hidden="true" className="h-2 w-2 animate-pulse rounded-full bg-success" />
                Latest bookings
              </h2>
              {overview.recent.length === 0 ? (
                <p className="mt-4 text-muted">No bookings yet.</p>
              ) : (
                <ul className="mt-4 flex flex-col gap-4">
                  {overview.recent.map((booking) => (
                    <li key={booking.id} className="flex items-center gap-3">
                      <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ground text-xs font-bold">
                        {booking.initials}
                      </span>
                      <div className="min-w-0 text-sm leading-snug">
                        <p>
                          <span className="font-semibold">{booking.name}</span> booked {booking.seats}{" "}
                          {booking.tiers} {booking.seats === 1 ? "seat" : "seats"}
                        </p>
                        <p className="truncate text-xs text-muted">
                          {booking.title} · {timeAgo(booking.created_at, now)}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      )}

      {/* Every event, with how well it's selling */}
      <section className="mt-4 rounded-3xl border border-line bg-white p-6">
        <h2 className="font-display text-xl font-bold">Your events</h2>

        {events.length === 0 ? (
          <p className="mt-4 text-muted">No events yet. Create your first one with the button above.</p>
        ) : (
          <div className="relative mt-3 overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead>
                <tr className="text-muted">
                  <th className="px-2 py-3 font-semibold">Event</th>
                  <th className="px-2 py-3 font-semibold">Date</th>
                  <th className="w-56 px-2 py-3 font-semibold">Sold</th>
                  <th className="px-2 py-3 text-right font-semibold">Revenue</th>
                  <th className="px-2 py-3 font-semibold">Status</th>
                  <th className="px-2 py-3"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {events.map((event) => {
                  const percent = event.total_seats > 0 ? Math.round((event.booked_seats / event.total_seats) * 100) : 0;
                  const status = eventStatus(event, today, percent);

                  return (
                    <tr key={event.id} className="border-t border-line">
                      <td className="px-2 py-4">
                        <Link href={`/events/${event.id}`} className="font-semibold hover:text-brand">
                          {event.title}
                        </Link>
                        <p className="text-muted">{event.venue}</p>
                      </td>
                      <td className="px-2 py-4 whitespace-nowrap">{formatDate(event.event_date)}</td>
                      <td className="px-2 py-4">
                        <div className="flex items-center gap-3">
                          <div className="h-2 flex-1 overflow-hidden rounded-full bg-ground">
                            <div className="h-full rounded-full bg-brand" style={{ width: `${percent}%` }} />
                          </div>
                          <span className="w-10 font-semibold">{percent}%</span>
                        </div>
                        <p className="mt-1 text-xs text-muted">{event.booked_seats} of {event.total_seats} seats</p>
                      </td>
                      <td className="px-2 py-4 text-right font-semibold">{rupees(event.revenue)}</td>
                      <td className="px-2 py-4">
                        <span className={`rounded-full px-2.5 py-1 text-xs font-bold whitespace-nowrap ${status.className}`}>
                          {status.label}
                        </span>
                      </td>
                      <td className="px-2 py-4 text-right">
                        <button
                          type="button"
                          onClick={() => handleDelete(event)}
                          className="rounded-lg px-3 py-1.5 font-semibold text-brand-dark hover:bg-brand/10"
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}