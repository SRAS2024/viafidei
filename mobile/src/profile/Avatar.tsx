import { useRef, useState, type ComponentRef } from "react";
import {
  ActionSheetIOS,
  ActivityIndicator,
  Alert,
  findNodeHandle,
  Image,
  Platform,
  View,
  type AccessibilityActionEvent,
} from "react-native";
import * as Network from "expo-network";

import { announce } from "@/a11y";
import { removeProfilePhoto, setProfilePhoto } from "@/account";
import { Focusable, ListRow, Notice, Sheet, Text } from "@/components";
import { haptics } from "@/feedback/haptics";
import { useT } from "@/i18n";
import { Glyph } from "@/parish/glyphs";
import { heldForAgreement } from "@/sync/account";
import { useTheme } from "@/theme";
import { space } from "@/theme/tokens";
import { initialsOf, photoErrorKey, pickSquarePhoto } from "./photo";

type Member = {
  firstName: string;
  lastName: string;
  /** Undefined: the server does not know photos yet (initials only, no actions). */
  photoUrl?: string | null;
};

/** A photo can be set only while the device is online (refused with the offline notice). */
async function online(): Promise<boolean> {
  try {
    const state = await Network.getNetworkStateAsync();
    return state.isConnected !== false && state.isInternetReachable !== false;
  } catch {
    return true;
  }
}

/**
 * Choosing and removing the photo (DESIGN-1.1 §5.3): busy while it saves, "Saving photo…"
 * then "Photo saved" said at once (nothing moved), a Notice for a refusal (the old photo
 * stays), the Agreement shown when the account is held.
 */
export function usePhotoActions() {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busyRef = useRef(false);

  const run = async (work: () => Promise<void>, done: string) => {
    if (busyRef.current) return;
    if (!(await online())) {
      haptics.error();
      setError(t("account.offline"));
      return;
    }
    busyRef.current = true;
    setBusy(true);
    setError(null);
    try {
      await work();
      haptics.success();
      announce(done);
    } catch (e) {
      if (!heldForAgreement(e)) {
        haptics.error();
        setError(t(photoErrorKey(e)));
      }
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const choose = async () => {
    if (busyRef.current) return;
    if (!(await online())) {
      haptics.error();
      setError(t("account.offline"));
      return;
    }
    let photo: string | null;
    try {
      photo = await pickSquarePhoto();
    } catch (e) {
      haptics.error();
      setError(t(photoErrorKey(e)));
      return;
    }
    if (!photo) return;
    const chosen = photo;
    announce(t("site:profile.avatar.saving"));
    await run(() => setProfilePhoto(chosen), t("site:profile.avatar.saved"));
  };

  const remove = () => {
    haptics.warning();
    Alert.alert(t("profile.photo.removeConfirm"), undefined, [
      { text: t("site:common.cancel"), style: "cancel" },
      {
        text: t("site:common.remove"),
        style: "destructive",
        onPress: () => void run(removeProfilePhoto, t("profile.photo.removed")),
      },
    ]);
  };

  return { busy, error, choose, remove, clearError: () => setError(null) };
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
    actions.clearError();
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
      {actions.error ? (
        <View style={{ alignSelf: "stretch" }}>
          <Notice live tone="error" text={actions.error} testID="photo-error" />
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
