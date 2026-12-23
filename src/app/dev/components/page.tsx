import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AgeBadge } from "@/components/atoms/AgeBadge";
import { ClassTag } from "@/components/atoms/ClassTag";
import { Logo } from "@/components/atoms/Logo";
import { StatusDot } from "@/components/atoms/StatusDot";
import { StatCard } from "@/components/molecules/StatCard";
import { Button } from "@/components/ui/button";
import { PreviewControls } from "./PreviewControls";

export const metadata: Metadata = { title: "Component preview" };

export default function ComponentPreviewPage() {
  if (process.env.NODE_ENV === "production") notFound();

  return (
    <main className="mx-auto grid max-w-3xl grid-cols-1 gap-10 p-4 py-10">
      <Logo campusText="Component preview" />
      <h1 className="font-display text-4xl">Component preview</h1>
      <section className="grid grid-cols-1 gap-4">
        <h2 className="text-lg font-semibold">Atoms</h2>
        <div className="flex flex-wrap items-center gap-3">
          <ClassTag name="Sparkling Stars 1" group="sparkling-stars" />
          <ClassTag name="Masterpiece 1" group="masterpiece" />
          <ClassTag name="Young Disciples 1" group="young-disciples" />
          <ClassTag name="Kings and Priests 1" group="kings-and-priests" />
          <AgeBadge years={0} />
          <AgeBadge years={7} />
        </div>
        <div className="flex flex-wrap gap-4">
          <StatusDot tone="success" label="Present" />
          <StatusDot tone="danger" label="Absent" />
          <StatusDot tone="info" label="Excused" />
          <StatusDot tone="warning" label="Late" />
          <StatusDot tone="neutral" label="Not marked" />
        </div>
        <div className="flex flex-wrap gap-3">
          <Button>Primary</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="outline">Outline</Button>
          <Button variant="destructive">Destructive</Button>
        </div>
      </section>
      <section className="grid grid-cols-1 gap-4">
        <h2 className="text-lg font-semibold">Molecules</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatCard label="Present" value={48} />
          <StatCard label="Absent" value={12} />
          <StatCard label="First-timers" value={3} note="This service" />
          <StatCard label="Still signed in" value={0} />
        </div>
        <PreviewControls />
      </section>
    </main>
  );
}
