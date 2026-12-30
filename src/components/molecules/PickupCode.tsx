/** The code, large enough to read out. */
export function PickupCode({ code }: { code: string }) {
  return (
    <p className="rounded-2xl border-2 border-primary bg-accent px-5 py-4 text-center">
      <span className="block text-lg">Pickup code</span>
      <span className="block text-6xl font-bold tracking-widest tabular-nums">{code}</span>
    </p>
  );
}
