import type { Metadata } from "next";
import { ContactLine, LegalPage, LegalSection } from "@/components/legal/LegalPage";
import { LEGAL_OPERATOR } from "@/lib/config";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "What personal data Grove Ticket collects, why, who it is shared with, and your rights.",
  alternates: { canonical: "/privacy" },
};
export const dynamic = "force-dynamic";

export default function PrivacyPage() {
  return (
    <LegalPage
      eyebrow="Legal"
      title="Privacy Policy"
      intro={
        <p>
          Grove Ticket is operated by {LEGAL_OPERATOR} (&ldquo;we&rdquo;, &ldquo;us&rdquo;). This policy explains what personal data we collect when
          you use Grove Ticket to find events, buy tickets or host events, what we do with it, and the choices you have. We process personal data in
          line with the Nigeria Data Protection Act 2023 and other laws that apply to you.
        </p>
      }
    >
      <LegalSection id="collect" title="1. What we collect">
        <ul>
          <li>
            <strong>Account details:</strong> your name, email address and, if you set one, a password. We store passwords only as a secure one-way
            hash, never in readable form.
          </li>
          <li>
            <strong>Google sign-in:</strong> if you continue with Google, we receive your name, email address and Google account ID. We do not
            receive your Google password or access to your Gmail, Drive or contacts.
          </li>
          <li>
            <strong>Orders and tickets:</strong> the buyer name and email on each order, the tickets bought, ticket holder names, amounts, payment
            status and check-in time.
          </li>
          <li>
            <strong>Payments:</strong> card and bank payments are handled entirely by Paystack on its own checkout page. We never see or store your
            card number, CVV or banking PIN. Paystack sends us a payment reference and status so we can confirm your order.
          </li>
          <li>
            <strong>Organizers:</strong> your organizer name, the events you publish (including images, venue and description), and the bank name,
            account number and account name you add for payouts.
          </li>
          <li>
            <strong>Technical data:</strong> a session cookie that keeps you signed in, and your IP address, which we use briefly to limit abuse such
            as repeated failed sign-in attempts. Our hosting provider also keeps standard server logs.
          </li>
        </ul>
      </LegalSection>

      <LegalSection id="use" title="2. How we use it">
        <ul>
          <li>To create and secure your account, sign you in and verify your email address.</li>
          <li>To process orders, issue tickets and QR codes, and let organizers check guests in.</li>
          <li>To send emails you need, such as email verification, password resets and order confirmations.</li>
          <li>To pay organizers their share of ticket sales and calculate our commission.</li>
          <li>To prevent fraud and abuse, keep records required by law, and resolve disputes.</li>
        </ul>
        <p>
          We rely on performing our contract with you, our legitimate interests in running a safe service, and legal obligations. We do not sell your
          personal data and we do not use it for third-party advertising.
        </p>
      </LegalSection>

      <LegalSection id="organizers" title="3. What event organizers see">
        <p>
          When you buy a ticket, the organizer of that event can see the buyer name and email, the ticket holder names, the tickets bought and whether
          each ticket has been checked in. Organizers use this to run their event and may contact you about it. Each organizer is responsible for how
          they use the attendee data they receive.
        </p>
      </LegalSection>

      <LegalSection id="sharing" title="4. Who we share it with">
        <p>We share personal data only with providers that help us run Grove Ticket, and only what each needs:</p>
        <ul>
          <li>
            <strong>Paystack</strong>, to take payments, split them between the organizer and us, process refunds and verify organizer bank accounts.
          </li>
          <li>
            <strong>Google</strong>, if you choose to sign in with Google.
          </li>
          <li>
            <strong>Resend</strong>, to deliver our emails.
          </li>
          <li>
            <strong>Vercel</strong> (hosting) and <strong>Neon</strong> (database), which store and serve the service.
          </li>
        </ul>
        <p>
          We may also disclose data when required by law, to protect the rights and safety of our users or the public, or as part of a merger or sale
          of the business. Some of these providers are located outside Nigeria; where data is transferred, we rely on the safeguards the law requires.
        </p>
      </LegalSection>

      <LegalSection id="cookies" title="5. Cookies">
        <p>
          We use only essential cookies: one that keeps you signed in (it lasts up to 30 days and renews while you use the site) and short-lived ones
          that carry a one-time message or protect the Google sign-in flow. We do not use advertising or analytics cookies.
        </p>
      </LegalSection>

      <LegalSection id="retention" title="6. How long we keep it">
        <p>
          We keep your account data while your account is open. Order and payment records are kept for as long as tax, accounting and anti-fraud laws
          require, even if you close your account. Expired sessions, sign-in tokens and abuse-prevention records are deleted automatically.
        </p>
      </LegalSection>

      <LegalSection id="security" title="7. Security">
        <p>
          We use encrypted connections (HTTPS), hashed passwords and session tokens, and server-side payment verification. No service is perfectly
          secure, so please use a strong, unique password and tell us straight away if you think your account has been compromised.
        </p>
      </LegalSection>

      <LegalSection id="rights" title="8. Your rights">
        <p>
          You can ask to access, correct, export or delete your personal data, object to or restrict how we use it, and withdraw consent where we rely
          on it. You can update your name and password from your account page. For anything else, <ContactLine />. We will respond within the time the
          law requires. If you are not satisfied, you can complain to the Nigeria Data Protection Commission or your local data protection authority.
        </p>
      </LegalSection>

      <LegalSection id="children" title="9. Children">
        <p>
          Grove Ticket is not intended for children under 13, and you must be at least 18 (or have a parent or guardian&rsquo;s permission) to buy
          tickets. If you believe a child has given us personal data, please contact us and we will delete it.
        </p>
      </LegalSection>

      <LegalSection id="changes" title="10. Changes and contact">
        <p>
          We may update this policy. If the changes are significant we will let you know on the site or by email. Questions about your privacy?{" "}
          <ContactLine />.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
