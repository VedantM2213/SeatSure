// "2026-12-11" → "11 Dec"
function shortDate(day) {
  return new Date(day).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
}

// A bar for each of the last 14 days. Today's bar is coral, the rest are ink.
export default function SalesChart({ daily }) {
  const most = Math.max(...daily.map((day) => day.tickets), 1);
  const total = daily.reduce((sum, day) => sum + day.tickets, 0);

  return (
    <section className="rounded-3xl border border-line bg-white p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-xl font-bold">Tickets sold per day</h2>
        <span className="text-sm text-muted">Last 14 days · {total} tickets</span>
      </div>

      <div
        role="img"
        aria-label={`Bar chart of tickets sold per day. ${total} tickets in the last 14 days, ${daily.at(-1).tickets} today.`}
        className="mt-6 flex h-56 items-end gap-1.5 border-b border-line sm:gap-2"
      >
        {daily.map((day, index) => {
          const isToday = index === daily.length - 1;
          return (
            <div key={day.day} className="group relative flex h-full flex-1 items-end">
              <div
                className={`w-full rounded-t-md ${isToday ? "bg-brand" : "bg-ink"} ${day.tickets === 0 ? "opacity-20" : ""}`}
                style={{ height: `${Math.max((day.tickets / most) * 100, 2)}%` }}
              />
              {/* The number, shown when you hover over a bar */}
              <span className="pointer-events-none absolute -top-7 left-1/2 hidden -translate-x-1/2 rounded-md bg-ink px-2 py-1 text-xs font-semibold whitespace-nowrap text-white group-hover:block">
                {day.tickets} · {shortDate(day.day)}
              </span>
            </div>
          );
        })}
      </div>

      <div className="mt-2 flex justify-between text-xs text-muted">
        <span>{shortDate(daily[0].day)}</span>
        <span>{shortDate(daily[7].day)}</span>
        <span>Today</span>
      </div>
    </section>
  );
}