import type { ComponentProps, ReactNode } from "react";
import { PageHeader } from "@/components/molecules/PageHeader";

type ListPageTemplateProps = ComponentProps<typeof PageHeader> & { children: ReactNode };

export function ListPageTemplate({ children, ...header }: ListPageTemplateProps) {
  return (
    <div className="grid grid-cols-1 gap-8">
      <PageHeader {...header} />
      {children}
    </div>
  );
}
