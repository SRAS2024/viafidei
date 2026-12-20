import { use, useEffect, useRef, useState, type ComponentRef } from "react";
import {
  ActionSheetIOS,
  ActivityIndicator,
  findNodeHandle,
  Image,
  Platform,
  View,
  type AccessibilityActionEvent,
} from "react-native";

import { announce, ScreenFocusContext } from "@/a11y";
import { removeProfilePhoto, setProfilePhoto } from "@/account";
import { phoneOffline } from "@/api/errors";
import { askFirst, Focusable, ListRow, Notice, Sheet, Text } from "@/components";
import { haptics } from "@/feedback/haptics";
import { useT, type MessageKey } from "@/i18n";
import { useOfflineNow } from "@/offline/network";
import { Glyph } from "@/parish/glyphs";
import { onlineNow } from "@/parish/online";
import { saidElsewhere } from "@/sync/account";
import { useTheme } from "@/theme";
import { space } from "@/theme/tokens";
import { initialsOf, photoErrorKey, pickSquarePhoto } from "./photo";

type Member = {
  firstName: string;
  lastName: string;
  /** Undefined: the server does not know photos yet (initials only, no actions). */
  photoUrl?: string | null;
};

/** The refusals of a phone without the internet (photoErrorKey), which end when it is back. */
const OFFLINE_KEYS: ReadonlySet<MessageKey> = new Set([
  "offline.changesNeedInternet",
  "account.offline",
]);

/** The picker, the menu or the question has closed by then, and the reader is back on the photo. */
const BACK_ON_THE_PHOTO_MS = 750;
const backOnThePhoto = () => new Promise<void>((done) => setTimeout(done, BACK_ON_THE_PHOTO_MS));

/**
 * Choosing and removing the photo (DESIGN-1.1 §5.3): only while the device is online; busy
 * while it saves, a Notice for a refusal (the old photo stays), the Agreement shown when the
 * account is held. What there is to say ("Saving photo…", "Photo saved", "Photo removed", what
 * stopped it) waits until the picker, the menu or the question has closed, which cuts it off.
 */
export function usePhotoActions() {
  const t = useT();
  const [busy, setBusy] = useState(false);
  // What stopped the last try: its own notice each time, so the same reason is said again.
  // `offline`: the phone was offline (the change needs the internet).
  const [problem, setProblem] = useState<{ text: string; of: number; offline: boolean } | null>(
    null,
  );
  const tries = useRef(0);
  const underWay = useRef(false);
  // Round 5 (iPhone round-2 F2): the offline refusal stayed under the photo, and was read there,
  // long after the phone was back online (Profile's page stays). It goes as soon as the phone is
  // online again, and when Profile is left (no longer the page in front). Nothing is said of it.
  const clearOffline = () => setProblem((p) => (p?.offline ? null : p));
  const offline = useOfflineNow();
  // Kept from the render before (React's own pattern for it): the network has just come back.
  const [wasOffline, setWasOffline] = useState(offline);
  if (wasOffline !== offline) {
    setWasOffline(offline);
    if (!offline && problem?.offline) setProblem(null);
  }
  const whileShown = use(ScreenFocusContext)?.whileShown;
  useEffect(() => whileShown?.(() => clearOffline), [whileShown]);

  /**
   * One try at a time. `work` gives the words for its end, or null when nothing was done. It tells
   * when the picker has closed, and when the photo is busy from then on (and what that is called).
   */
  const attempt = async (
    work: (now: { closed: () => void; busy: (saying?: string) => void }) => Promise<string | null>,
    failed?: MessageKey,
  ) => {
    if (underWay.current) return;
    underWay.current = true;
    tries.current += 1;
    setProblem(null);
    let back = backOnThePhoto();
    let over = false;
    try {
      if (!(await onlineNow())) throw phoneOffline();
      const done = await work({
        closed: () => {
          back = backOnThePhoto();
        },
        busy: (saying) => {
          setBusy(true);
          if (saying) void back.then(() => (over ? undefined : announce(saying)));
        },
      });
      over = true;
      if (done === null) return;
      haptics.success();
      await back;
      announce(done);
    } catch (e) {
      over = true;
      await back;
      if (saidElsewhere(e)) return;
      haptics.error();
      const key = photoErrorKey(e, failed);
      setProblem({ text: t(key), of: tries.current, offline: OFFLINE_KEYS.has(key) });
    } finally {
      underWay.current = false;
      setBusy(false);
    }
  };

  const choose = () =>
    attempt(async ({ closed, busy }) => {
      const photo = await pickSquarePhoto().finally(closed);
      if (!photo) return null;
      busy(t("site:profile.avatar.saving"));
      await setProfilePhoto(photo);
      return t("site:profile.avatar.saved");
    });

  const remove = () =>
    askFirst(t, {
      title: t("profile.photo.removeConfirm"),
      yes: t("site:common.remove"),
      onYes: () =>
        void attempt(async ({ busy }) => {
          busy();
          await removeProfilePhoto();
          return t("profile.photo.removed");
        }, "profile.photo.removeFailed"),
    });

  return { busy, problem, choose, remove };
}

/**
 * The profile photo at the top of Profile, as the website's (.vf-avatar): the photo in a
 * circle, or the initials; a pencil badge (decorative: the whole avatar is the button).
 * "Profile photo, set, button"; its actions Choose from library and Remove photo are also
 * offered to VoiceOver and TalkBack directly, so the menu is optional for them.
 */
export function Avatar({
  member,
  size,
  testID = "avatar",
}: {
  member: Member;
  size: number;
  testID?: string;
}) {
  const t = useT();
  const { colors } = useTheme();
  const actions = usePhotoActions();
  const [sheet, setSheet] = useState(false);
  // An address that failed to load (a photo removed on the website): the initials instead.
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const ref = useRef<ComponentRef<typeof View>>(null);
  const supported = member.photoUrl !== undefined;
  // The account keeps a photo: it can be removed even when its picture does not load here.
  const stored = Boolean(member.photoUrl);
  // What is drawn: the photo, unless its address failed to load (the initials instead).
  const photo = member.photoUrl && member.photoUrl !== failedUrl ? member.photoUrl : null;
  const initials = initialsOf(member.firstName, member.lastName);
  const badge = Math.round(size * (32 / 112));

  const circle = (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        borderWidth: 1,
        borderColor: colors.ruleStrong,
        backgroundColor: colors.paperBright,
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
        opacity: actions.busy ? 0.5 : 1,
      }}
    >
      {photo ? (
        <Image
          source={{ uri: photo }}
          style={{ width: size, height: size }}
          accessible={false}
          onError={() => setFailedUrl(photo)}
          testID={`${testID}-image`}
        />
      ) : (
        <Text
          variant="display"
          weight="strong"
          allowFontScaling={false}
          style={{ fontSize: Math.round(size * (44 / 112)), lineHeight: Math.round(size * 0.5) }}
          testID={`${testID}-initials`}
        >
          {initials}
        </Text>
      )}
    </View>
  );

  if (!supported) {
    return (
      <View
        testID={testID}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{ alignSelf: "center" }}
      >
        {circle}
      </View>
    );
  }

  const choose = () => void actions.choose();
  const openMenu = () => {
    if (actions.busy) return;
    if (Platform.OS === "ios") {
      const options = stored
        ? [t("profile.photo.choose"), t("profile.photo.remove"), t("site:common.cancel")]
        : [t("profile.photo.choose"), t("site:common.cancel")];
      const anchor = ref.current ? findNodeHandle(ref.current) : null;
      ActionSheetIOS.showActionSheetWithOptions(
        {
          options,
          cancelButtonIndex: options.length - 1,
          destructiveButtonIndex: stored ? 1 : undefined,
          ...(anchor ? { anchor } : {}),
        },
        (index) => {
          if (index === 0) choose();
          else if (stored && index === 1) actions.remove();
        },
      );
      return;
    }
    setSheet(true);
  };

  const a11yActions = [
    { name: "choose", label: t("profile.photo.choose") },
    ...(stored ? [{ name: "remove", label: t("profile.photo.remove") }] : []),
  ];
  const onAction = (e: AccessibilityActionEvent) => {
    if (e.nativeEvent.actionName === "choose") choose();
    else if (e.nativeEvent.actionName === "remove" && stored) actions.remove();
  };

  return (
    <View style={{ alignItems: "center", gap: space.close }}>
      <Focusable
        ref={ref}
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={t("profile.photo")}
        accessibilityValue={{ text: stored ? t("profile.photo.set") : t("profile.photo.none") }}
        accessibilityHint={t("profile.photo.hint")}
        accessibilityState={{ busy: actions.busy }}
        accessibilityActions={a11yActions}
        onAccessibilityAction={onAction}
        onPress={openMenu}
        style={({ pressed }) => ({
          borderRadius: size / 2 + 4,
          padding: 2,
          opacity: pressed ? 0.85 : 1,
        })}
      >
        {circle}
        {actions.busy ? (
          <View
            aria-hidden
            style={{
              position: "absolute",
              top: 0,
              bottom: 0,
              left: 0,
              right: 0,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <ActivityIndicator color={colors.ink} />
          </View>
        ) : null}
        <View
          aria-hidden
          style={{
            position: "absolute",
            right: 2,
            bottom: 2,
            width: badge,
            height: badge,
            borderRadius: badge / 2,
            backgroundColor: colors.ink,
            borderWidth: 2,
            borderColor: colors.paper,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Glyph name="pencil" size={Math.round(badge * 0.56)} color={colors.paper} />
        </View>
      </Focusable>
      {actions.problem ? (
        <View key={actions.problem.of} style={{ alignSelf: "stretch" }}>
          <Notice live="anywhere" tone="error" text={actions.problem.text} testID="photo-error" />
        </View>
      ) : null}
      <Sheet
        visible={sheet}
        title={t("profile.photo")}
        onClose={() => setSheet(false)}
        testID="photo-sheet"
      >
        <ListRow
          title={t("profile.photo.choose")}
          role="button"
          testID="photo-choose"
          onPress={() => {
            setSheet(false);
            // The picker opens once the sheet has gone (a screen never opens under a sheet).
            setTimeout(choose, 300);
          }}
        />
        {stored ? (
          <ListRow
            title={t("profile.photo.remove")}
            role="button"
            testID="photo-remove"
            onPress={() => {
              setSheet(false);
              setTimeout(actions.remove, 300);
            }}
          />
        ) : null}
      </Sheet>
    </View>
  );
}
