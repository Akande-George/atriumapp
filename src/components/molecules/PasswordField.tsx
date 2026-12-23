"use client";

import { EyeIcon, EyeOffIcon } from "lucide-react";
import { useState, type ComponentProps } from "react";
import { TextField } from "@/components/molecules/TextField";
import { Button } from "@/components/ui/button";

type PasswordFieldProps = Omit<ComponentProps<typeof TextField>, "type" | "inside" | "action">;

/** A password box that starts hidden, with a button to check what was typed. */
export function PasswordField(props: PasswordFieldProps) {
  const [isShown, setIsShown] = useState(false);
  const Icon = isShown ? EyeOffIcon : EyeIcon;
  return (
    <TextField
      {...props}
      type={isShown ? "text" : "password"}
      autoCapitalize="none"
      autoCorrect="off"
      spellCheck={false}
      inside={
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Show password"
          aria-pressed={isShown}
          onClick={() => setIsShown(!isShown)}
          className="text-muted-foreground"
        >
          <Icon aria-hidden className="size-5" />
        </Button>
      }
    />
  );
}
