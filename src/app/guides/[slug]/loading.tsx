import { DETAIL_SHAPES } from "@/components/ui/detail-skeleton-shapes";
import { DetailLoadingSkeleton } from "@/components/ui/TabLoadingSkeleton";

export default function GuideLoading() {
  return <DetailLoadingSkeleton {...DETAIL_SHAPES.guide} />;
}
