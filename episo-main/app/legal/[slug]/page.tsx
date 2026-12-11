import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { PageHeader } from "@/components/ui";
import { Prose } from "@/components/prose";

const UPDATED = "1 December 2026";

const DOCS: Record<string, { title: string; accent: string; body: ReactNode }> = {
  terms: {
    title: "Terms of",
    accent: "service",
    body: (
      <>
        <p>These terms apply when you use Epiearn. By creating an account or unlocking an episode, you agree to them.</p>
        <h2>Your account</h2>
        <ul>
          <li>You sign in with a one-time code sent to your email. Keep access to that email secure.</li>
          <li>You must be at least 13 years old to use Epiearn. Some series may be marked for older audiences.</li>
          <li>One account is for one person. Don&apos;t share or resell access to unlocked episodes.</li>
        </ul>
        <h2>Unlocking episodes</h2>
        <ul>
          <li>Prices are shown in Indian Rupees (₹) before you pay, and are set by each creator.</li>
          <li>An unlock gives you a personal, non-transferable right to stream that episode on Epiearn for as long as your account exists.</li>
          <li>Payments are processed by Razorpay (UPI, cards, netbanking). Refunds follow our <Link href="/legal/refunds">refund policy</Link>.</li>
        </ul>
        <h2>Creators</h2>
        <ul>
          <li>Creators keep ownership of their work and grant Epiearn a licence to host, stream and promote it.</li>
          <li>Creators earn 60% of each unlock of their episodes. Earnings are paid to the UPI ID or mobile number they provide.</li>
          <li>Uploads must follow our <Link href="/legal/content">content rules</Link>. We may remove series that don&apos;t.</li>
        </ul>
        <h2>Changes</h2>
        <p>We may update these terms. If a change is significant we&apos;ll tell you in the app before it takes effect.</p>
      </>
    ),
  },
  privacy: {
    title: "Privacy",
    accent: "policy",
    body: (
      <>
        <p>We collect as little as we need to run Epiearn.</p>
        <h2>What we store</h2>
        <ul>
          <li><strong>Account:</strong> your email address and the display name you choose.</li>
          <li><strong>Activity:</strong> episodes you unlock, like and save, and your place in each episode, so you can continue where you left off.</li>
          <li><strong>Payments:</strong> amount, status and the payment transaction ID. We never receive your UPI PIN.</li>
          <li><strong>Creators:</strong> your payout UPI ID / mobile number and earnings history.</li>
        </ul>
        <h2>What we don&apos;t do</h2>
        <ul>
          <li>We don&apos;t sell your data.</li>
          <li>We don&apos;t use third-party advertising trackers.</li>
        </ul>
        <h2>Cookies</h2>
        <p>We use a sign-in cookie and a cookie that remembers your light or dark theme. Nothing else.</p>
        <h2>Your choices</h2>
        <p>You can change your display name in your account at any time. To delete your account and data, contact support from the email you signed in with.</p>
      </>
    ),
  },
  refunds: {
    title: "Refund",
    accent: "policy",
    body: (
      <>
        <p>Unlocks are digital purchases that are available immediately, so they are generally final. We always refund when something went wrong on our side or with the payment.</p>
        <h2>We refund when</h2>
        <ul>
          <li>You were charged but the episode didn&apos;t unlock and we can&apos;t fix it within 24 hours.</li>
          <li>You were charged twice for the same episode.</li>
          <li>The episode doesn&apos;t play because of a problem with the video, and we can&apos;t fix it.</li>
        </ul>
        <h2>How refunds work</h2>
        <ul>
          <li>Payments that fail or are cancelled during checkout are never charged, so there is nothing to refund.</li>
          <li>Approved refunds go back to the UPI / payment method that paid, usually within 5–7 working days.</li>
          <li>To request one, contact support with your account email and the transaction ID shown in <Link href="/library#payments">My library</Link>.</li>
        </ul>
      </>
    ),
  },
  content: {
    title: "Content",
    accent: "rules",
    body: (
      <>
        <p>Epiearn is for original storytelling. Every series is reviewed before it is published.</p>
        <h2>Not allowed</h2>
        <ul>
          <li>Content you don&apos;t own or have rights to, including re-uploads of other shows.</li>
          <li>Sexual content involving minors, or explicit sexual content of any kind.</li>
          <li>Content that promotes violence, hatred or harassment against people or groups.</li>
          <li>Real people&apos;s private information, or content made to deceive people about real events.</li>
        </ul>
        <h2>Allowed, with care</h2>
        <ul>
          <li>Drama, conflict, crime and romance are what we&apos;re here for. Mature themes should serve the story.</li>
          <li>Use the series description to warn viewers about intense scenes.</li>
        </ul>
        <h2>Reporting</h2>
        <p>If you see something that breaks these rules, contact support with a link to the series. We review every report.</p>
      </>
    ),
  },
};

export function generateStaticParams() {
  return Object.keys(DOCS).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const d = DOCS[(await params).slug];
  return { title: d ? `${d.title} ${d.accent}` : "Legal" };
}

export default async function LegalPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const doc = DOCS[slug];
  if (!doc) notFound();
  return (
    <div className="mx-auto max-w-7xl px-4 py-10 md:px-8 md:py-14">
      <PageHeader eyebrow={`Last updated ${UPDATED}`} title={doc.title} accent={doc.accent} />
      <div className="grid gap-12 md:grid-cols-[220px_1fr]">
        <nav className="h-fit space-y-1 md:sticky md:top-24" aria-label="Legal">
          {Object.entries(DOCS).map(([k, d]) => (
            <Link key={k} href={`/legal/${k}`} aria-current={k === slug ? "page" : undefined} className={`block rounded-full px-4 py-2 text-sm font-semibold transition ${k === slug ? "bg-ink text-bg" : "text-muted hover:bg-raised hover:text-ink"}`}>
              {d.title} {d.accent}
            </Link>
          ))}
        </nav>
        <Prose>{doc.body}</Prose>
      </div>
    </div>
  );
}
