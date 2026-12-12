/**
 * The settings' place on a member's shelf (./shelf.ts).
 *
 * When a login ends, the settings stay on the phone as they are: what goes on the shelf is which
 * of them the account has not heard of, and what they said. When another member comes, the ones
 * that say something about a person go back to how the app begins, and theirs go on the shelf
 * too. The language and the look stay: whoever signs in next has them before their eyes.
 */
import {
  FOLLOWING,
  NOTHING_UNSENT,
  useAccount,
  type Following,
  type UnsentSettings,
} from "@/store/account";
import { changeKept } from "@/store/phone";
import { DEFAULT_SETTINGS, migrateSettings, SETTINGS_VERSION, useSettings } from "@/store/settings";

const PERSONAL = ["prayerLanguage", "voice", "rate", "church", "myParish", "parishNotice"] as const;

type Name = Following | (typeof PERSONAL)[number];
type Values = Partial<Pick<typeof DEFAULT_SETTINGS, Name>>;

export type SettingsPart = {
  /** What the member changed here and their account has not heard of; null: nothing. */
  unsent: UnsentSettings | null;
  values: Values;
  /** This phone had taken the account's settings: what it says later is news. */
  taken?: true;
  /** Another member came: what the phone says now is no longer theirs. */
  away?: true;
};

function pick(from: object, names: readonly string[]): Values {
  return Object.fromEntries(
    Object.entries(from).filter(([name]) => names.includes(name)),
  ) as Values;
}

const namesOf = ({ settings, parish, church }: UnsentSettings): Name[] => [
  ...settings,
  ...(parish ? (["myParish"] as const) : []),
  ...(church ? (["church"] as const) : []),
];

/** The login of `owner` ends: what their account has not heard of, or null. */
export function takeUnsentSettings(owner: string): SettingsPart | null {
  const { unsent, settingsUserId } = useAccount.getState();
  const names = namesOf(unsent);
  const some = names.length > 0 || unsent.notice !== null;
  const taken = settingsUserId === owner;
  if (!some && !taken) return null;
  return {
    unsent: some ? unsent : null,
    values: pick(useSettings.getState(), names),
    ...(taken ? { taken } : null),
  };
}

/** Another member comes: the ones that say something about the person who was here. */
export function takePersonalSettings(): SettingsPart {
  const here = useSettings.getState();
  // One that is as the app begins says nothing, and will be so again.
  const said = PERSONAL.filter((name) => here[name] !== DEFAULT_SETTINGS[name]);
  return { unsent: null, values: pick(here, said), away: true };
}

/** They are as the app begins. A parish that somebody chose here since (`keepParish`) stays. */
export function forgetPersonalSettings(keepParish = false): void {
  const { myParish: _parish, ...rest } = pick(DEFAULT_SETTINGS, PERSONAL);
  changeKept(useSettings, () => ({ ...rest, ...(keepParish ? null : { myParish: null }) }));
}

/**
 * Puts them back for `owner`, the part put away last first. What they changed here since stands.
 * Once they are in, only what their account has not heard of is put back: it has told the rest.
 */
export function giveBackSettings(owner: string, parts: readonly SettingsPart[]): void {
  const { user, unsent: since, setUnsent, setSettingsUserId } = useAccount.getState();
  const waiting = parts.flatMap((p) => p.unsent ?? []);
  const unsent: UnsentSettings = {
    settings: FOLLOWING.filter((f) => [since, ...waiting].some((u) => u.settings?.includes(f))),
    parish: [since, ...waiting].some((u) => u.parish),
    church: [since, ...waiting].some((u) => u.church),
    notice: since.notice ?? waiting.find((u) => u.notice)?.notice ?? NOTHING_UNSENT.notice,
  };
  if (parts.some((p) => p.away)) {
    const values = Object.assign({}, ...[...parts].reverse().map((p) => p.values)) as Values;
    const names = Object.keys(values).filter(
      (name) =>
        !(namesOf(since) as string[]).includes(name) &&
        (!user || (namesOf(unsent) as string[]).includes(name)),
    );
    useSettings.setState(pick(migrateSettings(values, SETTINGS_VERSION), names));
  }
  setUnsent(unsent);
  if (parts.some((p) => p.taken)) setSettingsUserId(owner);
}
