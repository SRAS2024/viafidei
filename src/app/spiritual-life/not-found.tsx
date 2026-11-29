import { notFoundMetadata, notFoundPage } from "@/components/ui/NotFoundMessage";

// The not-found page a missing /spiritual-life/<slug> answers with its 404 (the [slug] layout's
// gate runs above the [slug] segment's own not-found boundary).
export const generateMetadata = () => notFoundMetadata("practice");

export default function SpiritualLifeSectionNotFound() {
  return notFoundPage("practice");
}
