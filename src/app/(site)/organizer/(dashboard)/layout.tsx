import { requireOrganizer } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function OrganizerLayout({ children }: { children: React.ReactNode }) {
  await requireOrganizer();
  return <div className="flex flex-1 flex-col bg-ivory-100">{children}</div>;
}
