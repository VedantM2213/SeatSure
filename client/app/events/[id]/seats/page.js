import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import SeatPicker from "@/components/SeatPicker";
import { API_URL } from "@/lib/api";
import { formatDate, formatTime } from "@/lib/format";

export const metadata = { title: "Pick your seats" };

export default function SeatsPage({ params }) {
  return (
    <main>
      <Suspense fallback={<SeatsSkeleton />}>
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
    return <p className="mx-auto max-w-7xl px-6 py-16 text-brand-dark">Could not load this event. Please try again later.</p>;
  }

  if (!res.ok) {
    notFound();
  }

  const event = await res.json();

  return (
    <>
      {/* Event strip */}
      <div className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-7xl items-center gap-4 px-6 py-4">
          <Link
            href={`/events/${event.id}`}
            aria-label="Back to event"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-line hover:border-ink"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
              <path d="M15 18l-6-6 6-6" />
            </svg>
          </Link>
          <div className="min-w-0">
            <h1 className="truncate text-xl font-bold">{event.title}</h1>
            <p className="truncate text-sm text-muted">
              {formatDate(event.event_date)} · {formatTime(event.start_time)} · {event.venue}
            </p>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-6 py-8">
        <SeatPicker event={event} />
      </div>
    </>
  );
}

function SeatsSkeleton() {
  return (
    <>
      <div className="h-[77px] border-b border-line bg-white" />
      <div className="mx-auto grid max-w-7xl gap-8 px-6 py-8 lg:grid-cols-[1fr_360px]">
        <div className="h-[520px] animate-pulse rounded-3xl bg-line" />
        <div className="h-80 animate-pulse rounded-3xl bg-line" />
      </div>
    </>
  );
}