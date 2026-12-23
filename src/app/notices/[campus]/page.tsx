import type { Metadata } from "next";
import { connection } from "next/server";
import { Logo } from "@/components/atoms/Logo";
import { NoticeCard } from "@/components/molecules/NoticeCard";
import { PagedItems } from "@/components/molecules/PagedItems";
import { data } from "@/data";
import { loadOrStop } from "@/features/session";
import { formatDate } from "@/lib/dates";

export const metadata: Metadata = { title: "Notices for parents" };

/** Public. It shows only published announcements for parents, and never a child's details. */
export default async function NoticesPage({ params }: PageProps<"/notices/[campus]">) {
  // Without this, the first copy of the page would be kept and later notices would not show.
  await connection();
  const { campus: slug } = await params;
  const { campusName, logoText, notices } = await loadOrStop(data.announcements.publicNotices(slug));
  return (
    <div className="mx-auto grid w-full max-w-2xl grid-cols-1 gap-8 px-4 py-6 sm:py-10">
      <header>
        <Logo campusText={logoText} />
      </header>
      <main className="grid grid-cols-1 gap-6">
        <div>
          <h1 className="font-display text-4xl leading-none sm:text-5xl">Notices for parents</h1>
          <p className="mt-2 text-muted-foreground">{campusName}</p>
        </div>
        <h2 className="sr-only">Notices</h2>
        {notices.length === 0 ? <p className="text-muted-foreground">There are no notices right now.</p> : null}
        <PagedItems as="div" className="grid grid-cols-1 gap-6">
          {notices.map((item) => (
            <NoticeCard
              key={item.id}
              title={item.title}
              message={item.message}
              pinned={item.pinned}
              imageUrl={item.imageFileId ? `/notices/${slug}/images/${item.imageFileId}` : undefined}
              note={<span>{formatDate(item.publishOn)}</span>}
            />
          ))}
        </PagedItems>
      </main>
    </div>
  );
}
