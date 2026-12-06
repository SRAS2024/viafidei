import { Focusable } from "@/components/Focusable";
import { Text } from "@/components/Text";
import { useT } from "@/i18n";
import { openExternal, PRIVACY_URL } from "@/routes/links";
import { useTheme } from "@/theme";

/**
 * The website's privacy line under a form (`.vf-form-note` with its link to /privacy, on the
 * register and support forms), drawn as the website draws it: a faint sentence whose last
 * words are the link. One stop for the screen reader, named by the whole sentence (the drawn
 * words, so Voice Control finds it), that opens the privacy policy in the browser. On Create
 * account it is the way to the privacy policy before any account exists (App Review 5.1.1).
 */
export function PrivacyNote({
  before,
  link,
  after,
  testID,
}: {
  before: string;
  link: string;
  after: string;
  testID?: string;
}) {
  const t = useT();
  const { minTarget } = useTheme();
  return (
    <Focusable
      testID={testID}
      accessibilityRole="link"
      accessibilityLabel={`${before}${link}${after}`.trim()}
      accessibilityHint={t("common.opensBrowser")}
      onPress={() => openExternal(PRIVACY_URL)}
      style={{ minHeight: minTarget, justifyContent: "center" }}
    >
      <Text variant="meta" tone="faint">
        {before}
        <Text variant="meta" tone="link" style={{ textDecorationLine: "underline" }}>
          {link}
        </Text>
        {after}
      </Text>
    </Focusable>
  );
}
