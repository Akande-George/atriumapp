import type { ReactNode } from "react";
import { Logo } from "@/components/atoms/Logo";

type AuthTemplateProps = { title: string; description: string; children: ReactNode };

export function AuthTemplate({ title, description, children }: AuthTemplateProps) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <div className="hidden bg-primary p-12 text-primary-foreground lg:flex lg:flex-col lg:justify-end">
        <p className="max-w-md font-display text-7xl leading-[0.95]">Every child, known and safe</p>
      </div>
      <main className="mx-auto grid w-full max-w-md grid-cols-1 content-center gap-8 px-4 py-10">
        <Logo campusText="Citizens of Light Church" />
        <div>
          <h1 className="font-display text-4xl leading-none">{title}</h1>
          <p className="mt-2 text-muted-foreground">{description}</p>
        </div>
        {children}
      </main>
    </div>
  );
}
