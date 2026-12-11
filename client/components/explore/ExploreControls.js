"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { MAX_PRICE, SORT_OPTIONS, WHEN_OPTIONS, exploreHref } from "@/lib/explore";

// Go to the Explore page with some filters changed, without jumping to the top
function useFilterNavigation(filters) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function go(changes) {
    startTransition(() => {
      router.push(exploreHref(filters, changes), { scroll: false });
    });
  }

  return { go, isPending };
}

// The "Sort by" dropdown
export function SortSelect({ filters }) {
  const { go } = useFilterNavigation(filters);
  const [sort, setSort] = useState(filters.sort); // show the new choice straight away

  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-muted">Sort by</span>
      <select
        value={sort}
        onChange={(e) => {
          setSort(e.target.value);
          go({ sort: e.target.value });
        }}
        className="h-11 rounded-xl border border-line bg-white px-3 font-semibold"
      >
        {SORT_OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </select>
    </label>
  );
}

// Date and price filters
export function FilterPanel({ filters }) {
  const { go, isPending } = useFilterNavigation(filters);
  const [when, setWhen] = useState(filters.when); // show the new choice straight away
  const [price, setPrice] = useState(filters.max ?? MAX_PRICE);
  const timerRef = useRef(null);

  // Stop a waiting price update if the panel goes away
  useEffect(() => () => clearTimeout(timerRef.current), []);

  // Dragging the slider fires many changes: wait until it's still for 400 ms, then filter once
  function handlePriceChange(e) {
    const value = Number(e.target.value);
    setPrice(value);
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      go({ max: value >= MAX_PRICE ? null : value });
    }, 400);
  }

  return (
    <aside className="rounded-3xl border border-line bg-white p-6" aria-busy={isPending}>
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">Filters</h2>
        {isPending && <span className="text-sm text-muted">Updating…</span>}
      </div>

      <fieldset className="mt-6">
        <legend className="text-xs font-semibold tracking-wider text-muted">DATE</legend>
        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-3 lg:flex-col">
          {WHEN_OPTIONS.map((option) => (
            <label key={option.value} className="flex items-center gap-2.5 text-[15px]">
              <input
                type="radio"
                name="when"
                value={option.value}
                checked={when === option.value}
                onChange={() => {
                  setWhen(option.value);
                  go({ when: option.value });
                }}
                className="h-[18px] w-[18px] accent-brand"
              />
              {option.label}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="mt-7">
        <legend className="text-xs font-semibold tracking-wider text-muted">PRICE</legend>
        <input
          type="range"
          min="0"
          max={MAX_PRICE}
          step="100"
          value={price}
          onChange={handlePriceChange}
          aria-label="Maximum ticket price"
          aria-valuetext={price >= MAX_PRICE ? "Any price" : `Up to ${price} rupees`}
          className="mt-4 w-full accent-brand"
        />
        <div className="mt-2 flex justify-between text-sm text-muted">
          <span>Free</span>
          <span className="font-semibold text-ink">
            {price >= MAX_PRICE ? "Any price" : price === 0 ? "Free only" : `Up to ₹${price.toLocaleString("en-IN")}`}
          </span>
        </div>
      </fieldset>
    </aside>
  );
}