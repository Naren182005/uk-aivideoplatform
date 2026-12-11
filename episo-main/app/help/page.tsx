import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Help & FAQ" };

const GROUPS: { id: string; title: string; qa: [string, string][] }[] = [
  {
    id: "watching",
    title: "Watching",
    qa: [
      ["How does Epiearn work?", "Each series starts with up to three free episodes. Swipe up in the player for the next one. When you reach a locked episode, you can unlock it with a one-time payment."],
      ["Do I need an account?", "Not for free episodes. You need to sign in to unlock episodes, save series to My List and continue where you left off on any device."],
      ["How do I sign in?", "Enter your email and we send you a one-time code. No password to remember."],
      ["Does Epiearn remember where I stopped?", "Yes. When you're signed in, your place in every episode is saved, and Continue watching on the home page takes you straight back."],
      ["Can I watch on my laptop?", "Yes, Epiearn works in any modern browser. On your phone you can also install it: use “Add to Home Screen” in your browser menu."],
    ],
  },
  {
    id: "payments",
    title: "Payments",
    qa: [
      ["How do I pay?", "With UPI, cards, or netbanking via Razorpay. Epiearn never sees your UPI PIN or card details."],
      ["Is there a subscription?", "No. You pay only for the episodes you unlock, once each."],
      ["Do unlocked episodes expire?", "No. They stay in My library for as long as your account exists."],
      ["My money was deducted but the episode is still locked.", "This is usually fixed automatically within a few minutes, when we confirm the payment with Razorpay. If it isn't resolved within an hour, contact us with the payment/UTR ID and we'll unlock it or refund you."],
      ["Can I get a refund?", "See our refund policy. In short: failed, duplicate or wrongly-charged payments are always refunded."],
    ],
  },
  {
    id: "creators",
    title: "Creators",
    qa: [
      ["How do I publish a series?", "Open the creator studio, add your UPI ID or mobile number for payouts, create a series and upload your episodes. Submit it for review and an admin approves it, usually within 24 hours."],
      ["How much do I earn?", "60% of every unlock of your episodes. The split is recorded at the moment of each payment, so later changes never affect past earnings."],
      ["When do I get paid?", "Your balance is shown live in the studio. Payouts are sent to your UPI ID or mobile; each payout and its transaction ID appears in your studio."],
      ["What can I upload?", "Vertical (9:16) video works best. Upload a file or paste a direct link. Content must follow our content rules."],
    ],
  },
];

export default function HelpPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-10 md:px-8 md:py-14">
      <PageHeader eyebrow="Help centre" title="How can we" accent="help?" />
      <div className="grid gap-12 md:grid-cols-[220px_1fr]">
        <nav className="h-fit space-y-1 md:sticky md:top-24" aria-label="Help topics">
          {GROUPS.map((g) => (
            <a key={g.id} href={`#${g.id}`} className="block rounded-full px-4 py-2 text-sm font-semibold text-muted transition hover:bg-raised hover:text-ink">
              {g.title}
            </a>
          ))}
          <Link href="/legal/refunds" className="block rounded-full px-4 py-2 text-sm font-semibold text-muted transition hover:bg-raised hover:text-ink">Refund policy</Link>
        </nav>
        <div className="space-y-16">
          {GROUPS.map((g) => (
            <section key={g.id} id={g.id} className="scroll-mt-24">
              <h2 className="display mb-4 text-4xl">{g.title}</h2>
              <div className="divide-y divide-line border-y border-line">
                {g.qa.map(([q, a]) => (
                  <details key={q} className="group py-5 [&_summary::-webkit-details-marker]:hidden">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-lg font-semibold">
                      {q}
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-line transition duration-300 group-open:rotate-45 group-open:bg-ink group-open:text-bg">+</span>
                    </summary>
                    <p className="mt-3 max-w-2xl text-muted">{a}</p>
                  </details>
                ))}
              </div>
            </section>
          ))}
          <div className="rounded-3xl bg-inverse p-8 text-on-inverse">
            <p className="display text-3xl">Still stuck?</p>
            <p className="mt-2 opacity-70">Email support with your account email and, for payment issues, the UPI/Razorpay transaction ID. We reply within one working day.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
