import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { API_URL } from "@/lib/api";
import { formatDate, formatPrice } from "@/lib/format";

export const metadata = { title: "Event details" };

export default function EventPage({ params }) {
  return (
    <main className="mx-auto max-w-5xl px-6 py-10">
      <Link href="/" className="text-sm font-semibold text-orange-700 hover:text-orange-800">
        ← All events
      </Link>

      <Suspense fallback={<div className="mt-6 h-64 animate-pulse rounded-2xl bg-stone-200" />}>
        <EventDetails params={params} />
      </Suspense>
    </main>
  );
}

async function EventDetails({ params }) {
  const { id } = await params;

  let eventRes;
  let seatsRes;

  try {
    [eventRes, seatsRes] = await Promise.all([
      fetch(`${API_URL}/api/events/${id}`, { cache: "no-store" }),
      fetch(`${API_URL}/api/events/${id}/seats`, { cache: "no-store" }),
    ]);
  } catch (err) {
    return <p className="mt-6 text-red-700">Could not load this event. Please try again later.</p>;
  }

  // Keep notFound() OUTSIDE the try/catch (explained below)
  if (!eventRes.ok) {
    notFound();
  }

  const event = await eventRes.json();
  const seats = await seatsRes.json();

  const totalSeats = seats.length;
  const seatsLeft = seats.filter((seat) => !seat.is_booked).length;

  return (
    <div className="mt-6 grid gap-8 lg:grid-cols-3">
      <section className="lg:col-span-2">
        <h1 className="text-4xl font-bold">{event.title}</h1>

        <dl className="mt-6 grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-stone-200 bg-white p-4">
            <dt className="text-sm text-stone-500">Date</dt>
            <dd className="mt-1 font-semibold">{formatDate(event.event_date)}</dd>
          </div>
          <div className="rounded-xl border border-stone-200 bg-white p-4">
            <dt className="text-sm text-stone-500">Venue</dt>
            <dd className="mt-1 font-semibold">{event.venue}</dd>
          </div>
          <div className="rounded-xl border border-stone-200 bg-white p-4">
            <dt className="text-sm text-stone-500">Price per seat</dt>
            <dd className="mt-1 font-semibold">{formatPrice(event.price)}</dd>
          </div>
          <div className="rounded-xl border border-stone-200 bg-white p-4">
            <dt className="text-sm text-stone-500">Seats left</dt>
            <dd className="mt-1 font-semibold">
              {seatsLeft} of {totalSeats}
            </dd>
          </div>
        </dl>
      </section>

      <aside className="h-fit rounded-2xl border border-stone-200 bg-white p-6">
        <p className="text-sm text-stone-500">From</p>
        <p className="text-3xl font-bold">{formatPrice(event.price)}</p>

        {seatsLeft > 0 ? (
          <Link
            href={`/events/${event.id}/seats`}
            className="mt-6 block rounded-lg bg-orange-600 py-3 text-center font-semibold text-white hover:bg-orange-700"
          >
            Select seats
          </Link>
        ) : (
          <p className="mt-6 rounded-lg bg-stone-100 py-3 text-center font-semibold text-stone-600">
            Sold out
          </p>
        )}
      </aside>
    </div>
  );
}