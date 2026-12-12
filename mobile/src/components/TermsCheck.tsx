import type { Ref } from "react";
import { Pressable, useWindowDimensions, View } from "react-native";

import type { ViewRef } from "@/a11y";
import { useT, type Translate } from "@/i18n";
import { useNav } from "@/routes/nav";
import { useTheme } from "@/theme";
import { space, type } from "@/theme/tokens";
import { CHECK_MARK, checkboxA11y, CheckMark } from "./Checkbox";
import { Focusable } from "./Focusable";
import { Text } from "./Text";
import { TextLink } from "./TextLink";

/** The sentence grows with the reader's text size up to this, as every checkbox's words do. */
const MAX_SIZE = 2.4;
/** The space between two words of the sentence's typeface (Cormorant Garamond), in em. */
const SPACE_EM = 0.234;

/** Pure and tested: the control's one sentence, as it is drawn and as the box is named. */
export function termsSentence(t: Translate): string {
  return `${t("agree.before")}${t("agree.link")}${t("agree.after")}`.trim();
}

/**
 * The one agreement control (1.4, design D7): an empty checkbox and the words "I Agree with
 * Terms & Conditions", and nothing else. Two stops: the checkbox, whose name is the whole
 * sentence, and the underlined "Terms & Conditions", a link that opens the app's own page over
 * the form (what was typed stays, and the screen reader comes back to the link). They stand side
 * by side, never one inside the other: VoiceOver presses the middle of what it is on, so a link
 * inside the checkbox would be pressed instead of it.
 *
 * `error` ("Check this box to continue.") is drawn under the sentence and spoken with the box
 * (checkboxA11y), so the page only moves the screen reader to the box (`ref`). `busy`: the
 * answer is on its way to the server, so it is not changed, and no page opens over the one that
 * is about to close.
 */
export function TermsCheck({
  ref,
  checked,
  onChange,
  busy = false,
  error,
}: {
  ref?: Ref<ViewRef>;
  checked: boolean;
  onChange: (checked: boolean) => void;
  busy?: boolean;
  error?: string | null;
}) {
  const t = useT();
  const router = useNav();
  const { minTarget } = useTheme();
  const { fontScale } = useWindowDimensions();
  const before = t("agree.before");
  const after = t("agree.after");
  // The spaces belong to the words: where the language writes one, it is left as room.
  const gap = Math.round(type.note.size * Math.min(fontScale, MAX_SIZE) * SPACE_EM);
  // The words start here, on every line. With no words before the link (Latin, Korean), the box
  // alone is the checkbox's whole target.
  const indent = before ? CHECK_MARK + space.close : minTarget;
  const words = { variant: "note", maxFontSizeMultiplier: MAX_SIZE } as const;
  return (
    <View style={{ gap: space.hair }} testID="terms-check">
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          alignItems: "center",
          paddingLeft: indent,
        }}
      >
        <Focusable
          ref={ref}
          testID="check-agreement"
          accessibilityRole="checkbox"
          {...checkboxA11y(termsSentence(t), error)}
          accessibilityState={{ checked, disabled: busy }}
          disabled={busy}
          onPress={() => onChange(!checked)}
          style={{
            minHeight: minTarget,
            minWidth: minTarget,
            marginLeft: -indent,
            marginRight: /\s$/.test(before) ? gap : 0,
            flexShrink: 1,
            flexDirection: "row",
            alignItems: "center",
            gap: space.close,
          }}
        >
          <CheckMark checked={checked} error={Boolean(error)} />
          {before ? (
            <Text {...words} style={{ flexShrink: 1 }}>
              {before.trim()}
            </Text>
          ) : null}
        </Focusable>
        <TextLink
          testID="terms-link"
          label={t("agree.link")}
          disabled={busy}
          maxFontSizeMultiplier={MAX_SIZE}
          onPress={() => router.push("/account/terms")}
          // A short link (Korean's two letters) keeps its full target: the room is left on the
          // box's side, never inside the sentence.
          style={before ? null : { alignItems: "flex-end" }}
        />
        {after ? (
          // The end of the sentence presses the box too. The screen reader has heard it with the
          // box's name, so it is no stop of its own.
          <Pressable
            onPress={() => onChange(!checked)}
            disabled={busy}
            accessible={false}
            focusable={false}
            importantForAccessibility="no-hide-descendants"
            accessibilityElementsHidden
            style={{
              minHeight: minTarget,
              justifyContent: "center",
              flexShrink: 1,
              marginLeft: /^\s/.test(after) ? gap : 0,
            }}
          >
            <Text {...words}>{after.trim()}</Text>
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <Text
          variant="meta"
          tone="error"
          testID="check-agreement-error"
          importantForAccessibility="no"
          accessibilityElementsHidden
          style={{ paddingLeft: indent }}
        >
          {error}
        </Text>
      ) : null}
    </View>
  );
}
