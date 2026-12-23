import { MessageCircleIcon, PhoneIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { whatsappLink } from "@/lib/phone";

type ContactButtonsProps = { name: string; phone: string; whatsapp: string | null; message: string };

/** Opens the phone or WhatsApp. Nothing is sent until the person presses send there. */
export function ContactButtons({ name, phone, whatsapp, message }: ContactButtonsProps) {
  return (
    <div className="flex flex-wrap gap-2">
      <Button asChild variant="outline">
        <a href={`tel:${phone}`} aria-label={`Call ${name}`}>
          <PhoneIcon aria-hidden />
          Call
        </a>
      </Button>
      {whatsapp ? (
        <Button asChild variant="outline">
          <a href={whatsappLink(whatsapp, message)} target="_blank" rel="noreferrer" aria-label={`Message ${name} on WhatsApp`}>
            <MessageCircleIcon aria-hidden />
            WhatsApp
          </a>
        </Button>
      ) : null}
    </div>
  );
}
