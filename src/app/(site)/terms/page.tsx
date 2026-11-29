import type { Metadata } from "next";
import { ContactLine, LegalPage, LegalSection } from "@/components/legal/LegalPage";
import { LEGAL_OPERATOR, platformFeePercent } from "@/lib/config";

export const metadata: Metadata = {
  title: "Terms of Service",
  description: "The rules for buying tickets and hosting events on Grove Ticket.",
  alternates: { canonical: "/terms" },
};
export const dynamic = "force-dynamic";

export default function TermsPage() {
  const fee = platformFeePercent();
  return (
    <LegalPage
      eyebrow="Legal"
      title="Terms of Service"
      intro={
        <p>
          These terms are an agreement between you and {LEGAL_OPERATOR} (&ldquo;we&rdquo;, &ldquo;us&rdquo;), the operator of Grove Ticket. By creating
          an account, buying a ticket or publishing an event, you agree to them. If you do not agree, please do not use Grove Ticket.
        </p>
      }
    >
      <LegalSection id="service" title="1. What Grove Ticket is">
        <p>
          Grove Ticket is a platform that lets organizers list events and sell or give away tickets, and lets attendees buy them. Unless we say
          otherwise, <strong>we are not the organizer of the events listed</strong>. The organizer is responsible for the event itself, including
          whether it happens, what it includes, its venue, safety and entry rules.
        </p>
      </LegalSection>

      <LegalSection id="accounts" title="2. Your account">
        <ul>
          <li>You must be at least 18, or have a parent or guardian&rsquo;s permission, to buy tickets or host events.</li>
          <li>Give accurate information, keep your password private, and tell us if you think someone else has used your account.</li>
          <li>You are responsible for what happens under your account.</li>
        </ul>
      </LegalSection>

      <LegalSection id="buying" title="3. Buying tickets">
        <ul>
          <li>
            Payments are processed by Paystack. A ticket is issued only once we have confirmed the payment with Paystack. Your tickets and QR codes
            appear in <strong>My tickets</strong>.
          </li>
          <li>
            Seats are held for a short time while you pay. If the payment isn&rsquo;t completed in time, the hold is released. In the rare case that a
            payment completes after the tickets have sold out, no ticket is issued and the payment is refunded automatically.
          </li>
          <li>
            Each ticket&rsquo;s QR code admits one person once. Do not copy, share publicly or resell tickets unless the organizer allows it. A ticket
            that has already been scanned will be refused.
          </li>
          <li>Prices are shown in the event&rsquo;s currency and include any fees we charge at checkout.</li>
        </ul>
      </LegalSection>

      <LegalSection id="refunds" title="4. Refunds, cancellations and changes">
        <p>
          Refunds are set by each organizer. If an event is cancelled, postponed or significantly changed, contact the organizer first; they are
          responsible for offering refunds or alternatives. Where we are asked to process a refund, it is returned to the original payment method
          through Paystack, and the time it takes to reach you depends on your bank. Nothing in these terms limits any refund rights you have under
          consumer protection law.
        </p>
      </LegalSection>

      <LegalSection id="organizers" title="5. Hosting events">
        <ul>
          <li>
            You must have the right to run and sell tickets for every event you publish, and your listing must be accurate, including date, venue,
            price and what is included.
          </li>
          <li>
            For paid tickets, Paystack splits each payment between you and us. Our commission is currently {fee}% of the order total. Unless we agree
            otherwise, Paystack&rsquo;s processing fee is deducted from your share. Payouts go to the bank account you add, on Paystack&rsquo;s
            settlement schedule. You must give accurate bank details that belong to you or your business.
          </li>
          <li>
            You are responsible for delivering your event, honouring valid tickets, handling attendee questions and refunds, and any taxes on your
            sales. You must handle attendee personal data lawfully and only use it for your event.
          </li>
          <li>
            If refunds or chargebacks are made on your orders, we or Paystack may recover those amounts from your future payouts.
          </li>
        </ul>
      </LegalSection>

      <LegalSection id="acceptable-use" title="6. Things you must not do">
        <ul>
          <li>List fake, misleading, illegal or unsafe events, or sell tickets you are not entitled to sell.</li>
          <li>Upload content that infringes others&rsquo; rights, or is hateful, explicit, violent or otherwise unlawful.</li>
          <li>Use stolen payment details, attempt fraud, or abuse refunds or chargebacks.</li>
          <li>Interfere with the service, bypass its security or limits, or scrape it with automated tools.</li>
        </ul>
        <p>
          We may remove listings, cancel orders, withhold payouts while we investigate, or suspend or close accounts that break these terms or put
          users at risk.
        </p>
      </LegalSection>

      <LegalSection id="content" title="7. Your content">
        <p>
          You keep ownership of the event details and images you upload. You give us permission to host, display and share them so we can operate and
          promote Grove Ticket and your event. The Grove Ticket name, logo and site design belong to us.
        </p>
      </LegalSection>

      <LegalSection id="liability" title="8. Disclaimers and liability">
        <p>
          We provide Grove Ticket &ldquo;as is&rdquo; and do not guarantee it will always be available or error-free. We are not responsible for
          events run by organizers or for what happens at them. To the extent the law allows, we are not liable for indirect or consequential losses,
          and our total liability to you for any claim is limited to the fees we received from you, or in connection with your orders, in the 12
          months before the claim. Nothing here excludes liability that cannot be excluded by law.
        </p>
      </LegalSection>

      <LegalSection id="ending" title="9. Ending your account">
        <p>
          You can stop using Grove Ticket at any time and ask us to close your account. Closing an account does not cancel tickets already bought or
          obligations to attendees for events you have sold. We may keep records we are required to keep by law.
        </p>
      </LegalSection>

      <LegalSection id="law" title="10. Governing law and changes">
        <p>
          These terms are governed by the laws of the Federal Republic of Nigeria, and disputes will be handled by the Nigerian courts, unless the law
          where you live gives you the right to bring a claim there. We may update these terms; if a change is significant we will tell you on the site
          or by email, and continuing to use Grove Ticket after that means you accept the new terms.
        </p>
      </LegalSection>

      <LegalSection id="contact" title="11. Contact">
        <p>
          Questions about these terms? <ContactLine />.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
