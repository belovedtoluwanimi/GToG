import { headers } from "next/headers";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";

/** Pages that open with a dark, full-bleed hero get the dark header. */
const DARK_HEADER = new Set(["/", "/organize"]);

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const path = ((await headers()).get("x-grove-path") ?? "").split("?")[0];
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader tone={DARK_HEADER.has(path) ? "dark" : "light"} />
      <main id="main" className="flex flex-1 flex-col">
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
