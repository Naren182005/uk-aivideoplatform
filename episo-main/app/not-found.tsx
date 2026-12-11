import { ButtonLink } from "@/components/ui";

export default function NotFound() {
  return (
    <div className="relative mx-auto grid min-h-[70dvh] max-w-7xl place-items-center overflow-hidden px-4 text-center">
      <p aria-hidden className="outline-num pointer-events-none absolute select-none text-[38vw] leading-none opacity-15 md:text-[22rem]">404</p>
      <div className="relative">
        <p className="eyebrow text-ember">Scene missing</p>
        <h1 className="display mt-4 text-5xl md:text-7xl">
          This one ended <span className="serif text-ember">on a cliffhanger.</span>
        </h1>
        <p className="mx-auto mt-4 max-w-md text-muted">The page you&apos;re looking for doesn&apos;t exist, or the series was taken down.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <ButtonLink href="/" size="lg">Back home</ButtonLink>
          <ButtonLink href="/browse" size="lg" variant="outline">Browse series</ButtonLink>
        </div>
      </div>
    </div>
  );
}
