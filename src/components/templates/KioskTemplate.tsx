import type { ReactNode } from "react";
import { Logo } from "@/components/atoms/Logo";

type KioskTemplateProps = { campusText?: string; corner?: ReactNode; children: ReactNode };

export function KioskTemplate({ campusText, corner, children }: KioskTemplateProps) {
  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="flex items-center justify-between gap-4 p-4 sm:p-6">
        <Logo campusText={campusText} />
        {corner}
      </header>
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-4 pb-16 has-data-wide:md:max-w-6xl">{children}</main>
    </div>
  );
}
