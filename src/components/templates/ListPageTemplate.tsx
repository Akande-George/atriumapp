import type { ComponentProps, ReactNode } from "react";
import { PageHeader } from "@/components/molecules/PageHeader";

type ListPageTemplateProps = ComponentProps<typeof PageHeader> & { children: ReactNode };

export function ListPageTemplate({ children, ...header }: ListPageTemplateProps) {
  return (
    <div className="page-enter grid grid-cols-1 gap-6">
      <PageHeader {...header} />
      {children}
    </div>
  );
}
