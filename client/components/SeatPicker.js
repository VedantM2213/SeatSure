"use client";

import { useEffect, useState } from "react";
import Button from "@/components/Button";
import { API_URL } from "@/lib/api";
import { getToken } from "@/lib/auth";
import { formatPrice } from "@/lib/format";
import { useAuth } from "@/context/AuthContext";

const MAX_SEATS = 6;

// Full class names, so Tailwind can find them (see Lesson 9)
const tierStyles = {
  gold: { border: "border-tier-gold", swatch: "bg-tier-gold" },
  silver: { border: "border-tier-silver", swatch: "bg-tier-silver" },
  balcony: { border: "border-tier-balcony", swatch: "bg-tier-balcony" },
};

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
      // Hold the seats first (the server only books seats you are holding)
      const holdRes = await fetch(`${API_URL}/api/holds`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${getToken()}`,
        },
        body: JSON.stringify({ event_id: event.id, seat_ids: selected }),
      });

      if (!holdRes.ok) {
        const holdData = await holdRes.json();

        if (holdRes.status === 401) {
          logout();
          setError("Your session has expired. Please log in again.");
          return;
        }

        setError(holdData.error || "Could not hold your seats. Please try again.");

        if (holdRes.status === 409) {
          setSelected([]);
          await loadSeats();
        }
        return;
      }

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

  // Find a tier by its id: tiersById[5] → { name: "Gold", price: 2999, color: "gold", ... }
  const tiersById = Object.fromEntries(event.tiers.map((tier) => [tier.id, tier]));

  // Group seats into rows: [{ label: "A", tierId: 5, seats: [...] }, ...]
  const rows = [];
  for (const seat of seats) {
    const lastRow = rows[rows.length - 1];
    if (lastRow && lastRow.label === seat.row_label) {
      lastRow.seats.push(seat);
    } else {
      rows.push({ label: seat.row_label, tierId: seat.tier_id, seats: [seat] });
    }
  }

  // The seats the user picked, with their tier and price
  const selectedSeats = seats
    .filter((seat) => selected.includes(seat.id))
    .map((seat) => ({ ...seat, tier: tiersById[seat.tier_id] }));

  const total = selectedSeats.reduce((sum, seat) => sum + seat.tier.price, 0);

  // ---------- 5. What to show ----------
  if (loadingSeats) {
    return (
      <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
        <div className="h-[520px] animate-pulse rounded-3xl bg-line" />
        <div className="h-80 animate-pulse rounded-3xl bg-line" />
      </div>
    );
  }

  return (
    <div className="grid items-start gap-8 lg:grid-cols-[1fr_360px]">
      {/* Seat map */}
      <section aria-label="Seat map" className="min-w-0 rounded-3xl border border-line bg-white p-5 sm:p-8">
        {/* Legend */}
        <ul className="flex flex-wrap justify-center gap-x-6 gap-y-3 text-sm text-ink-soft">
          {event.tiers.map((tier) => (
            <li key={tier.id} className="flex items-center gap-2">
              <span aria-hidden="true" className={`h-[18px] w-[18px] rounded-md border-2 bg-white ${tierStyles[tier.color].border}`} />
              {tier.name} {formatPrice(tier.price)}
            </li>
          ))}
          <li className="flex items-center gap-2">
            <span aria-hidden="true" className="h-[18px] w-[18px] rounded-md bg-brand" />
            Your pick
          </li>
          <li className="flex items-center gap-2">
            <span aria-hidden="true" className="h-[18px] w-[18px] rounded-md bg-line" />
            Taken
          </li>
        </ul>

        {/* Stage */}
        <div className="mx-auto mt-8 flex h-11 max-w-md items-center justify-center rounded-t-[50%] bg-ink text-xs font-bold tracking-[0.3em] text-white">
          STAGE
        </div>

        <p className="mt-6 text-center text-xs text-muted sm:hidden">Swipe sideways to see all seats →</p>

        {/* Rows of seats */}
        <div className="mt-6 overflow-x-auto pb-2">
          <div className="mx-auto flex w-max flex-col gap-2">
            {rows.map((row, rowIndex) => {
              const newSection = rowIndex > 0 && row.tierId !== rows[rowIndex - 1].tierId;
              const tierBorder = tierStyles[tiersById[row.tierId].color].border;

              return (
                <div key={row.label} className={`flex items-center gap-1.5 sm:gap-2 ${newSection ? "mt-5" : ""}`}>
                  <span className="w-6 text-sm font-semibold text-muted">{row.label}</span>

                  {row.seats.map((seat, index) => {
                    const isSelected = selected.includes(seat.id);
                    const isAisle = index === Math.floor(row.seats.length / 2) - 1;

                    let colors = `${tierBorder} bg-white text-ink-soft hover:bg-ground`;
                    if (seat.is_booked || seat.is_held) {
                      colors = "cursor-not-allowed border-line bg-line text-muted";
                    } else if (isSelected) {
                      colors = "border-brand bg-brand text-white";
                    }

                    return (
                      <button
                        key={seat.id}
                        type="button"
                        disabled={seat.is_booked || seat.is_held}
                        onClick={() => toggleSeat(seat)}
                        aria-label={`Row ${row.label} seat ${seat.seat_number}, ${tiersById[seat.tier_id].name}${seat.is_booked ? ", taken" : ""}${seat.is_held ? ", on hold" : ""}`}
                        aria-pressed={isSelected}
                        className={`h-8 w-8 rounded-t-lg rounded-b-sm border-2 text-[11px] font-semibold sm:h-9 sm:w-9 sm:text-xs ${colors} ${isAisle ? "mr-4 sm:mr-6" : ""}`}
                      >
                        {seat.seat_number}
                      </button>
                    );
                  })}

                  <span className="w-6 text-right text-sm font-semibold text-muted">{row.label}</span>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Booking summary */}
      <aside className="rounded-3xl border border-line bg-white p-7 lg:sticky lg:top-24">
        {confirmed ? (
          <div>
            <p className="text-sm font-semibold text-success">Booking confirmed</p>
            <h2 className="mt-1 text-2xl font-bold">You’re going.</h2>
            <p className="mt-4 text-ink-soft">
              Seats <span className="font-semibold text-ink">{confirmed.seats.join(", ")}</span>
            </p>
            <p className="text-ink-soft">
              Paid <span className="font-semibold text-ink">{formatPrice(confirmed.total_amount)}</span>
            </p>
            <Button href="/my-bookings" size="lg" className="mt-6 w-full">
              View my tickets
            </Button>
            <Button variant="outline" size="lg" onClick={() => setConfirmed(null)} className="mt-3 w-full">
              Book more seats
            </Button>
          </div>
        ) : (
          <div>
            <h2 className="text-2xl font-bold">Your seats</h2>

            {selectedSeats.length === 0 ? (
              <p className="mt-3 text-[15px] leading-relaxed text-muted">
                Tap any open seat on the map to add it. You can pick up to {MAX_SEATS}.
              </p>
            ) : (
              <ul className="mt-4 flex flex-col gap-2.5">
                {selectedSeats.map((seat) => (
                  <li key={seat.id} className="flex items-center gap-3 rounded-2xl bg-ground px-3.5 py-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand text-sm font-bold text-white">
                      {seat.row_label}
                      {seat.seat_number}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold">
                        Row {seat.row_label}, Seat {seat.seat_number}
                      </p>
                      <p className="flex items-center gap-1.5 text-sm text-muted">
                        <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-sm ${tierStyles[seat.tier.color].swatch}`} />
                        {seat.tier.name}
                      </p>
                    </div>
                    <p className="font-semibold">{formatPrice(seat.tier.price)}</p>
                  </li>
                ))}
              </ul>
            )}

            <div className="mt-5 flex items-baseline justify-between border-t border-dashed border-line pt-4">
              <span className="font-semibold">
                Total{selectedSeats.length > 0 ? ` · ${selectedSeats.length} seat${selectedSeats.length === 1 ? "" : "s"}` : ""}
              </span>
              <span className="font-display text-3xl font-bold">{selectedSeats.length > 0 ? formatPrice(total) : "—"}</span>
            </div>

            {error && (
              <p role="alert" className="mt-4 rounded-xl bg-brand/10 px-3.5 py-2.5 text-sm font-semibold text-brand-dark">
                {error}
              </p>
            )}

            {user ? (
              <Button size="lg" onClick={handleBook} disabled={selected.length === 0 || booking} className="mt-6 w-full">
                {booking ? "Booking…" : `Book ${selected.length} seat${selected.length === 1 ? "" : "s"}`}
              </Button>
            ) : (
              <Button href="/login" size="lg" className="mt-6 w-full">
                Log in to book
              </Button>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}