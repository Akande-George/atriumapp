"use client";

import { CopyIcon, MessageCircleIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

type ShareTextProps = { text: string; label: string };

/** Copies the words, or opens WhatsApp with them. The person chooses who gets it and presses send. */
export function ShareText({ text, label }: ShareTextProps) {
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Copied");
    } catch {
      toast.error("This browser did not allow copying.");
    }
  }
  return (
    <>
      <Button variant="outline" onClick={() => void copy()} aria-label={`Copy ${label}`}>
        <CopyIcon aria-hidden />
        Copy
      </Button>
      <Button asChild variant="outline">
        <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer" aria-label={`Share ${label} on WhatsApp`}>
          <MessageCircleIcon aria-hidden />
          WhatsApp
        </a>
      </Button>
    </>
  );
}
