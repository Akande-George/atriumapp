import type { ReactNode } from "react";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";

type EmptyStateProps = { title: string; description: string; action?: ReactNode; headingLevel?: "h1" | "h2" };

export function EmptyState({ title, description, action, headingLevel: Heading = "h2" }: EmptyStateProps) {
  return (
    <Empty className="border py-12">
      <EmptyHeader>
        <EmptyTitle>
          <Heading className="text-lg font-semibold">{title}</Heading>
        </EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
      {action ? <EmptyContent>{action}</EmptyContent> : null}
    </Empty>
  );
}
