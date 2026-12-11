"use client";

import { Button, ButtonLink } from "@/components/ui";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto grid min-h-[70dvh] max-w-7xl place-items-center px-4 text-center">
      <div>
        <p className="eyebrow text-ember">Technical difficulties</p>
        <h1 className="display mt-4 text-5xl md:text-7xl">
          Cut! <span className="serif text-ember">Let&apos;s take that again.</span>
        </h1>
        <p className="mx-auto mt-4 max-w-md text-muted">
          Something went wrong loading this page.{error.digest ? ` (ref ${error.digest})` : ""}
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Button size="lg" onClick={reset}>Try again</Button>
          <ButtonLink href="/" size="lg" variant="outline">Back home</ButtonLink>
        </div>
      </div>
    </div>
  );
}
