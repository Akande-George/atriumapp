import { LogOutIcon } from "lucide-react";
import { DemoLabel } from "@/components/atoms/DemoLabel";
import { ThemeToggle } from "@/components/molecules/ThemeToggle";
import { Button } from "@/components/ui/button";

type AccountPanelProps = { name: string; roleLabel: string; isDemo: boolean; signOut: () => Promise<void> };

export function AccountPanel({ name, roleLabel, isDemo, signOut }: AccountPanelProps) {
  return (
    <div className="grid gap-2 border-t pt-4">
      {isDemo ? <DemoLabel /> : null}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0 text-sm">
          <p className="truncate font-medium">{name}</p>
          <p className="text-muted-foreground">{roleLabel}</p>
        </div>
        <ThemeToggle />
      </div>
      <form action={signOut}>
        <Button type="submit" variant="outline" className="w-full">
          <LogOutIcon aria-hidden />
          Sign out
        </Button>
      </form>
    </div>
  );
}
