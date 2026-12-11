"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Button from "@/components/Button";
import GateScanner from "@/components/admin/GateScanner";
import { API_URL } from "@/lib/api";
import { getToken } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { useAuth } from "@/context/AuthContext";

// How each scan result looks (full class names, so Tailwind can find them)
const RESULT_STYLES = {
  valid: { box: "bg-success text-white", title: "Valid ticket", icon: "✓" },
  already_used: { box: "bg-sun text-ink", title: "Already used", icon: "!" },
  wrong_event: { box: "bg-brand text-white", title: "Wrong event", icon: "✕" },
  cancelled: { box: "bg-brand text-white", title: "Cancelled ticket", icon: "✕" },
  invalid: { box: "bg-ink text-white", title: "Not valid", icon: "✕" },
};

// "2026-12-11T13:32:00Z" → "7:02 pm"
function formatClock(timestamp) {
  return new Date(timestamp).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
}

export default function GateScannerPage() {
  const { user, ready } = useAuth();
  const isAdmin = user?.role === "admin";

  const [events, setEvents] = useState([]);
  const [eventId, setEventId] = useState("");
  const [stats, setStats] = useState(null);
  const [result, setResult] = useState(null);
  const [history, setHistory] = useState([]);
  const [manualCode, setManualCode] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const checkingRef = useRef(false);

  // ---------- Load the events, and pick the next upcoming one ----------
  useEffect(() => {
    if (!ready) return;
    if (!isAdmin) {
      setLoading(false);
      return;
    }

    async function loadEvents() {
      try {
        const res = await fetch(`${API_URL}/api/admin/events`, {
          headers: { Authorization: `Bearer ${getToken()}` },
        });
        if (!res.ok) throw new Error("Bad response");

        const today = new Date().toISOString().slice(0, 10);
        const upcoming = (await res.json()).filter((event) => event.event_date.slice(0, 10) >= today);

        setEvents(upcoming);
        if (upcoming.length > 0) setEventId(String(upcoming[0].id));
      } catch (err) {
        setError("Could not load events.");
      } finally {
        setLoading(false);
      }
    }

    loadEvents();
  }, [ready, isAdmin]);

  // ---------- How many people are in (reloaded when the event changes) ----------
  async function loadStats(id) {
    try {
      const res = await fetch(`${API_URL}/api/checkin/${id}`, {
        headers: { Authorization: `Bearer ${getToken()}` },
      });
      if (res.ok) setStats(await res.json());
    } catch (err) {
      // The counter is a nice extra: scanning still works without it
    }
  }

  useEffect(() => {
    if (eventId) loadStats(eventId);
  }, [eventId]);

  // A different event: start with a clean screen
  function handleEventChange(e) {
    setEventId(e.target.value);
    setResult(null);
    setHistory([]);
  }

  // ---------- Check one ticket (from the camera or typed in) ----------
  async function checkTicket(code) {
    if (!eventId || checkingRef.current) return; // one check at a time
    checkingRef.current = true;
    setError("");

    try {
      const res = await fetch(`${API_URL}/api/checkin`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${getToken()}` },
        body: JSON.stringify({ event_id: Number(eventId), code }),
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Could not check this ticket.");
        return;
      }

      setResult(data);
      setHistory((previous) => [{ ...data, scannedAt: Date.now() }, ...previous].slice(0, 5));
      navigator.vibrate?.(data.result === "valid" ? 80 : [60, 60, 60]); // phones: one buzz = OK, three = problem

      if (data.result === "valid") loadStats(eventId);
    } catch (err) {
      setError("Could not reach the server. Check your internet and scan again.");
    } finally {
      checkingRef.current = false;
    }
  }

  function handleManualSubmit(e) {
    e.preventDefault();
    if (!manualCode.trim()) return;
    checkTicket(manualCode);
    setManualCode("");
  }

  // ---------- What to show ----------
  if (!ready || loading) {
    return (
      <main className="mx-auto max-w-xl px-6 py-10">
        <div className="h-10 w-48 animate-pulse rounded-lg bg-line" />
        <div className="mt-8 aspect-square animate-pulse rounded-3xl bg-line" />
      </main>
    );
  }

  if (!isAdmin) {
    return (
      <main className="mx-auto max-w-md px-6 py-20 text-center">
        <h1 className="font-display text-3xl font-bold">Admins only</h1>
        <p className="mt-3 text-muted">You need an admin account to scan tickets.</p>
        <Button href="/" className="mt-8">Back to events</Button>
      </main>
    );
  }

  const style = result ? RESULT_STYLES[result.result] : null;
  const percentIn = stats?.booked_seats ? Math.round((stats.checked_in_seats / stats.booked_seats) * 100) : 0;

  return (
    <main className="mx-auto max-w-xl px-6 py-10">
      <Link href="/admin" className="text-sm font-semibold text-brand hover:text-brand-dark">
        ← Admin
      </Link>
      <h1 className="mt-2 font-display text-4xl font-bold tracking-tight">Gate scanner</h1>

      {events.length === 0 ? (
        <p className="mt-6 rounded-2xl border border-line bg-white p-6 text-muted">
          There are no upcoming events to scan tickets for.
        </p>
      ) : (
        <>
          {/* Which event's gate is this? */}
          <label htmlFor="event" className="mt-6 block text-sm font-semibold">Event</label>
          <select
            id="event"
            value={eventId}
            onChange={handleEventChange}
            className="mt-2 h-12 w-full rounded-xl border border-line bg-white px-4 text-[15px]"
          >
            {events.map((event) => (
              <option key={event.id} value={event.id}>
                {event.title} · {formatDate(event.event_date)}
              </option>
            ))}
          </select>

          {/* How many people are in */}
          {stats && (
            <div className="mt-5">
              <div className="flex items-baseline justify-between text-sm">
                <span className="font-semibold">
                  {stats.checked_in_seats} of {stats.booked_seats} seats checked in
                </span>
                <span className="text-muted">{percentIn}%</span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-line">
                <div className="h-full rounded-full bg-success transition-all" style={{ width: `${percentIn}%` }} />
              </div>
            </div>
          )}

          <div className="mt-6">
            <GateScanner onScan={checkTicket} />
          </div>

          {/* The result of the last scan (read out by screen readers too) */}
          <div aria-live="polite">
            {result && (
              <div className={`mt-5 flex items-start gap-4 rounded-3xl p-6 ${style.box}`}>
                <span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white/25 text-2xl font-bold">
                  {style.icon}
                </span>
                <div>
                  <p className="font-display text-2xl font-bold">{style.title}</p>
                  <p className="mt-1">{result.message}</p>
                  {result.name && (
                    <p className="mt-3 text-sm font-semibold">
                      {result.name} · {result.reference}
                      {result.seats && ` · Seats ${result.seats.join(", ")}`}
                    </p>
                  )}
                  {result.result === "already_used" && (
                    <p className="mt-1 text-sm">First scanned at {formatClock(result.checked_in_at)}</p>
                  )}
                </div>
              </div>
            )}
          </div>

          {error && (
            <p role="alert" className="mt-5 rounded-xl bg-red-50 px-4 py-3 text-red-700">{error}</p>
          )}

          {/* No camera, or a damaged QR: type the reference instead */}
          <form onSubmit={handleManualSubmit} className="mt-6 flex gap-3">
            <label htmlFor="manual" className="sr-only">Booking reference</label>
            <input
              id="manual"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="Booking reference, e.g. SS-6A73-2D17"
              autoComplete="off"
              className="h-12 min-w-0 flex-1 rounded-xl border border-line bg-white px-4 text-[15px] uppercase placeholder:normal-case"
            />
            <Button type="submit" variant="dark" className="h-12">Check</Button>
          </form>

          {/* The last few scans */}
          {history.length > 0 && (
            <section className="mt-8">
              <h2 className="text-sm font-semibold text-muted">RECENT SCANS</h2>
              <ul className="mt-3 divide-y divide-line rounded-2xl border border-line bg-white">
                {history.map((scan) => (
                  <li key={scan.scannedAt} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                    <span className="truncate">
                      <span className="font-semibold">{RESULT_STYLES[scan.result].title}</span>
                      {scan.name && ` · ${scan.name}`}
                    </span>
                    <span className="shrink-0 text-muted">{formatClock(scan.scannedAt)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </main>
  );
}