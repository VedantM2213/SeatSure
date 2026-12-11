// Everything the Explore page's filters can be, in one place.
// Used by the page (on the server) and the filter panel (in the browser).

export const CATEGORY_CHIPS = [
  { value: "", label: "All" },
  { value: "music", label: "Music" },
  { value: "comedy", label: "Comedy" },
  { value: "theatre", label: "Theatre" },
  { value: "sports", label: "Sports" },
  { value: "talks", label: "Talks" },
  { value: "other", label: "Other" },
];

export const WHEN_OPTIONS = [
  { value: "upcoming", label: "Any date" },
  { value: "today", label: "Today" },
  { value: "weekend", label: "This weekend" },
  { value: "month", label: "Next 30 days" },
];

export const SORT_OPTIONS = [
  { value: "date", label: "Date: soonest" },
  { value: "price", label: "Price: lowest" },
  { value: "popular", label: "Selling fastest" },
];

export const MAX_PRICE = 5000; // the slider's top end means "any price"
export const PAGE_SIZE = 12;

const DEFAULTS = { q: "", category: "", when: "upcoming", max: null, sort: "date", show: PAGE_SIZE };

// Read the filters from the address bar. Anything unknown falls back to the default.
export function readFilters(searchParams) {
  const pick = (name, options) => {
    const value = searchParams[name];
    return options.some((option) => option.value === value) ? value : DEFAULTS[name];
  };
  const wholeNumber = (name, min, max) => {
    const value = Number(searchParams[name]);
    return Number.isInteger(value) && value >= min && value <= max ? value : DEFAULTS[name];
  };

  return {
    q: typeof searchParams.q === "string" ? searchParams.q.trim().slice(0, 100) : "",
    category: pick("category", CATEGORY_CHIPS),
    when: pick("when", WHEN_OPTIONS),
    max: wholeNumber("max", 0, MAX_PRICE - 1),
    sort: pick("sort", SORT_OPTIONS),
    show: wholeNumber("show", PAGE_SIZE, 96),
  };
}

// The Explore address for these filters, with some changed: exploreHref(filters, { when: "today" })
// Defaults are left out, so the address stays short: /explore?category=music
export function exploreHref(filters, changes = {}) {
  const next = { ...filters, show: DEFAULTS.show, ...changes };
  const params = new URLSearchParams();

  for (const [name, value] of Object.entries(next)) {
    if (value !== DEFAULTS[name] && value !== "" && value !== null) {
      params.set(name, value);
    }
  }

  const query = params.toString();
  return query ? `/explore?${query}` : "/explore";
}

// The same filters, in the shape the API wants. We ask for one extra event to know if there are more.
export function apiQuery(filters) {
  const params = new URLSearchParams({ when: filters.when, sort: filters.sort, limit: filters.show + 1 });
  if (filters.q) params.set("q", filters.q);
  if (filters.category) params.set("category", filters.category);
  if (filters.max !== null) params.set("max_price", filters.max);
  return params.toString();
}