"use client";

import { useEffect, useState } from "react";
import { io } from "socket.io-client";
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

// Sends a request to our API with the login token. Returns { res, data }.
async function callApi(method, path, body) {
  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${getToken()}`,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  return { res, data };
}

// Loads Razorpay's checkout script once. Resolves to true if it's ready.
function loadRazorpay() {
  return new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

// 342 seconds → "05:42"
function formatCountdown(totalSeconds) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export default function SeatPicker({ event }) {
  const { user, logout } = useAuth();

  const [seats, setSeats] = useState([]);
  const [selected, setSelected] = useState([]);
  const [loadingSeats, setLoadingSeats] = useState(true);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [confirmed, setConfirmed] = useState(null);

  // The seats we are holding: { seat_ids: [...], expires_at: "2026-..." } or null
  const [hold, setHold] = useState(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  
  // Are we connected for live updates?
  const [live, setLive] = useState(false);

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

    // ---------- Live updates: reload the map whenever anyone changes a seat ----------
  useEffect(() => {
    const socket = io(API_URL);

    socket.on("connect", () => {
      setLive(true);
      socket.emit("join-event", event.id);
      loadSeats(); // catch up on anything we missed while we were disconnected
    });

    socket.on("disconnect", () => {
      setLive(false);
    });

    socket.on("seats-changed", () => {
      loadSeats();
    });

    return () => {
      socket.emit("leave-event", event.id);
      socket.disconnect();
    };
  }, [event.id]);

  // ---------- 2. After a refresh, get back any seats we were already holding ----------
  useEffect(() => {
    if (!user) return;

    async function restoreHold() {
      try {
        const { res, data } = await callApi("GET", `/api/holds/${event.id}`);
        if (res.ok && data.seat_ids.length > 0) {
          setHold(data);
          setSelected(data.seat_ids);
        }
      } catch (err) {
        // Not a problem: the user can still pick seats again
      }
    }

    restoreHold();
  }, [user, event.id]);

  // ---------- 3. The countdown: update every second while we hold seats ----------
  useEffect(() => {
    if (!hold) return;

    function tick() {
      const msLeft = new Date(hold.expires_at).getTime() - Date.now();
      const left = Math.max(0, Math.ceil(msLeft / 1000));
      setSecondsLeft(left);

      if (left === 0) {
        setHold(null);
        setSelected([]);
        setError("Your 10 minutes ran out, so those seats were released. Please pick again.");
        loadSeats();
      }
    }

    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [hold]);

  // ---------- 4. Select / unselect a seat (only before holding) ----------
  function toggleSeat(seat) {
    if (hold) return;
    setError("");

    if (selected.includes(seat.id)) {
      setSelected(selected.filter((id) => id !== seat.id));
    } else if (selected.length >= MAX_SEATS) {
      setError(`You can select up to ${MAX_SEATS} seats.`);
    } else {
      setSelected([...selected, seat.id]);
    }
  }

  // Shared handling for "you're logged out" and "someone else got there first"
  async function handleProblem(res, data, fallbackMessage) {
    if (res.status === 401) {
      logout();
      setError("Your session has expired. Please log in again.");
      return;
    }

    setError(data.error || fallbackMessage);

    if (res.status === 409) {
      setHold(null);
      setSelected([]);
      await loadSeats();
    }
  }

  // ---------- 5. Hold the selected seats for 10 minutes ----------
  async function handleHold() {
    setError("");
    setWorking(true);

    try {
      const { res, data } = await callApi("POST", "/api/holds", { event_id: event.id, seat_ids: selected });

      if (!res.ok) {
        await handleProblem(res, data, "Could not hold your seats. Please try again.");
        return;
      }

      setHold(data);
    } catch (err) {
      setError("Could not reach the server. Please try again.");
    } finally {
      setWorking(false);
    }
  }

  // ---------- 6. Let go of the held seats to choose different ones ----------
  async function handleChangeSeats() {
    setError("");
    setWorking(true);

    try {
      await callApi("DELETE", "/api/holds", { event_id: event.id, seat_ids: hold.seat_ids });
    } catch (err) {
      // Even if this fails, the hold runs out by itself in a few minutes
    } finally {
      setHold(null);
      setWorking(false);
      loadSeats();
    }
  }

  // ---------- 7. Confirm the booking ----------
  async function handleConfirm() {
    setError("");
    setWorking(true);

    try {
      const { res, data } = await callApi("POST", "/api/bookings", { event_id: event.id, seat_ids: hold.seat_ids });

      if (!res.ok) {
        await handleProblem(res, data, "Booking failed. Please try again.");
        return;
      }

      setConfirmed(data);
      setHold(null);
      setSelected([]);
      await loadSeats();
    } catch (err) {
      setError("Could not reach the server. Please try again.");
    } finally {
      setWorking(false);
    }
  }

  // ---------- 7b. Pay with Razorpay, then book ----------
  async function handlePay() {
    setError("");
    setWorking(true);

    try {
      // 1. Load Razorpay's payment window
      const ready = await loadRazorpay();
      if (!ready) {
        setError("Could not load the payment window. Check your connection and try again.");
        setWorking(false);
        return;
      }

      // 2. Ask our server to create an order (the server decides the price)
      const { res, data: order } = await callApi("POST", "/api/payments/order", {
        event_id: event.id,
        seat_ids: hold.seat_ids,
      });

      if (!res.ok) {
        await handleProblem(res, order, "Could not start the payment. Please try again.");
        setWorking(false);
        return;
      }

      // 3. Open Razorpay's window
      const checkout = new window.Razorpay({
        key: order.key_id,
        order_id: order.order_id,
        amount: order.amount,
        currency: order.currency,
        name: "SeatSure",
        description: event.title,
        prefill: { name: user.name, email: user.email },
        theme: { color: "#D13F22" },

        // 4. Razorpay says it worked: ask our server to check, then book
        handler: async (response) => {
          try {
            const { res: verifyRes, data } = await callApi("POST", "/api/payments/verify", response);

            if (!verifyRes.ok) {
              await handleProblem(verifyRes, data, "We couldn't confirm your payment. If you were charged, it will be refunded.");
              return;
            }

            setConfirmed(data);
            setHold(null);
            setSelected([]);
            await loadSeats();
          } catch (err) {
            setError("We couldn't reach the server to confirm your payment. Please check My tickets.");
          } finally {
            setWorking(false);
          }
        },

        // The user closed the window without paying
        modal: {
          ondismiss: () => {
            setWorking(false);
            setError("Payment cancelled. Your seats are still held until the timer ends.");
          },
        },
      });

      checkout.on("payment.failed", (response) => {
        setError(`Payment failed: ${response.error.description}. You can try again.`);
      });

      checkout.open();
    } catch (err) {
      setError("Could not reach the server. Please try again.");
      setWorking(false);
    }
  }

  // ---------- 8. Prepare data for display ----------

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
  const seatWord = `${selectedSeats.length} seat${selectedSeats.length === 1 ? "" : "s"}`;
  const runningOut = hold && secondsLeft <= 60;

  // ---------- 9. What to show ----------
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
        {/* Live indicator */}
        <p className={`mb-5 flex items-center justify-center gap-2 text-xs font-semibold ${live ? "text-success" : "text-muted"}`}>
          <span aria-hidden="true" className={`h-2 w-2 rounded-full ${live ? "animate-pulse bg-success" : "bg-line"}`} />
          {live ? "Live: seats update as others book" : "Connecting to live updates…"}
        </p>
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
            Taken or on hold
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
                    const heldByOthers = seat.is_held && !isSelected;
                    const unavailable = seat.is_booked || heldByOthers;
                    const isAisle = index === Math.floor(row.seats.length / 2) - 1;

                    let colors = `${tierBorder} bg-white text-ink-soft hover:bg-ground`;
                    if (unavailable) {
                      colors = "cursor-not-allowed border-line bg-line text-muted";
                    } else if (isSelected) {
                      colors = "border-brand bg-brand text-white";
                    }

                    let status = "";
                    if (seat.is_booked) status = ", taken";
                    else if (heldByOthers) status = ", on hold";
                    else if (isSelected) status = ", your pick";

                    return (
                      <button
                        key={seat.id}
                        type="button"
                        disabled={unavailable || Boolean(hold)}
                        onClick={() => toggleSeat(seat)}
                        aria-label={`Row ${row.label} seat ${seat.seat_number}, ${tiersById[seat.tier_id].name}${status}`}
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
              {confirmed.total_amount > 0 ? "Paid" : "Total"}{" "}
              <span className="font-semibold text-ink">{formatPrice(confirmed.total_amount)}</span>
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
            {hold && (
              <div
                role="timer"
                aria-live="off"
                className={`mb-5 flex items-center gap-3 rounded-2xl px-4 py-3 ${runningOut ? "bg-brand text-white" : "bg-brand/10 text-brand-dark"}`}
              >
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" className="shrink-0">
                  <circle cx="12" cy="13" r="8" />
                  <path d="M12 9v4l2 2M9 2h6" />
                </svg>
                <div className="flex-1">
                  <p className="text-sm font-semibold">Seats held for you</p>
                  <p className="text-xs opacity-80">Confirm before the timer ends</p>
                </div>
                <p className="font-display text-2xl font-bold tabular-nums">{formatCountdown(secondsLeft)}</p>
              </div>
            )}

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
              <span className="font-semibold">Total{selectedSeats.length > 0 ? ` · ${seatWord}` : ""}</span>
              <span className="font-display text-3xl font-bold">{selectedSeats.length > 0 ? formatPrice(total) : "—"}</span>
            </div>

            {error && (
              <p role="alert" className="mt-4 rounded-xl bg-brand/10 px-3.5 py-2.5 text-sm font-semibold text-brand-dark">
                {error}
              </p>
            )}

            {!user && (
              <Button href="/login" size="lg" className="mt-6 w-full">
                Log in to book
              </Button>
            )}

            {user && !hold && (
              <>
                <Button size="lg" onClick={handleHold} disabled={selected.length === 0 || working} className="mt-6 w-full">
                  {working ? "Holding…" : selected.length > 0 ? `Hold ${seatWord} for 10 min` : "Pick your seats"}
                </Button>
                <p className="mt-3 text-center text-xs text-muted">Nobody else can take them while you confirm.</p>
              </>
            )}

            {user && hold && (
              <>
                {total > 0 ? (
                  <Button size="lg" onClick={handlePay} disabled={working} className="mt-6 w-full">
                    {working ? "Waiting for payment…" : `Pay ${formatPrice(total)}`}
                  </Button>
                ) : (
                  <Button size="lg" onClick={handleConfirm} disabled={working} className="mt-6 w-full">
                    {working ? "Confirming…" : "Confirm free booking"}
                  </Button>
                )}
                <Button variant="ghost" onClick={handleChangeSeats} disabled={working} className="mt-2 w-full">
                  Change seats
                </Button>
              </>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}