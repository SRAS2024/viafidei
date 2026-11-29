import { createContext, use, useEffect, useRef, type ReactNode } from "react";
import { View } from "react-native";

import type { ViewRef } from "@/a11y";
import { Text } from "./Text";

export type Anchors = {
  register: (id: string, ref: React.RefObject<ViewRef | null>) => () => void;
  /** Scrolls to the anchor and moves the screen reader onto it. False if it isn't drawn. */
  jumpTo: (id: string) => boolean;
};

export const AnchorContext = createContext<Anchors>({
  register: () => () => undefined,
  jumpTo: () => false,
});

export function useAnchors(): Anchors {
  return use(AnchorContext);
}

/**
 * A section heading that "On this page" links can jump to: it is a header for the screen
 * reader, and the cursor lands on it after the jump (the website's focusable h2).
 */
export function AnchorHeading({
  id,
  title,
  lang,
  variant = "section",
  children,
}: {
  id: string;
  title: string;
  lang?: string;
  variant?: "section" | "subsection";
  children?: ReactNode;
}) {
  const ref = useRef<ViewRef>(null);
  const anchors = useAnchors();
  useEffect(() => anchors.register(id, ref), [anchors, id]);
  return (
    <View
      ref={ref}
      collapsable={false}
      accessible
      accessibilityRole="header"
      accessibilityLabel={title}
      accessibilityLanguage={lang}
      testID={`anchor-${id}`}
    >
      <Text variant={variant} lang={lang}>
        {title}
      </Text>
      {children}
    </View>
  );
}
