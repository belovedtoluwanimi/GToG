import "server-only";
import { emailEnabled, SITE_NAME } from "./config";

type Mail = { to: string; subject: string; text: string; html: string };

export type SendResult = { sent: true } | { sent: false; reason: "not_configured" | "provider_error" };

/**
 * Sends transactional email through Resend's HTTP API when RESEND_API_KEY and
 * EMAIL_FROM are configured. In development without configuration, the message
 * is printed to the server console so flows remain testable.
 */
export async function sendEmail(mail: Mail): Promise<SendResult> {
  if (!emailEnabled()) {
    if (process.env.NODE_ENV !== "production") {
      console.info(`\n[email:dev] To: ${mail.to}\nSubject: ${mail.subject}\n\n${mail.text}\n`);
    }
    return { sent: false, reason: "not_configured" };
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ from: process.env.EMAIL_FROM, to: [mail.to], subject: mail.subject, text: mail.text, html: mail.html }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      console.error("[email] provider rejected message", res.status, await res.text().catch(() => ""));
      return { sent: false, reason: "provider_error" };
    }
    return { sent: true };
  } catch (err) {
    console.error("[email] send failed", err);
    return { sent: false, reason: "provider_error" };
  }
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export function layoutEmail(opts: { heading: string; body: string; cta?: { label: string; url: string }; footnote?: string }): Mail["html"] {
  const cta = opts.cta
    ? `<p style="margin:28px 0"><a href="${escapeHtml(opts.cta.url)}" style="background:#0B7A53;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600;display:inline-block">${escapeHtml(opts.cta.label)}</a></p>`
    : "";
  return `<!doctype html><html><body style="margin:0;background:#F4F1EA;font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:#121714">
<div style="max-width:520px;margin:0 auto;padding:40px 24px">
<p style="font-weight:700;letter-spacing:-0.01em;font-size:16px;margin:0 0 32px">${SITE_NAME}</p>
<h1 style="font-size:22px;line-height:1.3;margin:0 0 12px">${escapeHtml(opts.heading)}</h1>
<p style="font-size:15px;line-height:1.6;color:#3F4743;margin:0">${escapeHtml(opts.body)}</p>
${cta}
${opts.footnote ? `<p style="font-size:13px;line-height:1.5;color:#6B746F;margin:24px 0 0">${escapeHtml(opts.footnote)}</p>` : ""}
</div></body></html>`;
}
