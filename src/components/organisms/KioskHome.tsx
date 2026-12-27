"use client";

import { KeyRoundIcon, LogInIcon, LogOutIcon } from "lucide-react";
import { useState, type ReactNode } from "react";
import { CheckInPanel, type CheckInActions } from "@/components/organisms/CheckInPanel";
import { CollectPanel, type CollectActions } from "@/components/organisms/CollectPanel";
import { FirstPinPanel } from "@/components/organisms/FirstPinPanel";
import { Button } from "@/components/ui/button";
import type { ServerAction } from "@/lib/action-result";
import { cn } from "@/lib/utils";

type KioskService = { id: string; name: string; startTime: string; canSignIn: boolean };
type KioskHomeProps = CheckInActions & CollectActions & {
  services: KioskService[];
  /** The date at the campus. */
  todayDate: string;
  setFirstPin: ServerAction<{ phone: string; code: string; pin: string }>;
  /** True on a parent's own phone. */
  ownPhone?: boolean;
  /** Announcements shown again to a parent who is collecting. */
  notices?: ReactNode;
  /** Shown on the right of the first screen, or under the buttons when the screen is narrow. */
  side?: ReactNode;
  /** Shown under the buttons on the first screen only. */
  children?: ReactNode;
};

export function KioskHome({ services, findChildren, signIn, ownPhone, notices, side, children, ...props }: KioskHomeProps) {
  const { collectByPhone, registerForPickup, requestPickup, setFirstPin, todayDate } = props;
  const [screen, setScreen] = useState<{ name: "start" | "choose" | "collect" | "firstPin" } | { name: "signIn"; serviceId: string }>({ name: "start" });
  const start = () => setScreen({ name: "start" });
  const today = services.filter((service) => service.canSignIn);

  if (screen.name === "signIn") {
    return <CheckInPanel serviceId={screen.serviceId} findChildren={findChildren} signIn={signIn} onDone={start} ownPhone={ownPhone} />;
  }
  if (screen.name === "collect") {
    const actions = { collectByPhone, registerForPickup, requestPickup };
    return <CollectPanel {...actions} services={today} today={todayDate} onDone={start} ownPhone={ownPhone} notices={notices} />;
  }
  if (screen.name === "firstPin") return <FirstPinPanel setFirstPin={setFirstPin} onDone={start} ownPhone={ownPhone} />;
  if (screen.name === "choose") {
    return (
      <div key="choose" className="page-enter grid gap-4">
        <h1 className="font-display text-5xl leading-none">Which service?</h1>
        {today.map((service) => (
          <Button key={service.id} size="kiosk" onClick={() => setScreen({ name: "signIn", serviceId: service.id })}>
            {service.name}, {service.startTime}
          </Button>
        ))}
        <Button size="kiosk" variant="outline" onClick={start}>
          Cancel
        </Button>
      </div>
    );
  }
  const welcome = (
    <>
      <div>
        <h1 className="font-display text-6xl leading-none">Welcome</h1>
        <p className="mt-4 text-xl text-muted-foreground">
          {services.length === 0 ? "Sign-in is not open right now. Please speak to someone at the desk." : "What would you like to do?"}
        </p>
      </div>
      {services.length > 0 ? (
        <div className={cn("grid gap-4 sm:grid-cols-2", side && "md:grid-cols-1")}>
          {today.length > 0 ? (
            <Button
              size="kiosk"
              className="h-28"
              onClick={() => setScreen(today.length === 1 ? { name: "signIn", serviceId: today[0].id } : { name: "choose" })}
            >
              <LogInIcon aria-hidden />
              Sign in
            </Button>
          ) : null}
          <Button size="kiosk" variant="outline" className="h-28" onClick={() => setScreen({ name: "collect" })}>
            <LogOutIcon aria-hidden />
            Collect children
          </Button>
          {today.length > 0 ? (
            <Button size="kiosk" variant="ghost" className={cn("sm:col-span-2", side && "md:col-span-1")} onClick={() => setScreen({ name: "firstPin" })}>
              <KeyRoundIcon aria-hidden />
              Set my family PIN
            </Button>
          ) : null}
        </div>
      ) : null}
    </>
  );
  if (!side) {
    return (
      <div key="start" className="page-enter grid gap-8">
        {welcome}
        {children}
      </div>
    );
  }
  return (
    <div key="start" data-wide className="page-enter grid grid-cols-1 items-center gap-8 md:grid-cols-2 lg:gap-12">
      <div className="grid gap-8">{welcome}</div>
      {side}
      {children ? <div className="md:col-span-2">{children}</div> : null}
    </div>
  );
}
