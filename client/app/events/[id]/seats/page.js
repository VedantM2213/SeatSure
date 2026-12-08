import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import SeatPicker from "@/components/SeatPicker";
import { API_URL } from "@/lib/api";
import { formatDate, formatPrice } from "@/lib/format";

export const metadata = { title: "Pick your seats" };

export default function SeatsPage({ params }) {
  return (
    <main className="mx-auto max-w-5xl px-6 py-10">
      <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-stone-200" />}>
        <SeatsPageContent params={params} />
      </Suspense>
    </main>
  );
}

async function SeatsPageContent({ params }) {
  const { id } = await params;

  let res;

  try {
    res = await fetch(`${API_URL}/api/events/${id}`, { cache: "no-store" });
  } catch (err) {
    return <p className="text-red-700">Could not load this event. Please try again later.</p>;
  }

  if (!res.ok) {
    notFound();
  }

  const event = await res.json();

  return (
    <>
      <Link
        href={`/events/${event.id}`}
        className="text-sm font-semibold text-orange-700 hover:text-orange-800"
      >
        ← Back to event
      </Link>

      <h1 className="mt-4 text-3xl font-bold sm:text-4xl">{event.title}</h1>
      <p className="mt-2 text-stone-600">
        {event.venue} · {formatDate(event.event_date)} · {formatPrice(event.price)} per seat
      </p>

      <SeatPicker event={event} />
    </>
  );
}