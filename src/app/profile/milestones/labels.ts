import type { Translator } from "@/lib/i18n/translator";
import { MILESTONE_PRESETS, type PresetTier } from "@/lib/data/milestone-presets";
import { changeLabels } from "../change-labels";

/** The words of a section of milestones, which its parts in the browser cannot look up. */
export const milestoneLabels = (t: Translator, locale: string) => ({
  record: t("profile.milestones.record"),
  alreadyRecorded: t("profile.milestones.alreadyRecorded"),
  addCustom: t("profile.milestones.addCustom"),
  customTitle: t("profile.milestones.customTitle"),
  customDesc: t("profile.milestones.customDesc"),
  save: t("common.save"),
  cancel: t("common.cancel"),
  none: t("profile.milestones.none"),
  recorded: t("profile.milestones.recorded"),
  saveFailed: t("profile.milestones.saveFailed"),
  delete: t("profile.milestones.delete"),
  deleteTitle: t("profile.milestones.deleteTitle"),
  deleteBody: t("profile.milestones.deleteBody"),
  removed: t("profile.milestones.removed"),
  deleteFailed: t("profile.milestones.removeFailed"),
  change: changeLabels(t, locale),
});

export type MilestoneLabels = ReturnType<typeof milestoneLabels>;

/** A milestone recorded with one press: what is stored, and its name in the reader's language. */
export type NamedPreset = { slug: string; title: string; name: string };

export const namedPresets = (t: Translator, tier: PresetTier): NamedPreset[] =>
  MILESTONE_PRESETS[tier].map(({ slug, title }) => ({
    slug,
    title,
    name: t(`profile.milestones.preset.${slug}`),
  }));
