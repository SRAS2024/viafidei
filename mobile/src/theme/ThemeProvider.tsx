import { createContext, useContext, useEffect, useMemo, type ReactNode } from "react";
import { Appearance as RNAppearance, Platform, useColorScheme } from "react-native";

import { useSettings, type Appearance } from "@/store/settings";
import { dark, light, size, type Palette } from "./tokens";

export type Theme = {
  scheme: "light" | "dark";
  colors: Palette;
  /** 44 pt on iOS, 48 dp on Android. */
  minTarget: number;
};

export function resolveScheme(
  appearance: Appearance,
  system: string | null | undefined,
): "light" | "dark" {
  if (appearance === "system") return system === "dark" ? "dark" : "light";
  return appearance;
}

export function makeTheme(scheme: "light" | "dark", os: string = Platform.OS): Theme {
  return {
    scheme,
    colors: scheme === "dark" ? dark : light,
    minTarget: os === "android" ? size.controlAndroid : size.controlIos,
  };
}

const ThemeContext = createContext<Theme>(makeTheme("light"));

export function ThemeProvider({ children }: { children: ReactNode }) {
  const appearance = useSettings((s) => s.appearance);
  const system = useColorScheme();
  const scheme = resolveScheme(appearance, system);

  // The keyboard, alerts and share sheet follow the in-app choice too.
  useEffect(() => {
    try {
      RNAppearance.setColorScheme(appearance === "system" ? "unspecified" : appearance);
    } catch {
      // Older platforms: the app's own colours still follow the choice.
    }
  }, [appearance]);

  const theme = useMemo(() => makeTheme(scheme), [scheme]);
  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Theme {
  return useContext(ThemeContext);
}
