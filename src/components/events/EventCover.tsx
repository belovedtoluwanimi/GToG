import Image from "next/image";
import { cn } from "@/lib/cn";
import { categoryPhoto } from "@/lib/imagery";

/**
 * Event artwork. Uses the organizer's uploaded cover when present; otherwise a category
 * photograph with a Grove tint, so every event has real imagery.
 */
export function EventCover({
  imageId,
  title,
  category,
  className,
  priority,
  showCategory = true,
  sizes = "(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw",
}: {
  imageId: string | null;
  title: string;
  category?: string;
  className?: string;
  priority?: boolean;
  showCategory?: boolean;
  sizes?: string;
}) {
  const src = imageId ? `/api/images/${imageId}` : categoryPhoto(category, title);
  return (
    <div className={cn("relative overflow-hidden bg-ink-800", className)}>
      <Image
        src={src}
        alt=""
        fill
        sizes={sizes}
        priority={priority}
        className="object-cover transition-transform duration-700 ease-[var(--ease-out-quint)] group-hover:scale-[1.04]"
      />
      {imageId ? null : <span aria-hidden className="absolute inset-0 bg-gradient-to-tr from-grove-900/55 via-ink-900/10 to-transparent mix-blend-multiply" />}
      {!imageId && category && showCategory ? (
        <span className="eyebrow absolute bottom-3 left-3.5 rounded-xs bg-ink-950/55 px-2 py-1 text-[0.6rem] text-ivory-50 backdrop-blur-sm">{category}</span>
      ) : null}
    </div>
  );
}
