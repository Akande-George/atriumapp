import { Logo } from "@/components/atoms/Logo";

export default function HomePage() {
  return (
    <main className="mx-auto grid min-h-dvh max-w-xl content-center gap-6 p-6">
      <Logo campusText="Citizens of Light Church" />
      <h1 className="font-display text-5xl leading-none">Every child, known and safe</h1>
      <p className="text-muted-foreground">Children&apos;s church records, attendance and safe pickup.</p>
    </main>
  );
}
