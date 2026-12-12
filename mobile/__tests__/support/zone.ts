/**
 * The phone in another zone than the one the app started in, as after a flight.
 *
 * The app's engine (Hermes) keeps the zone it started in for `new Date(y, m, d)` and `getDate()`,
 * while the system and Intl follow the phone (seen with the engine of React Native 0.88 itself).
 * Here the engine keeps this machine's zone, the system says the phone's, and an Intl format that
 * names no zone is the phone's.
 */
import { forgetFormats } from "@/i18n/format";

const { DateTimeFormat } = Intl;
const phone = jest.requireMock<{ getCalendars?: () => { timeZone: string }[] }>(
  "expo-localization",
);

/** The phone is in `zone` from now on. */
export function phoneIn(zone: string): void {
  phone.getCalendars = () => [{ timeZone: zone }];
  forgetFormats();
  jest
    .spyOn(Intl, "DateTimeFormat")
    .mockImplementation(
      ((tag?: string, options?: Intl.DateTimeFormatOptions) =>
        new DateTimeFormat(tag, { ...options, timeZone: options?.timeZone ?? zone })) as never,
    );
}

/** The phone is at home again: after each test. */
export function phoneHome(): void {
  delete phone.getCalendars;
  jest.mocked(Intl.DateTimeFormat).mockRestore?.();
  forgetFormats();
}
