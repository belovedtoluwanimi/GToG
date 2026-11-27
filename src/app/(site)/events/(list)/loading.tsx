import { EventCardSkeleton } from "@/components/events/EventCard";

export default function Loading() {
  return (
    <div className="container-page py-10 md:py-14" aria-busy="true" aria-label="Loading events">
      <div className="skeleton h-10 w-64" />
      <div className="skeleton mt-3 h-4 w-80" />
      <div className="skeleton mt-8 h-13 w-full rounded-lg" />
      <div className="mt-3 flex gap-2">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="skeleton h-9 w-32 rounded-full" />
        ))}
      </div>
      <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <EventCardSkeleton key={i} />
        ))}
      </div>
    </div>
  );
}
