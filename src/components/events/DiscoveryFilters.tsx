"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Search, X } from "lucide-react";
import { controlClass, Select } from "@/components/ui/Field";
import { Spinner } from "@/components/ui/Spinner";
import { cn } from "@/lib/cn";

export function DiscoveryFilters({ categories }: { categories: readonly string[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  const [q, setQ] = useState(params.get("q") ?? "");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  function update(patch: Record<string, string>) {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v && v !== "any") next.set(k, v);
      else next.delete(k);
    }
    next.delete("page");
    start(() => router.replace(`${pathname}${next.size ? `?${next}` : ""}`, { scroll: false }));
  }

  useEffect(() => () => clearTimeout(timer.current), []);

  const hasFilters = ["q", "category", "when", "price", "format", "sort"].some((k) => params.get(k));

  return (
    <form
      role="search"
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        clearTimeout(timer.current);
        update({ q });
      }}
    >
      <div className="relative">
        <label htmlFor="event-search" className="sr-only">
          Search events
        </label>
        <Search className="pointer-events-none absolute left-4 top-1/2 size-4.5 -translate-y-1/2 text-ink-400" aria-hidden />
        <input
          id="event-search"
          type="search"
          value={q}
          onChange={(e) => {
            const v = e.target.value;
            setQ(v);
            clearTimeout(timer.current);
            timer.current = setTimeout(() => update({ q: v.trim() }), 350);
          }}
          placeholder="Search events, venues or cities"
          className={cn(controlClass, "h-13 rounded-lg pl-11 pr-11 text-base")}
          autoComplete="off"
        />
        <span className="absolute right-4 top-1/2 -translate-y-1/2 text-ink-400">{pending ? <Spinner className="size-4" /> : null}</span>
      </div>
      <div className="-mx-5 flex items-center gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
        <FilterSelect label="Category" value={params.get("category") ?? ""} onChange={(v) => update({ category: v })}>
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </FilterSelect>
        <FilterSelect label="Date" value={params.get("when") ?? "any"} onChange={(v) => update({ when: v })}>
          <option value="any">Any date</option>
          <option value="today">Next 24 hours</option>
          <option value="week">Next 7 days</option>
          <option value="month">Next 30 days</option>
        </FilterSelect>
        <FilterSelect label="Price" value={params.get("price") ?? "any"} onChange={(v) => update({ price: v })}>
          <option value="any">Any price</option>
          <option value="free">Free</option>
          <option value="paid">Paid</option>
        </FilterSelect>
        <FilterSelect label="Format" value={params.get("format") ?? "any"} onChange={(v) => update({ format: v })}>
          <option value="any">In person & online</option>
          <option value="in_person">In person</option>
          <option value="online">Online</option>
        </FilterSelect>
        <FilterSelect label="Sort" value={params.get("sort") ?? "soonest"} onChange={(v) => update({ sort: v === "soonest" ? "" : v })}>
          <option value="soonest">Soonest first</option>
          <option value="newest">Recently added</option>
          <option value="price">Lowest price</option>
        </FilterSelect>
        {hasFilters ? (
          <button
            type="button"
            onClick={() => {
              setQ("");
              start(() => router.replace(pathname, { scroll: false }));
            }}
            className="inline-flex h-9 items-center gap-1 rounded-md px-2.5 text-sm font-medium text-ink-600 hover:bg-ivory-200 hover:text-ink-900"
          >
            <X className="size-3.5" aria-hidden /> Clear
          </button>
        ) : null}
      </div>
    </form>
  );
}

function FilterSelect({ label, value, onChange, children }: { label: string; value: string; onChange: (v: string) => void; children: React.ReactNode }) {
  return (
    <Select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="h-9 w-auto shrink-0 rounded-full bg-ivory-50 py-0 pl-3.5 pr-9 text-sm font-medium"
    >
      {children}
    </Select>
  );
}
