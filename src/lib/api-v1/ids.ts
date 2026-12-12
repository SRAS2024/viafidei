import { V1Error } from "./http";

/** The id an app made for what it creates already names something that is not its own. */
export const idTaken = () =>
  new V1Error("conflict", "This id is already in use. Make a new one.", { reason: "id_taken" });
