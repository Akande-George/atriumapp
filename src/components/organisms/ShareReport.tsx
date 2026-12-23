"use client";

import { FileDownIcon, Share2Icon } from "lucide-react";
import { useState } from "react";
import { FormDialog } from "@/components/molecules/FormDialog";
import { FormError } from "@/components/molecules/FormError";
import { ShareText } from "@/components/molecules/ShareText";
import { Button } from "@/components/ui/button";

type ShareReportProps = { pdfUrl: string; fileName: string; message: string };

function download(file: File) {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Opens the phone's share menu with the PDF. Where that is not possible, it downloads the PDF and offers words to copy. */
export function ShareReport({ pdfUrl, fileName, message }: ShareReportProps) {
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const [showsMessage, setShowsMessage] = useState(false);

  async function share() {
    setPending(true);
    setFailed(false);
    try {
      const response = await fetch(pdfUrl);
      if (!response.ok) throw new Error("No PDF");
      const file = new File([await response.blob()], fileName, { type: "application/pdf" });
      if (navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], text: message });
          return;
        } catch (error) {
          // The person closed the menu, so nothing more is needed.
          if (error instanceof DOMException && error.name === "AbortError") return;
        }
      }
      download(file);
      setShowsMessage(true);
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="grid gap-2 print:hidden">
      <div className="flex flex-wrap gap-3">
        <Button disabled={pending} onClick={() => void share()}>
          <Share2Icon aria-hidden />
          {pending ? "Preparing" : "Share"}
        </Button>
        <Button asChild variant="outline">
          <a href={pdfUrl} download={fileName}>
            <FileDownIcon aria-hidden />
            Download PDF
          </a>
        </Button>
      </div>
      <FormError message={failed ? "The PDF could not be made. Check the connection and try again." : null} />
      <FormDialog
        open={showsMessage}
        onClose={() => setShowsMessage(false)}
        title="The PDF is downloaded"
        description="Attach it to your message. You can copy these words to go with it."
      >
        <p className="rounded-lg border p-4 text-sm whitespace-pre-line">{message}</p>
        <div className="flex flex-wrap gap-3">
          <ShareText text={message} label="the message" />
        </div>
      </FormDialog>
    </div>
  );
}
