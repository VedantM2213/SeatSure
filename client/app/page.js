export default async function HomePage() {
  const res = await fetch("http://localhost:4000/api/events", { cache: "no-store" });
  const events = await res.json();

  return (
    <main className="min-h-screen bg-stone-50 px-6 py-12">
      <div className="mx-auto max-w-5xl">
        <h1 className="text-4xl font-bold text-stone-900">Upcoming events</h1>
        <p className="mt-2 text-stone-600">Pick an event and choose your exact seat.</p>

        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {events.map((event) => (
            <div key={event.id} className="rounded-xl border border-stone-200 bg-white p-5">
              <h2 className="text-xl font-semibold text-stone-900">{event.title}</h2>
              <p className="mt-2 text-stone-600">{event.venue}</p>
              <p className="text-stone-600">{event.event_date}</p>
              <p className="mt-4 text-lg font-bold text-stone-900">
                {event.price === 0 ? "Free" : `₹${event.price}`}
              </p>
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}