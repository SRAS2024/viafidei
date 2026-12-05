import { DETAIL_SHAPES } from "@/components/ui/detail-skeleton-shapes";
import { DetailLoadingSkeleton } from "@/components/ui/TabLoadingSkeleton";

export default function Loading() {
  return <DetailLoadingSkeleton {...DETAIL_SHAPES.liturgyEntry} />;
}
