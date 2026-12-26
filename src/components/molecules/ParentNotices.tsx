import { NoticeCard } from "@/components/molecules/NoticeCard";
import { PagedItems } from "@/components/molecules/PagedItems";

type ParentNoticesProps = {
  /** The campus in the address of the pictures. */
  slug: string;
  items: { id: string; title: string; message: string; imageFileId: string | null; pinned: boolean }[];
};

/** Announcements for parents, on the kiosk and on a parent's phone. */
export function ParentNotices({ slug, items }: ParentNoticesProps) {
  return (
    <section aria-labelledby="parent-notices" className="grid grid-cols-1 gap-3 text-left">
      <h2 id="parent-notices" className="text-lg font-semibold">
        Notices
      </h2>
      <PagedItems as="div" className="grid grid-cols-1 gap-3">
        {items.map((item) => (
          <NoticeCard
            key={item.id}
            title={item.title}
            message={item.message}
            pinned={item.pinned}
            imageUrl={item.imageFileId ? `/notices/${slug}/images/${item.imageFileId}` : undefined}
          />
        ))}
      </PagedItems>
    </section>
  );
}
