"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { API_URL } from "@/lib/api";
import { getToken } from "@/lib/auth";
import { formatPrice } from "@/lib/format";
import { useAuth } from "@/context/AuthContext";

const MAX_SEATS = 6;

export default function SeatPicker({ event }) {
  const { user, logout } = useAuth();

  const [seats, setSeats] = useState([]);
  const [selected, setSelected] = useState([]);
  const [loadingSeats, setLoadingSeats] = useState(true);
  const [booking, setBooking] = useState(false);
  const [error, setError] = useState("");
  const [confirmed, setConfirmed] = useState(null);

  // ---------- 1. Load the seat map ----------
  async function loadSeats() {
    try {
      const res = await fetch(`${API_URL}/api/events/${event.id}/seats`, { cache: "no-store" });
      if (!res.ok) throw new Error("Bad response");
      setSeats(await res.json());
    } catch (err) {
      setError("Could not load seats. Please refresh the page.");
    } finally {
      setLoadingSeats(false);
    }
  }

  useEffect(() => {
    loadSeats();
  }, []);

  // ---------- 2. Select / unselect a seat ----------
  function toggleSeat(seat) {
    setError("");

    if (selected.includes(seat.id)) {
      setSelected(selected.filter((id) => id !== seat.id));
    } else if (selected.length >= MAX_SEATS) {
      setError(`You can select up to ${MAX_SEATS} seats.`);
    } else {
      setSelected([...selected, seat.id]);
    }
  }

  // ---------- 3. Book the selected seats ----------
  async function handleBook() {
    setError("");
    setBooking(true);

    try {
      const res = await fetch(`${API_URL}/api/bookings`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${getToken()}`,
        },
        body: JSON.stringify({ event_id: event.id, seat_ids: selected }),
      });

      const data = await res.json();

      if (res.status === 401) {
        logout();
        setError("Your session has expired. Please log in again.");
        return;
      }

      if (res.status === 409) {
        setError(data.error);
        setSelected([]);
        await loadSeats();
        return;
      }

      if (!res.ok) {
        setError(data.error || "Booking failed. Please try again.");
        return;
      }

      setConfirmed(data);
      setSelected([]);
      await loadSeats();
    } catch (err) {
      setError("Could not reach the server. Please try again.");
    } finally {
      setBooking(false);
    }
  }

  // ---------- 4. Prepare data for display ----------
  const rows = {};
  for (const seat of seats) {
    if (!rows[seat.row_label]) {
      rows[seat.row_label] = [];
    }
    rows[seat.row_label].push(seat);
  }
  const rowLabels = Object.keys(rows);

  const selectedLabels = seats
    .filter((seat) => selected.includes(seat.id))
    .map((seat) => seat.row_label + seat.seat_number);

  const total = selected.length * event.price;

  // ---------- 5. What to show ----------
  if (loadingSeats) {
    return <div className="mt-8 h-80 animate-pulse rounded-2xl bg-stone-200" />;
  }

  return (
      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-3">
      {/* Seat map */}
      <section className="min-w-0 rounded-2xl border border-stone-200 bg-white p-4 sm:p-6 lg:col-span-2">
        <div className="mx-auto mb-8 max-w-md text-center">
          <div className="h-2 rounded-b-full bg-stone-900" />
          <p className="mt-2 text-xs font-semibold tracking-[0.3em] text-stone-500">STAGE</p>
        </div>

        <p className="mb-3 text-center text-xs text-stone-500 sm:hidden">
          Swipe sideways to see all seats →
        </p>

        <div className="overflow-x-auto pb-2">
          <div className="mx-auto flex w-max flex-col gap-2">
            {rowLabels.map((row) => (
              <div key={row} className="flex items-center gap-1.5 sm:gap-2">
                <span className="w-6 text-sm font-bold text-stone-500">{row}</span>

                {rows[row].map((seat, index) => {
                  const isSelected = selected.includes(seat.id);
                  const isAisle = index === Math.floor(rows[row].length / 2) - 1;

                  let colors = "border-stone-400 bg-white text-stone-700 hover:border-orange-600";
                  if (seat.is_booked) {
                    colors = "cursor-not-allowed border-stone-300 bg-stone-300 text-stone-500";
                  } else if (isSelected) {
                    colors = "border-orange-600 bg-orange-600 text-white";
                  }

                  return (
                    <button
                      key={seat.id}
                      type="button"
                      disabled={seat.is_booked}
                      onClick={() => toggleSeat(seat)}
                      aria-label={`Seat ${row}${seat.seat_number}${seat.is_booked ? ", booked" : ""}`}
                      aria-pressed={isSelected}
                      className={`h-8 w-8 rounded-t-lg rounded-b-sm border-2 text-[11px] font-semibold sm:h-9 sm:w-9 sm:text-xs ${colors} ${isAisle ? "mr-4 sm:mr-6" : ""}`}
                    >
                      {seat.seat_number}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>

        <div className="mt-6 flex flex-wrap justify-center gap-6 text-sm text-stone-600">
          <span className="flex items-center gap-2">
            <span className="h-5 w-5 rounded border-2 border-stone-400 bg-white" /> Available
          </span>
          <span className="flex items-center gap-2">
            <span className="h-5 w-5 rounded border-2 border-orange-600 bg-orange-600" /> Your selection
          </span>
          <span className="flex items-center gap-2">
            <span className="h-5 w-5 rounded border-2 border-stone-300 bg-stone-300" /> Booked
          </span>
        </div>
      </section>

      {/* Booking summary */}
      <aside className="h-fit rounded-2xl border border-stone-200 bg-white p-6">
        {confirmed ? (
          <div>
            <p className="text-sm font-semibold text-green-700">Booking confirmed!</p>
            <h2 className="mt-1 text-2xl font-bold">Enjoy the show 🎉</h2>
            <p className="mt-4 text-stone-600">
              Seats <span className="font-semibold text-stone-900">{confirmed.seats.join(", ")}</span>
            </p>
            <p className="text-stone-600">
              Paid <span className="font-semibold text-stone-900">{formatPrice(confirmed.total_amount)}</span>
            </p>
            <Link
              href="/my-bookings"
              className="mt-6 block rounded-lg bg-orange-600 py-3 text-center font-semibold text-white hover:bg-orange-700"
            >
              View my bookings
            </Link>
            <button
              type="button"
              onClick={() => setConfirmed(null)}
              className="mt-3 w-full rounded-lg border border-stone-300 py-3 font-semibold hover:bg-stone-50"
            >
              Book more seats
            </button>
          </div>
        ) : (
          <div>
            <h2 className="text-xl font-bold">Your booking</h2>

            <div className="mt-4 flex justify-between gap-4 text-sm">
              <span className="text-stone-500">Seats</span>
              <span className="text-right font-semibold">
                {selectedLabels.length > 0 ? selectedLabels.join(", ") : "None selected"}
              </span>
            </div>
            <div className="mt-2 flex justify-between text-sm">
              <span className="text-stone-500">Price</span>
              <span>
                {selected.length} × {formatPrice(event.price)}
              </span>
            </div>
            <div className="mt-4 flex items-baseline justify-between border-t border-stone-200 pt-4">
              <span className="font-semibold">Total</span>
              <span className="text-2xl font-bold">
                {selected.length > 0 ? formatPrice(total) : "—"}
              </span>
            </div>

            {error && (
              <p role="alert" className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                {error}
              </p>
            )}

            {user ? (
              <button
                type="button"
                onClick={handleBook}
                disabled={selected.length === 0 || booking}
                className="mt-6 w-full rounded-lg bg-orange-600 py-3 font-semibold text-white hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {booking
                  ? "Booking..."
                  : `Book ${selected.length} seat${selected.length === 1 ? "" : "s"}`}
              </button>
            ) : (
              <Link
                href="/login"
                className="mt-6 block rounded-lg bg-orange-600 py-3 text-center font-semibold text-white hover:bg-orange-700"
              >
                Log in to book
              </Link>
            )}

            <p className="mt-3 text-xs text-stone-500">Click seats to select them. Up to {MAX_SEATS} per booking.</p>
          </div>
        )}
      </aside>
    </div>
  );
}