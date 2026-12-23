import { LogOutIcon } from "lucide-react";
import { ThemeToggle } from "@/components/molecules/ThemeToggle";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { initialsOf } from "@/lib/initials";

type AccountPanelProps = { name: string; roleLabel: string; signOut: () => Promise<void> };

export function AccountPanel({ name, roleLabel, signOut }: AccountPanelProps) {
  return (
    <div className="grid gap-2">
      <div className="flex min-h-11 items-center justify-end">
        <ThemeToggle />
      </div>
      <div className="flex items-center gap-3">
        <Avatar size="lg">
          <AvatarFallback className="bg-accent text-accent-foreground">{initialsOf(name)}</AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1 text-sm">
          <p className="font-semibold break-words">{name}</p>
          <p className="text-muted-foreground">{roleLabel}</p>
        </div>
        <form action={signOut}>
          <Button type="submit" variant="ghost" size="icon" aria-label="Sign out" title="Sign out">
            <LogOutIcon aria-hidden className="size-5" />
          </Button>
        </form>
      </div>
    </div>
  );
}
