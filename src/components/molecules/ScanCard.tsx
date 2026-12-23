import { QrCode } from "@/components/atoms/QrCode";

type ScanCardProps = { address: string };

export function ScanCard({ address }: ScanCardProps) {
  return (
    <section aria-labelledby="scan-title" className="flex flex-col items-center gap-4 rounded-3xl border p-4 text-center sm:flex-row sm:text-left">
      <QrCode value={address} label="QR code to open sign-in on your phone" className="size-60 shrink-0" />
      <div>
        <h2 id="scan-title" className="text-2xl font-semibold">
          Or use your own phone
        </h2>
        <p className="mt-2 text-lg text-muted-foreground">Point your camera at this code to sign in or collect your children.</p>
      </div>
    </section>
  );
}
