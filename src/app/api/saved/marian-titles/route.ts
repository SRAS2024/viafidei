import { makeSavedHandlers } from "@/lib/http/saved-routes";
import { listSavedForKind } from "@/lib/data/saved";

export const { GET, POST, DELETE } = makeSavedHandlers("marian-title", (userId) =>
  listSavedForKind("marian-title", userId),
);
