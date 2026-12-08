"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { API_URL } from "@/lib/api";
import { getToken } from "@/lib/auth";
import { formatDate, formatPrice } from "@/lib/format";
import { useAuth } from "@/context/AuthContext";

const emptyForm = {
  title: "",
  venue: "",
  event_date: "",
  price: "",
  rows: "",
  seats_per_row: "",
};

export default function AdminPage() {
  const { user, ready } = useAuth();

  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(emptyForm);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const isAdmin = user?.role === "admin";

  // ---------- Load the events dashboard ----------
  async function loadEvents() {
    try {
      const res = await fetch(`${API_URL}/api/admin/events`, {
        headers: { Authorization: `Bearer ${getToken()}` },
      });
      if (!res.ok) throw new Error("Bad response");
      setEvents(await res.json());
    } catch (err) {
      setError("Could not load events.");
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
    loadEvents();
  }, [ready, isAdmin]);

  // ---------- One change handler for every form field ----------
  function handleChange(e) {
    setForm({ ...form, [e.target.name]: e.target.value });
  }

  // ---------- Create an event ----------
  async function handleCreate(e) {
    e.preventDefault();
    setError("");
    setNotice("");
    setCreating(true);

    try {
      const res = await fetch(`${API_URL}/api/events`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${getToken()}`,
        },
        body: JSON.stringify({
          ...form,
          price: Number(form.price),
          rows: Number(form.rows),
          seats_per_row: Number(form.seats_per_row),
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Could not create the event.");
        return;
      }

      setNotice(`Created "${data.title}" with ${data.total_seats} seats.`);
      setForm(emptyForm);
      await loadEvents();
    } catch (err) {
      setError("Could not reach the server. Please try again.");
    } finally {
      setCreating(false);
    }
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

      setEvents(events.filter((e) => e.id !== event.id));
      setNotice(`Deleted "${event.title}".`);
    } catch (err) {
      setError("Could not reach the server. Please try again.");
    }
  }

  // ---------- What to show ----------
  if (!ready || loading) {
    return (
      <main className="mx-auto max-w-5xl px-6 py-12">
        <div className="h-10 w-48 animate-pulse rounded-lg bg-stone-200" />
        <div className="mt-8 h-64 animate-pulse rounded-2xl bg-stone-200" />
      </main>
    );
  }

  if (!isAdmin) {
    return (
      <main className="mx-auto max-w-md px-6 py-20 text-center">
        <h1 className="text-3xl font-bold">Admins only</h1>
        <p className="mt-3 text-stone-600">You need an admin account to see this page.</p>
        <Link
          href="/"
          className="mt-8 inline-block rounded-lg bg-orange-600 px-6 py-3 font-semibold text-white hover:bg-orange-700"
        >
          Back to events
        </Link>
      </main>
    );
  }

  const totalRevenue = events.reduce((sum, event) => sum + event.revenue, 0);
  const totalBooked = events.reduce((sum, event) => sum + event.booked_seats, 0);

  return (
    <main className="mx-auto max-w-5xl px-6 py-12">
      <h1 className="text-4xl font-bold">Admin</h1>
      <p className="mt-2 text-stone-600">Create events and track sales.</p>

      {/* Summary numbers */}
      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <p className="text-sm text-stone-500">Events</p>
          <p className="mt-1 text-3xl font-bold">{events.length}</p>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <p className="text-sm text-stone-500">Seats sold</p>
          <p className="mt-1 text-3xl font-bold">{totalBooked}</p>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <p className="text-sm text-stone-500">Revenue</p>
          <p className="mt-1 text-3xl font-bold">₹{totalRevenue.toLocaleString("en-IN")}</p>
        </div>
      </div>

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

      {/* Create event form */}
      <section className="mt-8 rounded-2xl border border-stone-200 bg-white p-6">
        <h2 className="text-xl font-bold">Create an event</h2>

        <form onSubmit={handleCreate} className="mt-5 grid gap-4 sm:grid-cols-2">
          <Field label="Title" name="title" value={form.title} onChange={handleChange} required />
          <Field label="Venue" name="venue" value={form.venue} onChange={handleChange} required />
          <Field
            label="Date"
            name="event_date"
            type="date"
            value={form.event_date}
            onChange={handleChange}
            required
          />
          <Field
            label="Price per seat (₹, 0 for free)"
            name="price"
            type="number"
            min="0"
            value={form.price}
            onChange={handleChange}
            required
          />
          <Field
            label="Rows (1–26)"
            name="rows"
            type="number"
            min="1"
            max="26"
            value={form.rows}
            onChange={handleChange}
            required
          />
          <Field
            label="Seats per row (1–30)"
            name="seats_per_row"
            type="number"
            min="1"
            max="30"
            value={form.seats_per_row}
            onChange={handleChange}
            required
          />

          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={creating}
              className="rounded-lg bg-orange-600 px-6 py-3 font-semibold text-white hover:bg-orange-700 disabled:opacity-60"
            >
              {creating ? "Creating..." : "Create event"}
            </button>
          </div>
        </form>
      </section>

      {/* Events table */}
      <section className="mt-8 rounded-2xl border border-stone-200 bg-white p-6">
        <h2 className="text-xl font-bold">All events</h2>

        {events.length === 0 ? (
          <p className="mt-4 text-stone-600">No events yet. Create one above.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className="border-b border-stone-200 text-stone-500">
                  <th className="py-2 pr-4 font-semibold">Event</th>
                  <th className="py-2 pr-4 font-semibold">Date</th>
                  <th className="py-2 pr-4 font-semibold">Seats sold</th>
                  <th className="py-2 pr-4 font-semibold">Revenue</th>
                  <th className="py-2 font-semibold">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {events.map((event) => {
                  const percent =
                    event.total_seats > 0
                      ? Math.round((event.booked_seats / event.total_seats) * 100)
                      : 0;

                  return (
                    <tr key={event.id} className="border-b border-stone-100">
                      <td className="py-3 pr-4">
                        <Link href={`/events/${event.id}`} className="font-semibold hover:text-orange-700">
                          {event.title}
                        </Link>
                        <p className="text-stone-500">
                          {event.venue} · {formatPrice(event.price)}
                        </p>
                      </td>
                      <td className="py-3 pr-4">{formatDate(event.event_date)}</td>
                      <td className="py-3 pr-4">
                        <p>
                          {event.booked_seats} / {event.total_seats}{" "}
                          <span className="text-stone-500">({percent}%)</span>
                        </p>
                        <div className="mt-1 h-2 w-32 rounded-full bg-stone-200">
                          <div
                            className="h-2 rounded-full bg-orange-600"
                            style={{ width: `${percent}%` }}
                          />
                        </div>
                      </td>
                      <td className="py-3 pr-4 font-semibold">₹{event.revenue.toLocaleString("en-IN")}</td>
                      <td className="py-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleDelete(event)}
                          className="rounded-lg border border-stone-300 px-3 py-1.5 font-semibold text-red-700 hover:bg-red-50"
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

// A labelled input, reused for every form field
function Field({ label, name, ...inputProps }) {
  return (
    <div>
      <label htmlFor={name} className="block text-sm font-semibold">
        {label}
      </label>
      <input
        id={name}
        name={name}
        {...inputProps}
        className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 focus:border-orange-600 focus:outline-none"
      />
    </div>
  );
}