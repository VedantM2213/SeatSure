"use client";

import { useState } from "react";
import Button from "@/components/Button";
import { API_URL } from "@/lib/api";
import { getToken } from "@/lib/auth";

const CATEGORIES = [
  { value: "music", label: "Music" },
  { value: "comedy", label: "Comedy" },
  { value: "theatre", label: "Theatre" },
  { value: "sports", label: "Sports" },
  { value: "talks", label: "Talks" },
  { value: "other", label: "Other" },
];

const COLORS = [
  { value: "gold", label: "Gold", swatch: "bg-tier-gold" },
  { value: "silver", label: "Blue", swatch: "bg-tier-silver" },
  { value: "balcony", label: "Purple", swatch: "bg-tier-balcony" },
];

const emptyDetails = {
  title: "",
  venue: "",
  event_date: "",
  start_time: "19:00",
  category: "music",
  description: "",
  seats_per_row: "10",
};

const startingTiers = [
  { id: "tier-1", name: "Gold", price: "", color: "gold", rows: "2" },
  { id: "tier-2", name: "Silver", price: "", color: "silver", rows: "4" },
];

const inputClass =
  "w-full rounded-xl border border-line bg-white px-3 py-2.5 text-[15px] focus:border-ink focus:outline-none";

export default function CreateEventForm({ onCreated }) {
  const [details, setDetails] = useState(emptyDetails);
  const [tiers, setTiers] = useState(startingTiers);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // ---------- Event details: one handler for every field ----------
  function handleDetailChange(e) {
    setDetails({ ...details, [e.target.name]: e.target.value });
  }

  // ---------- Tiers: change, add, remove ----------
  function updateTier(id, field, value) {
    setTiers(tiers.map((tier) => (tier.id === id ? { ...tier, [field]: value } : tier)));
  }

  function addTier() {
    const color = COLORS[tiers.length % COLORS.length].value;
    setTiers([...tiers, { id: crypto.randomUUID(), name: "", price: "", color, rows: "1" }]);
  }

  function removeTier(id) {
    setTiers(tiers.filter((tier) => tier.id !== id));
  }

  // ---------- Live summary, worked out from the current form ----------
  const seatsPerRow = Number(details.seats_per_row) || 0;
  const totalRows = tiers.reduce((sum, tier) => sum + (Number(tier.rows) || 0), 0);
  const totalSeats = totalRows * seatsPerRow;

  // Which row letters each tier gets, e.g. "Rows A–B"
  const rowRanges = [];
  let rowsUsed = 0;

  for (const tier of tiers) {
    const count = Number(tier.rows) || 0;
    const first = String.fromCharCode(65 + rowsUsed);
    const last = String.fromCharCode(65 + rowsUsed + count - 1);
    rowsUsed += count;

    if (count < 1) {
      rowRanges.push("—");
    } else if (rowsUsed > 26) {
      rowRanges.push("Past row Z");
    } else if (count === 1) {
      rowRanges.push(`Row ${first}`);
    } else {
      rowRanges.push(`Rows ${first}–${last}`);
    }
  }

  // ---------- Send it to the API ----------
  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSaving(true);

    try {
      const res = await fetch(`${API_URL}/api/events`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${getToken()}`,
        },
        body: JSON.stringify({
          ...details,
          seats_per_row: seatsPerRow,
          tiers: tiers.map((tier) => ({
            name: tier.name,
            price: Number(tier.price),
            color: tier.color,
            rows: Number(tier.rows),
          })),
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Could not create the event.");
        return;
      }

      setDetails(emptyDetails);
      setTiers(startingTiers);
      onCreated(data);
    } catch (err) {
      setError("Could not reach the server. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-8 rounded-3xl border border-line bg-white p-6 sm:p-8">
      <h2 className="text-2xl font-bold">Create an event</h2>

      {/* Event details */}
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <Field label="Title" htmlFor="title">
          <input id="title" name="title" value={details.title} onChange={handleDetailChange} required maxLength={200} className={inputClass} />
        </Field>
        <Field label="Venue" htmlFor="venue">
          <input id="venue" name="venue" value={details.venue} onChange={handleDetailChange} required maxLength={200} className={inputClass} />
        </Field>
        <Field label="Date" htmlFor="event_date">
          <input id="event_date" name="event_date" type="date" value={details.event_date} onChange={handleDetailChange} required className={inputClass} />
        </Field>
        <Field label="Start time" htmlFor="start_time">
          <input id="start_time" name="start_time" type="time" value={details.start_time} onChange={handleDetailChange} required className={inputClass} />
        </Field>
        <Field label="Category" htmlFor="category">
          <select id="category" name="category" value={details.category} onChange={handleDetailChange} className={inputClass}>
            {CATEGORIES.map((category) => (
              <option key={category.value} value={category.value}>
                {category.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Seats per row (1–30)" htmlFor="seats_per_row">
          <input id="seats_per_row" name="seats_per_row" type="number" min="1" max="30" value={details.seats_per_row} onChange={handleDetailChange} required className={inputClass} />
        </Field>
        <div className="sm:col-span-2">
          <Field label="Description (optional)" htmlFor="description">
            <textarea id="description" name="description" rows={3} maxLength={2000} value={details.description} onChange={handleDetailChange} className={inputClass} />
          </Field>
        </div>
      </div>

      {/* Ticket tiers */}
      <div className="mt-8 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold">Ticket tiers</h3>
          <p className="text-sm text-muted">Tiers fill the venue from the front: the first tier gets row A.</p>
        </div>
        <Button variant="outline" onClick={addTier} disabled={tiers.length >= 4}>
          + Add tier
        </Button>
      </div>

      <ul className="mt-4 flex flex-col gap-3">
        {tiers.map((tier, index) => (
          <li key={tier.id} className="grid gap-3 rounded-2xl bg-ground p-4 sm:grid-cols-[1.4fr_1fr_1fr_0.8fr_auto] sm:items-end">
            <Field label={`Tier ${index + 1} name`} htmlFor={`${tier.id}-name`}>
              <input id={`${tier.id}-name`} value={tier.name} onChange={(e) => updateTier(tier.id, "name", e.target.value)} required maxLength={40} placeholder="e.g. Gold" className={inputClass} />
            </Field>
            <Field label="Price (₹)" htmlFor={`${tier.id}-price`}>
              <input id={`${tier.id}-price`} type="number" min="0" max="100000" value={tier.price} onChange={(e) => updateTier(tier.id, "price", e.target.value)} required className={inputClass} />
            </Field>
            <Field label="Seat colour" htmlFor={`${tier.id}-color`}>
              <div className="flex items-center gap-2">
                <span aria-hidden="true" className={`h-5 w-5 shrink-0 rounded-md ${COLORS.find((c) => c.value === tier.color)?.swatch}`} />
                <select id={`${tier.id}-color`} value={tier.color} onChange={(e) => updateTier(tier.id, "color", e.target.value)} className={inputClass}>
                  {COLORS.map((color) => (
                    <option key={color.value} value={color.value}>
                      {color.label}
                    </option>
                  ))}
                </select>
              </div>
            </Field>
            <Field label="Rows" htmlFor={`${tier.id}-rows`}>
              <input id={`${tier.id}-rows`} type="number" min="1" max="26" value={tier.rows} onChange={(e) => updateTier(tier.id, "rows", e.target.value)} required className={inputClass} />
            </Field>
            <div className="flex items-center justify-between gap-3 sm:flex-col sm:items-end">
              <span className="text-sm font-semibold text-ink-soft">{rowRanges[index]}</span>
              <Button variant="ghost" onClick={() => removeTier(tier.id)} disabled={tiers.length === 1} aria-label={`Remove tier ${index + 1}`}>
                Remove
              </Button>
            </div>
          </li>
        ))}
      </ul>

      {/* Summary and submit */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-6">
        <p className={totalRows > 26 ? "font-semibold text-brand-dark" : "text-ink-soft"}>
          {totalRows > 26
            ? `That's ${totalRows} rows. The most is 26 (A to Z).`
            : `${totalRows} rows × ${seatsPerRow} seats = ${totalSeats} seats`}
        </p>
        <Button type="submit" size="lg" disabled={saving || totalRows > 26}>
          {saving ? "Creating…" : "Create event"}
        </Button>
      </div>

      {error && (
        <p role="alert" className="mt-4 rounded-xl bg-brand/10 px-4 py-3 text-sm font-semibold text-brand-dark">
          {error}
        </p>
      )}
    </form>
  );
}

// A label on top of whatever input you put inside it
function Field({ label, htmlFor, children }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-sm font-semibold">
        {label}
      </label>
      {children}
    </div>
  );
}