import { Suspense } from "react";
import Link from "next/link";
import Form from "next/form";
import EventCard from "@/components/EventCard";
import { FilterPanel, SortSelect } from "@/components/explore/ExploreControls";
import { searchEvents } from "@/lib/events";
import { CATEGORY_CHIPS, PAGE_SIZE, apiQuery, exploreHref, readFilters } from "@/lib/explore";

export const metadata = { title: "Explore events" };

export default function ExplorePage({ searchParams }) {
  return (
    <main className="mx-auto max-w-7xl px-6 pb-16 pt-10">
      <Suspense fallback={<ExploreSkeleton />}>
        <ExploreResults searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

// Everything that depends on the filters in the address bar
async function ExploreResults({ searchParams }) {
  const filters = readFilters(await searchParams);
  const results = await searchEvents(apiQuery(filters));

  // We asked for one more than we show: if it came back, there are more events
  const hasMore = results !== null && results.length > filters.show;
  const events = results?.slice(0, filters.show) ?? [];

  const categoryLabel = CATEGORY_CHIPS.find((chip) => chip.value === filters.category).label;
  const heading = filters.q
    ? `Results for “${filters.q}”`
    : filters.category
      ? `${categoryLabel} in Mumbai`
      : "Explore events in Mumbai";
  const isFiltered = exploreHref(filters) !== "/explore";

  return (
    <>
      <nav aria-label="Breadcrumb" className="text-sm text-muted">
        <Link href="/" className="hover:text-ink">Home</Link> / Explore
      </nav>

      <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
        <h1 className="font-display text-4xl font-bold tracking-tight sm:text-5xl">{heading}</h1>
        <SortSelect key={exploreHref(filters)} filters={filters} />
      </div>

      {/* Search keeps the other filters (they ride along as hidden fields) */}
      <Form action="/explore" scroll={false} role="search" className="mt-6 flex max-w-xl items-center gap-2 rounded-2xl border border-line bg-white p-1.5 pl-4 focus-within:border-ink">
        <label htmlFor="explore-search" className="sr-only">Search events</label>
        <input
          key={filters.q}
          id="explore-search"
          name="q"
          type="search"
          defaultValue={filters.q}
          placeholder="Search by event or venue"
          maxLength={100}
          className="min-w-0 flex-1 bg-transparent py-2 text-[15px] outline-none placeholder:text-muted"
        />
        {filters.category && <input type="hidden" name="category" value={filters.category} />}
        {filters.when !== "upcoming" && <input type="hidden" name="when" value={filters.when} />}
        {filters.max !== null && <input type="hidden" name="max" value={filters.max} />}
        {filters.sort !== "date" && <input type="hidden" name="sort" value={filters.sort} />}
        <button type="submit" className="h-10 rounded-xl bg-ink px-4 text-sm font-semibold text-white hover:bg-ink-soft">
          Search
        </button>
      </Form>

      {/* Category chips: plain links, so they work even before JavaScript loads */}
      <div className="mt-5 flex flex-wrap gap-2">
        {CATEGORY_CHIPS.map((chip) => {
          const active = filters.category === chip.value;
          return (
            <Link
              key={chip.value}
              href={exploreHref(filters, { category: chip.value })}
              scroll={false}
              aria-current={active ? "true" : undefined}
              className={`rounded-full border px-4 py-2 text-sm font-semibold transition-colors ${
                active ? "border-ink bg-ink text-white" : "border-line bg-white text-ink hover:border-ink"
              }`}
            >
              {chip.label}
            </Link>
          );
        })}
      </div>

      <div className="mt-8 grid items-start gap-8 lg:grid-cols-[260px_1fr]">
        {/* key: a fresh panel whenever the filters change (so the slider resets after "Clear all") */}
        <FilterPanel key={exploreHref(filters)} filters={filters} />

        <section aria-label="Events">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted">
            <p aria-live="polite">
              {results === null
                ? ""
                : `Showing ${events.length} ${events.length === 1 ? "event" : "events"}`}
            </p>
            {isFiltered && (
              <Link href="/explore" scroll={false} className="font-semibold text-brand hover:text-brand-dark">
                Clear all filters
              </Link>
            )}
          </div>

          {results === null && (
            <p className="mt-6 rounded-2xl bg-brand/10 p-6 font-semibold text-brand-dark">
              Could not load events. Please try again later.
            </p>
          )}

          {results !== null && events.length === 0 && (
            <div className="mt-6 rounded-3xl border border-line bg-white p-10 text-center">
              <p className="font-display text-2xl font-bold">No events match</p>
              <p className="mt-2 text-muted">Try another date, a higher price, or a different category.</p>
              <Link href="/explore" scroll={false} className="mt-6 inline-block rounded-xl bg-ink px-5 py-3 font-semibold text-white">
                Clear all filters
              </Link>
            </div>
          )}

          {events.length > 0 && (
            <div className="mt-4 grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
              {events.map((event, index) => (
                <EventCard key={event.id} event={event} index={index} />
              ))}
            </div>
          )}

          {hasMore && (
            <div className="mt-10 text-center">
              <Link
                href={exploreHref(filters, { show: filters.show + PAGE_SIZE })}
                scroll={false}
                className="inline-block rounded-xl border border-ink px-7 py-3 font-semibold hover:bg-ink hover:text-white"
              >
                Show more events
              </Link>
            </div>
          )}
        </section>
      </div>
    </>
  );
}

// Grey boxes while the first results load
function ExploreSkeleton() {
  return (
    <>
      <div className="h-4 w-32 animate-pulse rounded bg-line" />
      <div className="mt-4 h-12 w-80 max-w-full animate-pulse rounded-lg bg-line" />
      <div className="mt-8 grid gap-8 lg:grid-cols-[260px_1fr]">
        <div className="h-72 animate-pulse rounded-3xl bg-line" />
        <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-96 animate-pulse rounded-3xl bg-line" />
          ))}
        </div>
      </div>
    </>
  );
}