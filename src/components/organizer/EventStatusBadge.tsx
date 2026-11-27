import { Badge } from "@/components/ui/Badge";
import { nowMs } from "@/lib/clock";

export function EventStatusBadge({ status, startsAt, endsAt }: { status: "draft" | "published"; startsAt: Date; endsAt: Date }) {
  const now = nowMs();
  if (status === "draft") return <Badge tone="warning">Draft</Badge>;
  if (endsAt.getTime() <= now) return <Badge>Ended</Badge>;
  if (startsAt.getTime() <= now) return <Badge tone="live" dot>Happening now</Badge>;
  return <Badge tone="success" dot>On sale</Badge>;
}
