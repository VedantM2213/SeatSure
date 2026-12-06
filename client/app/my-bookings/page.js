"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { API_URL } from "@/lib/api";
import { getToken } from "@/lib/auth";
import { formatDate, dateParts, formatPrice } from "@/lib/format";
import { useAuth } from "@/context/AuthContext";

export default function MyBookingsPage() {
  const { user, ready, logout } = useAuth();

  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [cancellingId, setCancellingId] = useState(null);

  const [today, setToday] = useState("");

  // Read today's date in the browser only (the clock differs between server and browser)
  useEffect(() => {
    setToday(new Date().toISOString().slice(0, 10));
  }, []);

  // Load bookings once we know who is logged in
  useEffect(() => {
    if (!ready) return;

    if (!user) {
      setLoading(false);
      return;
    }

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
        setError("Could not load your bookings. Please try again later.");
      } finally {
        setLoading(false);
      }
    }

    loadBookings();
  }, [ready, user]);

  async function handleCancel(booking) {
    const ok = window.confirm(
      `Cancel your booking for ${booking.title} (seats ${booking.seats.join(", ")})?`
    );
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

      setBookings(
        bookings.map((b) => (b.id === booking.id ? { ...b, status: "cancelled", seats: [] } : b))
      );
      setNotice(`Booking cancelled. Seats ${data.freed_seats.join(", ")} are free again.`);
    } catch (err) {
      setError("Could not reach the server. Please try again.");
    } finally {
      setCancellingId(null);
    }
  }

  // ---------- What to show ----------
  if (!ready || loading) {
    return (
      <main className="mx-auto max-w-5xl px-6 py-12">
        <div className="h-10 w-56 animate-pulse rounded-lg bg-stone-200" />
        <div className="mt-8 space-y-4">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-28 animate-pulse rounded-2xl bg-stone-200" />
          ))}
        </div>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="mx-auto max-w-md px-6 py-20 text-center">
        <h1 className="text-3xl font-bold">Log in to see your bookings</h1>
        <p className="mt-3 text-stone-600">Your tickets will appear here after you book.</p>
        <Link
          href="/login"
          className="mt-8 inline-block rounded-lg bg-orange-600 px-6 py-3 font-semibold text-white hover:bg-orange-700"
        >
          Log in
        </Link>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-5xl px-6 py-12">
      <h1 className="text-4xl font-bold">My bookings</h1>
      <p className="mt-2 text-stone-600">Your upcoming and past tickets.</p>

      {notice && (
        <p role="status" className="mt-6 rounded-lg bg-green-50 px-4 py-3 text-green-800">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-6 rounded-lg bg-red-50 px-4 py-3 text-red-700">
          {error}
        </p>
      )}

      {bookings.length === 0 ? (
        <div className="mt-10 rounded-2xl border border-stone-200 bg-white p-10 text-center">
          <p className="text-lg font-semibold">No bookings yet</p>
          <p className="mt-2 text-stone-600">Find an event and pick your seats.</p>
          <Link
            href="/"
            className="mt-6 inline-block rounded-lg bg-orange-600 px-5 py-3 font-semibold text-white hover:bg-orange-700"
          >
            Browse events
          </Link>
        </div>
      ) : (
        <ul className="mt-8 space-y-4">
          {bookings.map((booking) => {
            const { month, day } = dateParts(booking.event_date);
            const isCancelled = booking.status === "cancelled";
            const isPast = booking.event_date < today;
            const canCancel = !isCancelled && !isPast;

            return (
              <li
                key={booking.id}
                className="flex flex-wrap items-center gap-5 rounded-2xl border border-stone-200 bg-white p-5"
              >
                <div className="w-16 rounded-lg bg-orange-100 py-2 text-center">
                  <p className="text-xs font-bold tracking-wide text-orange-700">{month}</p>
                  <p className="text-2xl font-bold leading-tight">{day}</p>
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/events/${booking.event_id}`}
                      className="text-lg font-semibold hover:text-orange-700"
                    >
                      {booking.title}
                    </Link>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        isCancelled
                          ? "bg-stone-100 text-stone-600"
                          : isPast
                          ? "bg-sky-50 text-sky-800"
                          : "bg-green-50 text-green-800"
                      }`}
                    >
                      {isCancelled ? "Cancelled" : isPast ? "Attended" : "Confirmed"}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-stone-600">
                    {booking.venue} · {formatDate(booking.event_date)}
                  </p>
                  <p className="mt-1 text-sm text-stone-500">
                    Booking #{booking.id}
                    {booking.seats.length > 0 && ` · Seats ${booking.seats.join(", ")}`}
                  </p>
                </div>

                <div className="text-right">
                  <p className="text-xl font-bold">{formatPrice(booking.total_amount)}</p>
                  <p className="text-xs text-stone-500">
                    Booked on {new Date(booking.created_at).toLocaleDateString("en-IN")}
                  </p>
                </div>

                {canCancel && (
                  <button
                    type="button"
                    onClick={() => handleCancel(booking)}
                    disabled={cancellingId === booking.id}
                    className="rounded-lg border border-stone-300 px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                  >
                    {cancellingId === booking.id ? "Cancelling..." : "Cancel"}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}