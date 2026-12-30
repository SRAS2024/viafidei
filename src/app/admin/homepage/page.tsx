import { requireAdminPage } from "@/lib/admin/guard";
import { getOrCreateHomepage } from "@/lib/data/homepage";
import { AdminSection } from "../_sections/AdminSection";
import { HomepageMirrorEditor } from "./HomepageMirrorEditor";

export const metadata = { title: "Homepage" };
export default async function AdminHomepage() {
  await requireAdminPage("content.write");

  const page = await getOrCreateHomepage();

  return (
    <AdminSection title="Homepage">
      <HomepageMirrorEditor
        pageId={page.id}
        initialBlocks={page.blocks.map((b) => ({
          id: b.id,
          blockKey: b.blockKey,
          blockType: b.blockType,
          sortOrder: b.sortOrder,
          configJson: b.configJson as Record<string, unknown>,
        }))}
      />
    </AdminSection>
  );
}
