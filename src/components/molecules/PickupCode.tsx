type PickupCodeProps = { code: string };

/** Read out one digit at a time by screen readers. */
export function PickupCode({ code }: PickupCodeProps) {
  return (
    <div role="status" className="rounded-3xl bg-primary px-4 py-8 text-center text-primary-foreground">
      <p className="text-lg font-medium">Your pickup code</p>
      <p className="font-display mt-2 text-8xl leading-none tracking-widest tabular-nums sm:text-9xl">
        <span aria-hidden>{code}</span>
        <span className="sr-only">{code.split("").join(" ")}</span>
      </p>
    </div>
  );
}
