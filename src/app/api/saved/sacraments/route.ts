import { makeSavedHandlers } from "@/lib/http/saved-routes";
import { listSavedForKind } from "@/lib/data/saved";

export const { GET, POST, DELETE } = makeSavedHandlers("sacrament", (userId) =>
  listSavedForKind("sacrament", userId),
);
