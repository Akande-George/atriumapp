import { redirect } from "next/navigation";
import { ThemeProvider } from "next-themes";
import { DemoLabel } from "@/components/atoms/DemoLabel";
import { Logo } from "@/components/atoms/Logo";
import { AccountPanel } from "@/components/molecules/AccountPanel";
import { CampusSwitcher } from "@/components/molecules/CampusSwitcher";
import { DutySwitcher } from "@/components/molecules/DutySwitcher";
import { AppBottomBar } from "@/components/organisms/AppBottomBar";
import { AppSidebar } from "@/components/organisms/AppSidebar";
import { DashboardTemplate } from "@/components/templates/DashboardTemplate";
import { Toaster } from "@/components/ui/sonner";
import { data } from "@/data";
import { selectCampusAction, selectDutyAction, signOutAction } from "@/features/auth/actions";
import { getActor } from "@/features/session";
import { ROLE_LABELS } from "@/lib/labels";
import { navigationFor } from "@/lib/navigation";

export default async function StaffLayout({ children }: LayoutProps<"/">) {
  const actor = await getActor();
  if (!actor) redirect("/login");
  if (actor.role === "kiosk") redirect("/kiosk");

  const [campuses, duties] = await Promise.all([data.campuses.list(actor), actor.dutyServiceId ? data.schedules.mine(actor) : null]);
  const openNow = duties?.filter((item) => item.opensNow) ?? [];
  const current = campuses.find((campus) => campus.id === actor.campusId);
  const logoText = current?.logoText ?? "All campuses";
  const items = navigationFor(actor);
  const campus =
    actor.role === "church_admin" ? (
      <CampusSwitcher
        campuses={campuses.map(({ id, name }) => ({ id, name }))}
        selectedId={actor.campusId}
        selectCampus={selectCampusAction}
      />
    ) : (
      <div className="grid gap-2">
        <p className="font-medium">{current?.name}</p>
        {actor.dutyServiceId && openNow.length > 1 ? (
          <DutySwitcher
            duties={openNow.map((item) => ({ serviceId: item.serviceId, label: `${item.place}, ${item.serviceName}` }))}
            selectedId={actor.dutyServiceId}
            selectDuty={selectDutyAction}
          />
        ) : null}
      </div>
    );
  const account = (
    <AccountPanel name={actor.name} roleLabel={ROLE_LABELS[actor.role]} isDemo signOut={signOutAction} />
  );

  return (
    <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false} disableTransitionOnChange>
      <DashboardTemplate
        sidebar={<AppSidebar items={items} logoText={logoText} campus={campus} account={account} />}
        topBar={
          <>
            <Logo campusText={logoText} />
            <DemoLabel />
          </>
        }
        bottomBar={<AppBottomBar items={items} campus={campus} account={account} />}
      >
        {children}
      </DashboardTemplate>
      <Toaster position="top-center" />
    </ThemeProvider>
  );
}
