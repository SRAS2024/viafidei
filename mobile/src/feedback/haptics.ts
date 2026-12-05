/**
 * The app's small haptic vocabulary (DESIGN-1.1 §9.6; S3), the only place expo-haptics is
 * used. M0: every call does nothing until S3 builds it.
 */
export const haptics: {
  selection(): void;
  light(): void;
  success(): void;
  warning(): void;
  error(): void;
} = {
  selection: () => undefined,
  light: () => undefined,
  success: () => undefined,
  warning: () => undefined,
  error: () => undefined,
};
