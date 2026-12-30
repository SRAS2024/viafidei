import { requireAdminPage } from "@/lib/admin/guard";
import { listRecentMedia } from "@/lib/data/media";
import { AdminSection } from "../_sections/AdminSection";

export const metadata = { title: "Media" };
export default async function AdminMedia() {
  await requireAdminPage("content.read");
  const rows = await listRecentMedia();
  return (
    <AdminSection title="Media">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {rows.length === 0 ? (
          <div className="vf-card col-span-full rounded-sm p-8 text-center text-ink-soft">
            No media assets yet.
          </div>
        ) : (
          rows.map((m) => (
            <div key={m.id} className="vf-card rounded-sm p-5">
              <p className="vf-eyebrow">{m.kind}</p>
              <p className="mt-2 text-sm text-ink-soft break-all">{m.url}</p>
              {m.attribution && (
                <p className="mt-3 text-[0.85rem] text-ink-soft">{m.attribution}</p>
              )}
            </div>
          ))
        )}
      </div>
    </AdminSection>
  );
}
