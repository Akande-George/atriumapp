import { QrCode } from "@/components/atoms/QrCode";

type ScanCardProps = { address: string };

/** As large as the space allows, but never taller than the screen, so the whole code can be scanned. */
export function ScanCard({ address }: ScanCardProps) {
  return (
    <section
      aria-labelledby="scan-title"
      className="flex flex-col items-center gap-5 rounded-3xl bg-primary p-5 text-center text-primary-foreground lg:p-8"
    >
      <h2 id="scan-title" className="font-display text-4xl leading-none lg:text-5xl">
        Scan with your phone
      </h2>
      <QrCode
        value={address}
        label="QR code to open sign-in on your phone"
        className="aspect-square w-full max-w-[min(32rem,58dvh)] rounded-2xl"
      />
      <p className="text-lg text-balance lg:text-xl">Point your camera at this code to sign in or collect your children.</p>
    </section>
  );
}
