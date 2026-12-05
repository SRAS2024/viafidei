import { useState } from "react";
import { View } from "react-native";

import { announce } from "@/a11y";
import { useApiResource } from "@/api/hooks";
import type { Today } from "@/api/types";
import {
  Button,
  ButtonRow,
  DatePicker,
  IconButton,
  ListRow,
  Screen,
  Sheet,
  Text,
} from "@/components";
import { useT, type MessageKey } from "@/i18n";
import { DayState } from "@/screens/DayView";
import { addDays, civilDate, deviceTimeZone, formatDate, inRange } from "@/screens/time";
import { CHURCHES, useSettings, type Church } from "@/store/settings";
import { space } from "@/theme/tokens";

const churchName = (key: Church): MessageKey => `church.${key}` as MessageKey;

/** Calendar: any day of the liturgical year, for the Church the reader chooses. */
export default function CalendarScreen() {
  const t = useT();
  const church = useSettings((s) => s.church);
  const setChurch = useSettings((s) => s.setChurch);
  const [date, setDate] = useState(() => civilDate(new Date()));
  const [picking, setPicking] = useState(false);
  const [choosingChurch, setChoosingChurch] = useState(false);
  const day = useApiResource<Today>("/today", { query: { date, tz: deviceTimeZone(), church } });
  const go = (next: string) => {
    if (!inRange(next)) return;
    setDate(next);
    announce(formatDate(next, t.locale));
  };
  return (
    <Screen title={t("tabs.calendar")} lede={t("tabs.calendar.lede")} testID="screen-calendar">
      <ListRow
        testID="church-row"
        title={t("calendar.church")}
        value={t(churchName(church))}
        role="button"
        hint={t("calendar.churchHint")}
        onPress={() => setChoosingChurch(true)}
      />
      {/* The day between its arrows, centred; then the two ways to jump, side by side. */}
      <View style={{ padding: space.gutter, gap: space.gutter }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.close }}>
          <IconButton
            icon="chevronLeft"
            label={t("calendar.previousDay")}
            testID="previous-day"
            onPress={() => go(addDays(date, -1))}
          />
          <Text
            variant="subsection"
            testID="calendar-date"
            style={{ flex: 1, textAlign: "center" }}
            textBreakStrategy="balanced"
            lineBreakStrategyIOS="push-out"
          >
            {formatDate(date, t.locale)}
          </Text>
          <IconButton
            icon="chevronRight"
            label={t("calendar.nextDay")}
            testID="next-day"
            onPress={() => go(addDays(date, 1))}
          />
        </View>
        <ButtonRow>
          <Button
            variant="secondary"
            label={t("calendar.chooseDate")}
            testID="choose-date"
            onPress={() => setPicking(true)}
          />
          {/* Always mounted, so pressing it never leaves the screen reader on nothing. */}
          <Button
            variant="secondary"
            label={t("calendar.goToToday")}
            testID="go-to-today"
            disabled={date === civilDate(new Date())}
            disabledHint={t("calendar.alreadyToday")}
            onPress={() => go(civilDate(new Date()))}
          />
        </ButtonRow>
      </View>
      <DayState day={day} date={date} church={church} what={t("tabs.calendar")} />
      <DatePicker
        key={date}
        visible={picking}
        value={date}
        onChange={go}
        onClose={() => setPicking(false)}
      />
      <Sheet
        visible={choosingChurch}
        title={t("calendar.church")}
        onClose={() => setChoosingChurch(false)}
        testID="church-sheet"
      >
        <View style={{ paddingHorizontal: space.gutter, paddingBottom: space.close }}>
          <Text variant="meta" tone="faint">
            {t("calendar.churchNote")}
          </Text>
        </View>
        <View accessibilityRole="radiogroup" accessibilityLabel={t("calendar.church")}>
          {CHURCHES.map((c) => (
            <ListRow
              key={c}
              testID={`church-${c}`}
              title={t(churchName(c))}
              role="radio"
              selected={church === c}
              onPress={() => {
                setChurch(c);
                setChoosingChurch(false);
              }}
            />
          ))}
        </View>
      </Sheet>
    </Screen>
  );
}
