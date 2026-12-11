import { formatDate, dateParts, formatPrice } from "@/lib/format";
import Button from "@/components/Button";

const posterStyles = [
  "bg-brand text-white",
  "bg-ink text-white",
  "bg-sun text-ink",
  "bg-tier-balcony text-white",
  "bg-tier-silver text-white",
  "bg-success text-white",
];

// "Sold out", "Only 3 left" or "26 seats left", with a matching colour
function stockInfo(seatsLeft, percentSold) {
  if (seatsLeft === 0) return { label: "Sold out", text: "text-ink", bar: "bg-ink" };
  if (percentSold >= 80) return { label: `Only ${seatsLeft} left`, text: "text-brand", bar: "bg-brand" };
  return { label: `${seatsLeft} seats left`, text: "text-success", bar: "bg-success" };
}

export default function EventCard({ event, index }) {
  const { month, day } = dateParts(event.event_date);
  const posterStyle = posterStyles[index % posterStyles.length];

  const percentSold =
  event.total_seats > 0 ? Math.round(((event.total_seats - event.seats_left) / event.total_seats) * 100) : 0;
  const stock = stockInfo(event.seats_left, percentSold);

  return (
    <article className="flex flex-col overflow-hidden rounded-3xl border border-line bg-white transition hover:-translate-y-1 hover:shadow-xl hover:shadow-ink/5">
      <div className={`${posterStyle} relative flex h-56 flex-col justify-between overflow-hidden p-5`}>
        <div aria-hidden="true" className="absolute -right-10 -top-10 h-36 w-36 rounded-full bg-white/10" />

        <div className="relative w-14 rounded-xl bg-white py-1.5 text-center text-ink">
          <p className="text-[11px] font-bold tracking-wide text-brand">{month}</p>
          <p className="font-display text-xl font-bold leading-none">{day}</p>
        </div>

        <p aria-hidden="true" className="relative line-clamp-2 font-display text-3xl font-bold leading-none tracking-tight">
          {event.title}
        </p>
      </div>

      <div className="flex flex-1 flex-col gap-1.5 p-5">
        <h3 className="text-lg font-semibold">{event.title}</h3>
        <p className="text-sm text-muted">
          {event.venue} · {formatDate(event.event_date)}
        </p>
        
        {/* How full it is (only when the API sent seat counts) */}
        {event.total_seats > 0 && (
          <div className="mt-3">
            <div className="flex justify-between text-xs font-semibold">
              <span className={stock.text}>{stock.label}</span>
              <span className="text-muted">{percentSold}% sold</span>
            </div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-ground">
              <div className={`h-full rounded-full ${stock.bar}`} style={{ width: `${percentSold}%` }} />
            </div>
          </div>
        )}

        <div className="mt-auto flex items-center justify-between pt-4">
          <p className="text-lg font-bold">{formatPrice(event.price)}</p>
          <Button href={`/events/${event.id}`}>View seats</Button>
        </div>
      </div>
    </article>
  );
}