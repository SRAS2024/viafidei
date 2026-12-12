import { useLocalSearchParams } from "expo-router";

/** One of the page's own route params as text: "" when the address has none. */
export function useParam(name: string): string {
  const value = useLocalSearchParams()[name];
  return typeof value === "string" ? value : "";
}
