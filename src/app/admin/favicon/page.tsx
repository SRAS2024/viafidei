import { requireAdminPage } from "@/lib/admin/guard";
import { getFaviconSetting } from "@/lib/data/site-settings";
import { AdminSection } from "../_sections/AdminSection";

export const metadata = { title: "Favicon" };
export default async function AdminFavicon() {
  await requireAdminPage("content.write");

  const { value: current } = await getFaviconSetting();

  return (
    <AdminSection title="Favicon">
      <div className="vf-card rounded-sm p-8">
        <form method="post" action="/api/admin/favicon" className="flex flex-col gap-5">
          <div>
            <label className="vf-label" htmlFor="faviconUrl">
              Favicon URL
            </label>
            <input
              id="faviconUrl"
              name="url"
              type="url"
              defaultValue={current?.url ?? ""}
              required
              className="vf-input"
              placeholder="https://…"
            />
            <p className="mt-2 text-[0.85rem] text-ink-soft">
              Stored in the database on SiteSetting and propagated through the platform.
            </p>
          </div>
          <div>
            <label className="vf-label" htmlFor="faviconAlt">
              Alt text
            </label>
            <input
              id="faviconAlt"
              name="altText"
              type="text"
              defaultValue={current?.altText ?? "Via Fidei emblem"}
              className="vf-input"
            />
          </div>
          <button type="submit" className="vf-btn vf-btn-primary">
            Save favicon
          </button>
        </form>
      </div>
    </AdminSection>
  );
}
