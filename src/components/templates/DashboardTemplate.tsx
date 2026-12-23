import type { ReactNode } from "react";

type DashboardTemplateProps = { sidebar: ReactNode; topBar: ReactNode; bottomBar: ReactNode; children: ReactNode };

export function DashboardTemplate({ sidebar, topBar, bottomBar, children }: DashboardTemplateProps) {
  return (
    <div className="flex min-h-dvh">
      <a
        href="#main"
        className="sr-only z-50 rounded-lg bg-primary px-4 py-3 text-primary-foreground focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Skip to content
      </a>
      {sidebar}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center justify-between gap-3 border-b px-4 py-3 lg:hidden print:hidden">{topBar}</div>
        <main id="main" tabIndex={-1} className="mx-auto w-full max-w-5xl flex-1 px-4 pt-6 pb-28 outline-none lg:px-8 lg:pt-10 lg:pb-12 print:p-0">
          {children}
        </main>
      </div>
      {bottomBar}
    </div>
  );
}
