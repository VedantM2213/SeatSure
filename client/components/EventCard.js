import Link from "next/link";
import { formatDate, dateParts, formatPrice } from "@/lib/format";

const bandColors = ["bg-orange-100", "bg-sky-100", "bg-lime-100", "bg-rose-100"];

export default function EventCard({ event }) {
  const { month, day } = dateParts(event.event_date);
  const bandColor = bandColors[event.id % bandColors.length];

  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white">
      <div className={`${bandColor} p-5`}>
        <div className="w-16 rounded-lg bg-white py-2 text-center">
          <p className="text-xs font-bold tracking-wide text-orange-700">{month}</p>
          <p className="text-2xl font-bold leading-tight">{day}</p>
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-2 p-5">
        <h2 className="text-xl font-semibold">{event.title}</h2>
        <p className="text-stone-600">{event.venue}</p>
        <p className="text-stone-600">{formatDate(event.event_date)}</p>

        <div className="mt-auto flex items-center justify-between pt-4">
          <p className="text-lg font-bold">{formatPrice(event.price)}</p>
          <Link
            href={`/events/${event.id}`}
            className="rounded-lg bg-orange-600 px-4 py-2 font-semibold text-white hover:bg-orange-700"
          >
            View seats
          </Link>
        </div>
      </div>
    </article>
  );
}