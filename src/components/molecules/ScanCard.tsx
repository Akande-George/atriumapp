import { QrCode } from "@/components/atoms/QrCode";

type ScanCardProps = { address: string };

/** All that a kiosk shows. As large as the space allows, but never taller than the screen, so the whole code can be scanned. */
export function ScanCard({ address }: ScanCardProps) {
  return (
    <div className="flex flex-col items-center gap-4 rounded-3xl bg-primary p-5 text-center text-primary-foreground sm:p-6">
      <h1 className="font-display text-4xl leading-none sm:text-5xl">Scan with your phone</h1>
      <QrCode value={address} label="QR code to open sign-in on your phone" className="aspect-square w-full max-w-[min(36rem,58dvh)] rounded-2xl" />
      <p className="text-lg text-balance sm:text-xl">Sign in or receive your children. No phone? Ask at the desk.</p>
    </div>
  );
}
