import type { Metadata } from "next";
import { ButtonLink, Eyebrow } from "@/components/ui";
import { Prose } from "@/components/prose";

export const metadata: Metadata = { title: "About" };

export default function AboutPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-12 md:px-8 md:py-20">
      <Eyebrow>About Epiearn</Eyebrow>
      <h1 className="display mt-6 max-w-5xl text-6xl md:text-8xl">
        Big stories, told in <span className="serif text-ember">sixty seconds</span> at a time.
      </h1>
      <div className="mt-16 grid gap-12 md:grid-cols-[1fr_1.4fr]">
        <dl className="grid h-fit grid-cols-2 gap-3">
          {[
            ["60%", "of every unlock goes to the creator"],
            ["0", "subscriptions"],
            ["1–3", "free episodes in every series"],
            ["₹10+", "to unlock an episode"],
          ].map(([v, l]) => (
            <div key={l} className="rounded-3xl border border-line bg-surface p-5 shadow-lift">
              <dt className="display text-4xl">{v}</dt>
              <dd className="mt-2 text-sm text-muted">{l}</dd>
            </div>
          ))}
        </dl>
        <Prose>
          <p>
            Epiearn is a home for <strong>vertical short dramas</strong>: serialized stories made for your phone, with episodes of a minute or two that end on a hook.
          </p>
          <p>
            We think great storytelling shouldn&apos;t need a monthly subscription. On Epiearn the first episodes of every series are free, and if you&apos;re hooked you unlock the next one, for about the price of a cup of chai, with UPI.
          </p>
          <h2>Built for creators</h2>
          <p>
            Independent studios and filmmakers upload their series, set their own price per episode, and keep 60% of every unlock. Earnings are tracked live in the creator studio and paid to the creator&apos;s UPI ID or bank.
          </p>
          <h2>Fair by design</h2>
          <ul>
            <li>You only ever pay for an episode once. Unlocked episodes are yours to rewatch.</li>
            <li>Every series is reviewed before it goes live.</li>
            <li>Failed or cancelled payments are never charged. See our <a href="/legal/refunds">refund policy</a>.</li>
          </ul>
        </Prose>
      </div>
      <div className="mt-16 flex flex-wrap gap-3">
        <ButtonLink href="/browse" size="lg">Start watching</ButtonLink>
        <ButtonLink href="/creator" size="lg" variant="outline">Upload your series</ButtonLink>
      </div>
    </div>
  );
}
