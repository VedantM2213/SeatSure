import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import Button from "@/components/Button";
import { API_URL } from "@/lib/api";
import { formatCategory, formatDate, formatPrice, formatTime } from "@/lib/format";

export const metadata = { title: "Event details" };

const tierSwatches = {
  gold: "bg-tier-gold",
  silver: "bg-tier-silver",
  balcony: "bg-tier-balcony",
};

export default function EventPage({ params }) {
  return (
    <main>
      <Suspense fallback={<EventSkeleton />}>
        <EventDetails params={params} />
      </Suspense>
    </main>
  );
}

async function EventDetails({ params }) {
  const { id } = await params;

  let res;

  try {
    res = await fetch(`${API_URL}/api/events/${id}`, { cache: "no-store" });
  } catch (err) {
    return <p className="mx-auto max-w-7xl px-6 py-16 text-brand-dark">Could not load this event. Please try again later.</p>;
  }

  // Keep notFound() OUTSIDE the try/catch
  if (!res.ok) {
    notFound();
  }

  const event = await res.json();

  const totalSeats = event.tiers.reduce((sum, tier) => sum + tier.total_seats, 0);
  const seatsLeft = event.tiers.reduce((sum, tier) => sum + tier.seats_left, 0);
  const soldOut = seatsLeft === 0;
  const fewLeft = !soldOut && seatsLeft <= totalSeats * 0.2;

  return (
    <>
      {/* Dark hero */}
      <section className="bg-ink text-white">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-6 py-12 lg:grid-cols-[380px_1fr] lg:gap-14 lg:py-16">
          <Poster title={event.title} />

          <div>
            <Link href="/#events" className="text-sm font-semibold text-white/70 hover:text-white">
              ← All events
            </Link>

            <div className="mt-5 flex flex-wrap gap-2">
              <span className="rounded-full bg-white/15 px-3 py-1.5 text-sm font-semibold">{formatCategory(event.category)}</span>
              {soldOut && <span className="rounded-full bg-brand px-3 py-1.5 text-sm font-semibold">Sold out</span>}
              {fewLeft && <span className="rounded-full bg-sun px-3 py-1.5 text-sm font-semibold text-ink">Selling fast</span>}
            </div>

            <h1 className="mt-5 text-5xl font-bold leading-[0.95] sm:text-6xl lg:text-7xl">{event.title}</h1>

            <dl className="mt-8 grid gap-5 sm:grid-cols-3">
              <InfoItem label="Date" value={formatDate(event.event_date)} />
              <InfoItem label="Starts at" value={formatTime(event.start_time)} />
              <InfoItem label="Venue" value={event.venue} />
            </dl>

            {!soldOut && (
              <div className="mt-10">
                <Button href={`/events/${event.id}/seats`} size="lg">
                  Choose your seats
                </Button>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Tiers, about, booking box */}
      <div className="mx-auto grid max-w-7xl items-start gap-10 px-6 py-12 lg:grid-cols-[1fr_360px]">
        <div className="flex flex-col gap-12">
          <section>
            <h2 className="text-3xl font-bold">Ticket types</h2>
            <ul className="mt-5 flex flex-col gap-3">
              {event.tiers.map((tier) => (
                <li key={tier.id} className="flex flex-wrap items-center gap-4 rounded-2xl border border-line bg-white px-5 py-4">
                  <span aria-hidden="true" className={`h-4 w-4 shrink-0 rounded ${tierSwatches[tier.color]}`} />
                  <div className="min-w-0 flex-1">
                    <p className="text-lg font-semibold">{tier.name}</p>
                    <p className="text-sm text-muted">{tier.total_seats} seats</p>
                  </div>
                  <TierAvailability seatsLeft={tier.seats_left} totalSeats={tier.total_seats} />
                  <p className="w-24 text-right text-xl font-bold">{formatPrice(tier.price)}</p>
                </li>
              ))}
            </ul>
          </section>

          {event.description && (
            <section>
              <h2 className="text-3xl font-bold">About the event</h2>
              <p className="mt-4 max-w-2xl whitespace-pre-line text-lg leading-relaxed text-ink-soft">{event.description}</p>
            </section>
          )}
        </div>

        <aside className="rounded-3xl border border-line bg-white p-7 shadow-xl shadow-ink/5 lg:sticky lg:top-24">
          <p className="text-sm text-muted">Tickets from</p>
          <p className="font-display text-4xl font-bold">{formatPrice(event.price)}</p>

          <dl className="mt-6 flex flex-col gap-3 text-[15px]">
            <div className="flex justify-between gap-4">
              <dt className="text-ink-soft">Date</dt>
              <dd className="font-semibold">{formatDate(event.event_date)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-ink-soft">Seats left</dt>
              <dd className={`font-semibold ${fewLeft || soldOut ? "text-brand-dark" : ""}`}>
                {seatsLeft} of {totalSeats}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-ink-soft">Max per booking</dt>
              <dd className="font-semibold">6 seats</dd>
            </div>
          </dl>

          {soldOut ? (
            <p className="mt-6 rounded-xl bg-ground py-4 text-center font-semibold text-ink-soft">Sold out</p>
          ) : (
            <Button href={`/events/${event.id}/seats`} size="lg" className="mt-6 w-full">
              Choose seats
            </Button>
          )}

          <p className="mt-5 flex gap-2.5 rounded-xl bg-success/10 p-3.5 text-sm leading-relaxed text-success">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" className="shrink-0">
              <path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z" />
              <path d="m9 12 2 2 4-4" />
            </svg>
            Pick your exact seat. Two people can never book the same one.
          </p>
        </aside>
      </div>
    </>
  );
}

// The big coral poster on the left of the hero
function Poster({ title }) {
  return (
    <div className="relative hidden aspect-[4/5] w-full max-w-[380px] flex-col justify-end overflow-hidden rounded-[28px] bg-brand p-8 md:flex">
      <div aria-hidden="true" className="absolute -left-20 -top-20 h-80 w-80 rounded-full bg-black/25" />
      <div aria-hidden="true" className="absolute right-10 top-16 h-28 w-28 rounded-full border-[3px] border-sun" />
      <p aria-hidden="true" className="relative line-clamp-3 font-display text-5xl font-bold leading-[0.95] tracking-tight">
        {title}
      </p>
    </div>
  );
}

// One "label + value" pair in the hero
function InfoItem({ label, value }) {
  return (
    <div>
      <dt className="text-sm text-white/60">{label}</dt>
      <dd className="mt-1 text-lg font-semibold">{value}</dd>
    </div>
  );
}

// "Available", "Few left" or "Sold out" for one tier
function TierAvailability({ seatsLeft, totalSeats }) {
  if (seatsLeft === 0) {
    return <span className="text-sm font-semibold text-muted">Sold out</span>;
  }
  if (seatsLeft <= totalSeats * 0.2) {
    return <span className="text-sm font-semibold text-brand-dark">{seatsLeft} left</span>;
  }
  return <span className="text-sm font-semibold text-success">Available</span>;
}

// Shown while the event loads
function EventSkeleton() {
  return (
    <>
      <div className="h-[520px] animate-pulse bg-ink/90" />
      <div className="mx-auto max-w-7xl px-6 py-12">
        <div className="h-64 animate-pulse rounded-3xl bg-line" />
      </div>
    </>
  );
}