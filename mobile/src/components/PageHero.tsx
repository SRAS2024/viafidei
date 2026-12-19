import type { ReactNode, RefObject } from "react";
import { View } from "react-native";

import { useVoiceFor, type ViewRef } from "@/a11y";
import { useTheme } from "@/theme";
import { site, space, type } from "@/theme/tokens";
import { Eyebrow, type EyebrowKind } from "./Eyebrow";
import { Text } from "./Text";

/** Pure and tested: a label that only repeats the title ("Prayers" over "Prayers") says nothing. */
export function heroLabel(eyebrow: string | null | undefined, title: string): string | null {
  return eyebrow && eyebrow.trim().toLowerCase() !== title.trim().toLowerCase() ? eyebrow : null;
}

/**
 * A list page's opening, as the website's (.vf-page-hero): the small label, the title in
 * Cormorant 36 and the sentence under it, all centred and balanced, the list a related
 * distance below. The title is the page's one heading: the screen reader lands on it when the
 * page opens (give its ref to Screen as `headingRef`, with `titleHidden`).
 */
export function PageHero({
  eyebrow,
  title,
  subtitle,
  titleLang,
  headingRef,
  testID,
}: {
  eyebrow?: string | null;
  title: string;
  subtitle?: string | null;
  titleLang?: string;
  headingRef?: RefObject<ViewRef | null>;
  testID?: string;
}) {
  const voice = useVoiceFor();
  const label = heroLabel(eyebrow, title);
  return (
    <View
      testID={testID}
      style={{
        paddingHorizontal: space.gutter,
        paddingTop: site.pageTop,
        paddingBottom: site.heroBottom,
        alignItems: "center",
      }}
    >
      {label ? (
        <Eyebrow align="center" testID={testID ? `${testID}-eyebrow` : undefined}>
          {label}
        </Eyebrow>
      ) : null}
      <View
        ref={headingRef}
        accessible
        accessibilityRole="header"
        accessibilityLabel={title}
        accessibilityLanguage={voice(titleLang)}
        testID="screen-title"
        style={{ alignSelf: "stretch", marginTop: label ? space.tight : 0 }}
      >
        <Text
          variant="pageTitle"
          lang={titleLang}
          style={{ textAlign: "center" }}
          textBreakStrategy="balanced"
          lineBreakStrategyIOS="push-out"
        >
          {title}
        </Text>
      </View>
      {subtitle ? (
        <Text
          variant="lede"
          tone="soft"
          style={{ marginTop: space.close, maxWidth: site.ledeMax, textAlign: "center" }}
          textBreakStrategy="balanced"
          lineBreakStrategyIOS="push-out"
        >
          {subtitle}
        </Text>
      ) : null}
    </View>
  );
}

/**
 * An item page's opening, as the website's (.vf-detail-header): the label over the title,
 * the title in Cormorant 36 set to the left, the subtitle in italic, then what the page puts
 * under them (its facts, its row of boxes, its lede), the page's text a related distance
 * below. A title's closing bracket ("Litany of Loreto (Litany of the Blessed Virgin Mary)")
 * is set after it in a lighter voice, as the website's prayer titles.
 */
export function DetailHeader({
  eyebrow,
  eyebrowKind,
  title,
  subtitle,
  titleLang,
  subtitleLang,
  headingRef,
  children,
  testID,
}: {
  eyebrow?: string | null;
  /** The label's family's kind (familyEyebrowKind): a sacrament's group. */
  eyebrowKind?: EyebrowKind;
  title: string;
  subtitle?: string | null;
  titleLang?: string;
  subtitleLang?: string;
  headingRef?: RefObject<ViewRef | null>;
  children?: ReactNode;
  testID?: string;
}) {
  const { colors } = useTheme();
  const voice = useVoiceFor();
  const label = heroLabel(eyebrow, title);
  const parts = /^(.*\S)\s+(\((?!\d)[^()]+\))$/.exec(title);
  return (
    <View
      testID={testID}
      style={{
        paddingHorizontal: space.gutter,
        paddingTop: site.pageTop,
        paddingBottom: site.heroBottom,
      }}
    >
      {label ? (
        <Eyebrow kind={eyebrowKind} testID={testID ? `${testID}-eyebrow` : undefined}>
          {label}
        </Eyebrow>
      ) : null}
      <View
        ref={headingRef}
        accessible
        accessibilityRole="header"
        accessibilityLabel={title}
        accessibilityLanguage={voice(titleLang)}
        testID="screen-title"
        style={{ marginTop: label ? space.tight : 0 }}
      >
        <Text variant="pageTitle" lang={titleLang}>
          {parts ? parts[1] : title}
        </Text>
        {parts ? (
          // The website's .vf-detail-title-aside: its own line, the lede's size, in italic.
          <Text
            variant="lede"
            italic
            lang={titleLang}
            style={{
              marginTop: 6,
              color: colors.inkSoft,
              lineHeight: Math.round(type.lede.size * 1.3),
            }}
          >
            {parts[2]}
          </Text>
        ) : null}
      </View>
      {subtitle ? (
        <Text
          variant="lede"
          tone="soft"
          italic
          lang={subtitleLang}
          style={{ marginTop: space.tight, lineHeight: Math.round(type.lede.size * 1.4) }}
        >
          {subtitle}
        </Text>
      ) : null}
      {children}
    </View>
  );
}
