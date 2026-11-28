import { makeSavedHandlers } from "@/lib/http/saved-routes";
import { listSavedForKind } from "@/lib/data/saved";

export const { GET, POST, DELETE } = makeSavedHandlers("spiritual-practice", (userId) =>
  listSavedForKind("spiritual-practice", userId),
);
