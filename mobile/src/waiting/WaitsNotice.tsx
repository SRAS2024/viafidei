import { View } from "react-native";

import { Button } from "@/components/Button";
import { useButtonGoes } from "@/components/buttonGoes";
import { FailureNotice, RETRY } from "@/components/FailureNotice";
import { Notice } from "@/components/Notice";
import { Text } from "@/components/Text";
import { space } from "@/theme/tokens";
import type { Why } from "./model";

/** A button under the words: one thing that can become of what waits. */
export type Way = {
  /** Which it is: `<testID>-<of>` is the button. */
  of: string;
  label: string;
  onPress: () => void;
  /** What was written is lost by it. */
  danger?: boolean;
};

/**
 * On the page or the form of something that is not, or not all, in the account yet: how it
 * stands, and what can be done about it. `why` null: nothing but the internet (or its goal) is in
 * the way, and it goes by itself. Where the member has to say what is to become of it, `ways` are
 * the answers; else Try again, or the Terms & Conditions. It stays while one is under way
 * (`doing`), so the screen reader keeps its place on the button; when another reason comes, with
 * other buttons, the reader goes to the page's heading.
 */
export function WaitsNotice({
  testID,
  why,
  text,
  live = false,
  sayKey,
  written,
  ways = [],
  doing = null,
  disabled = false,
  again,
}: {
  /** `<testID>-waits` is the notice; with a reason alone, FailureNotice's names. */
  testID: string;
  why: Why | null;
  text: string;
  /** It says itself when it comes to stand there. */
  live?: boolean;
  /** What makes its words new, where they also change with the network alone (Notice). */
  sayKey?: string;
  /** What was written, where no other page shows it. */
  written?: string | null;
  ways?: readonly Way[];
  /** The way that is being gone; RETRY for Try again. */
  doing?: string | null;
  /** Something else is under way. */
  disabled?: boolean;
  again: () => void;
}) {
  const choices = ways.map((way) => way.of);
  useButtonGoes(doing, choices.length || !why ? choices : [RETRY]);
  if (why && !ways.length) {
    return (
      <FailureNotice
        live={live}
        sayKey={sayKey}
        testID={testID}
        failure={why}
        text={text}
        busy={doing !== null}
        disabled={disabled}
        again={again}
      />
    );
  }
  return (
    <Notice
      live={live}
      sayKey={sayKey}
      testID={`${testID}-waits`}
      tone={why ? "info" : "offline"}
      text={text}
      action={
        ways.length ? (
          <View style={{ gap: space.tight }}>
            {written ? (
              <Text variant="note" testID={`${testID}-written`}>
                {written}
              </Text>
            ) : null}
            {ways.map(({ of, label, onPress, danger }) => (
              <Button
                key={of}
                testID={`${testID}-${of}`}
                variant={danger ? "danger" : "secondary"}
                block
                label={label}
                busy={doing === of}
                disabled={disabled || doing !== null}
                onPress={onPress}
              />
            ))}
          </View>
        ) : undefined
      }
    />
  );
}
