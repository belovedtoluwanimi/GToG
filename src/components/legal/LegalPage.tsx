import Link from "next/link";
import { LEGAL_LAST_UPDATED, supportEmail } from "@/lib/config";

/** Shared shell for the Privacy Policy and Terms of Service. */
export function LegalPage({ eyebrow, title, intro, children }: { eyebrow: string; title: string; intro: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="container-page py-12 md:py-16">
      <article className="mx-auto max-w-3xl">
        <p className="eyebrow text-grove-700">{eyebrow}</p>
        <h1 className="mt-2 text-4xl font-semibold tracking-tight md:text-5xl">{title}</h1>
        <p className="mt-3 text-sm text-ink-500">Last updated {LEGAL_LAST_UPDATED}</p>
        <div className="mt-6 text-lg leading-relaxed text-ink-600">{intro}</div>
        <div className="mt-10 space-y-10 text-ink-700 [&_a]:font-medium [&_a]:text-grove-700 [&_a:hover]:text-grove-800 [&_li]:mt-2 [&_p+p]:mt-3 [&_p]:leading-relaxed [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5">
          {children}
        </div>
        <p className="mt-14 border-t border-ink-100 pt-6 text-sm text-ink-500">
          See also our <Link href="/privacy" className="font-medium text-grove-700 hover:text-grove-800">Privacy Policy</Link> and{" "}
          <Link href="/terms" className="font-medium text-grove-700 hover:text-grove-800">Terms of Service</Link>.
        </p>
      </article>
    </div>
  );
}

export function LegalSection({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24">
      <h2 className="text-2xl font-semibold tracking-tight text-ink-900">{title}</h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

/** "email us at x" when SUPPORT_EMAIL is set, otherwise a neutral fallback. */
export function ContactLine() {
  const email = supportEmail();
  return email ? (
    <>
      email us at <a href={`mailto:${email}`}>{email}</a>
    </>
  ) : (
    <>contact us by replying to any email you have received from Grove Ticket</>
  );
}
