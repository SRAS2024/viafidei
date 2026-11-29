import { notFoundMetadata, notFoundPage } from "@/components/ui/NotFoundMessage";

// The not-found page a missing /rites/<slug> answers with its 404 (the [slug] layout's
// gate runs above the [slug] segment's own not-found boundary).
export const generateMetadata = () => notFoundMetadata("rite");

export default function RiteSectionNotFound() {
  return notFoundPage("rite");
}
