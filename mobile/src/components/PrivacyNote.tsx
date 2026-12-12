import { Focusable } from "@/components/Focusable";
import { Text } from "@/components/Text";
import { useNav } from "@/routes/nav";
import { useTheme } from "@/theme";

/**
 * The website's privacy line under its support form (`.vf-form-note` with its link to
 * /privacy), drawn as the website draws it: a faint sentence whose last words are the link. One
 * stop for the screen reader, named by the whole sentence (the drawn words, so Voice Control
 * finds it), that opens the app's own Privacy Policy over the form (1.4): what was typed stays,
 * and the cursor comes back to the line.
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
  const router = useNav();
  const { minTarget } = useTheme();
  return (
    <Focusable
      testID={testID}
      accessibilityRole="link"
      accessibilityLabel={`${before}${link}${after}`.trim()}
      onPress={() => router.push("/account/privacy")}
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
