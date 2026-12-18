import { changeLabels } from "@/app/profile/change-labels";
import { requireUser } from "@/lib/auth";
import { listMilestones } from "@/lib/data/milestones";
import { getTranslator } from "@/lib/i18n/server";
import { logPageError } from "@/lib/observability/page-errors";
import { ITEM_SLUG, receivedNameKey, slugsOf, type SacramentKey } from "@/lib/sacraments/received";

import type { HeldRecord } from "./received-here";
import { SacramentAdd, type SacramentAddLabels } from "./SacramentAdd";

/** The member's records of one sacrament, or none when they could not be read. */
async function heldRecords(userId: string, sacrament: SacramentKey): Promise<HeldRecord[]> {
  try {
    const slugs = slugsOf(sacrament);
    const milestones = await listMilestones(userId, "SACRAMENT");
    return milestones.filter((m) => slugs.includes(m.slug)).map(({ id, slug }) => ({ id, slug }));
  } catch (error) {
    // The control still works: a press that finds it recorded already says so.
    logPageError({ route: `/sacraments/${ITEM_SLUG[sacrament]}`, entityType: "Milestone", error });
    return [];
  }
}

/**
 * Server component: the add control on one of the seven sacraments' pages, in place of Save
 * (SacramentAdd), with whether the reader is signed in, what they have recorded of it, and
 * its words in the reader's language.
 */
export async function SacramentAddButton({ sacrament }: { sacrament: SacramentKey }) {
  const user = await requireUser();
  const records = user ? await heldRecords(user.id, sacrament) : [];
  const { t, locale } = await getTranslator();
  const name = t(receivedNameKey({ key: sacrament, degree: null }));
  const labels: SacramentAddLabels = {
    drawn: sacrament === "anointing" ? t("sacraments.add.anointing") : name,
    name,
    hint: t("sacraments.add.hint"),
    receivedHint: t("sacraments.add.receivedHint"),
    added: t("sacraments.said.added"),
    removed: t("sacraments.said.removed"),
    removeQuestion: t("sacraments.removeQuestion"),
    remove: t("save.remove"),
    cancel: t("save.cancel"),
    saveFailed: t("profile.milestones.saveFailed"),
    removeFailed: t("profile.milestones.removeFailed"),
    signIn: t("sacraments.signIn"),
    loginCta: t("nav.login"),
    registerCta: t("loginRequired.createAccount"),
    close: t("loginRequired.close"),
    change: changeLabels(t, locale),
    orders:
      sacrament === "holyOrders"
        ? {
            title: name,
            lede: t("sacraments.orders.lede"),
            degrees: {
              deacon: t("label.role.deacon"),
              priest: t("label.role.priest"),
              bishop: t("label.role.bishop"),
            },
            save: t("common.save"),
            cancel: t("common.cancel"),
            remove: t("sacraments.orders.remove"),
            change: t("sacraments.orders.change"),
            changeNamed: t("sacraments.orders.changeNamed"),
            changed: t("sacraments.orders.changed"),
            hint: t("sacraments.orders.hint"),
            names: {
              deacon: t(receivedNameKey({ key: "holyOrders", degree: "deacon" })),
              priest: t(receivedNameKey({ key: "holyOrders", degree: "priest" })),
              bishop: t(receivedNameKey({ key: "holyOrders", degree: "bishop" })),
              none: name,
            },
          }
        : undefined,
  };
  return (
    <SacramentAdd
      sacrament={sacrament}
      signedIn={Boolean(user)}
      records={records}
      labels={labels}
    />
  );
}
