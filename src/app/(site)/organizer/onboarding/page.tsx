import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { OnboardingForm } from "@/components/organizer/OnboardingForm";
import { LogoMark } from "@/components/brand/Logo";

export const metadata: Metadata = { title: "Become an organizer", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function OnboardingPage() {
  const user = await requireUser();
  if (user.organizerName) redirect("/organizer");
  return (
    <div className="container-page flex max-w-md flex-1 flex-col justify-center py-16">
      <LogoMark className="size-10" />
      <h1 className="mt-6 text-3xl font-semibold">Host events on Grove Ticket</h1>
      <p className="mt-3 leading-relaxed text-ink-500">
        Your organizer name is how guests will recognise you, for example your brand, collective or venue. Your attendee tickets stay in the same account.
      </p>
      <div className="mt-8">
        <OnboardingForm defaultName={user.name} />
      </div>
    </div>
  );
}
