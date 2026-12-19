import { useEffect, useRef, useState, type RefObject } from "react";
import { View } from "react-native";

import type { ViewRef } from "@/a11y";
import { useMember, useWhileSignedIn } from "@/account/useMember";
import { askFirst, Box, Button, ListRow, Sheet, Text } from "@/components";
import { useT } from "@/i18n";
import { refreshMilestones } from "@/milestones/actions";
import { useNav } from "@/routes/nav";
import type { SacramentKey } from "@/screens/sections";
import { milestonesHere, useMilestones } from "@/store/milestones";
import { space } from "@/theme/tokens";
import {
  boxWords,
  DEGREES,
  degreeSlug,
  isOrders,
  ITEM_SLUG,
  presetOf,
  receivedName,
  receivedOne,
  type OneOnly,
} from "./received";
import { useSacramentWrites } from "./useSacramentWrites";

/** After the sheet has closed, so the page it opens is not hidden behind it. */
const SHEET_GONE_MS = 250;

/**
 * The box that takes Favorite's place on each of the seven sacrament pages (1.5): a drawn plus and
 * the sacrament's name ("+ First Confession"); once added, a check mark, and the box is filled.
 * What it adds is the member's milestone of that sacrament, which Saved › Sacraments, Profile and
 * the Milestones page show. Holy Orders asks which order was received, then reads "Change
 * Ordination". The member's milestones are asked for as the page opens, so the box stands as the
 * account does.
 */
export function SacramentBox({ sacrament }: { sacrament: SacramentKey }) {
  useEffect(() => {
    void refreshMilestones();
  }, []);
  return sacrament === "HOLY_ORDERS" ? <HolyOrdersBox /> : <ReceivedBox sacrament={sacrament} />;
}

/**
 * One of the six: a toggle, named by the words it draws (Voice Control), what it does in its hint.
 * Taking it away asks first.
 */
function ReceivedBox({ sacrament }: { sacrament: OneOnly }) {
  const t = useT();
  const member = useMember();
  const box = useRef<ViewRef>(null);
  const received = receivedOne(useWhileSignedIn(useMilestones(milestonesHere)), sacrament);
  const { busy, add, remove } = useSacramentWrites(box);
  const [signIn, setSignIn] = useState(false);
  const preset = presetOf(sacrament);
  return (
    <>
      <Box
        ref={box}
        testID={`received-${ITEM_SLUG[sacrament]}`}
        icon={received ? "check" : "plus"}
        label={t(boxWords(sacrament))}
        pressed={received !== null}
        busy={busy}
        hint={t(received ? "sacraments.receivedHint" : "sacraments.addHint")}
        onPress={() => {
          if (!member) {
            setSignIn(true);
            return;
          }
          if (!received) {
            void add(preset);
            return;
          }
          const name = t(preset.name);
          askFirst(t, {
            title: t("sacraments.removeQuestion", { title: name }),
            yes: t("site:save.remove"),
            onYes: () => void remove([received.milestone], name),
          });
        }}
      />
      <SignInSheet visible={signIn} onClose={() => setSignIn(false)} opener={box} />
    </>
  );
}

/**
 * Holy Orders: a button that opens the three orders, Deacon, Priest and Bishop, as a choice of one
 * (the highest recorded is chosen). Once one is added it reads "Change Ordination", says the order
 * as its value, and the sheet ends with Remove Holy Orders, which asks first.
 */
function HolyOrdersBox() {
  const t = useT();
  const member = useMember();
  const box = useRef<ViewRef>(null);
  const here = useWhileSignedIn(useMilestones(milestonesHere));
  const received = receivedOne(here, "HOLY_ORDERS");
  const { busy, choose, remove } = useSacramentWrites(box);
  const [open, setOpen] = useState<"orders" | "signIn" | null>(null);
  const close = () => setOpen(null);
  const degree = received?.degree ?? null;
  return (
    <>
      <Box
        ref={box}
        testID="received-holy-orders"
        icon={received ? "check" : "plus"}
        label={t(received ? "sacraments.orders.change" : "sacrament.holyOrders")}
        value={
          received
            ? degree
              ? t(`site:label.role.${degree}`)
              : t("sacrament.holyOrders")
            : undefined
        }
        // Filled once added, as the six are.
        variant={received ? "primary" : "ghost"}
        busy={busy}
        hint={t(received ? "sacraments.orders.changeHint" : "sacraments.orders.addHint")}
        onPress={() => setOpen(member ? "orders" : "signIn")}
      />
      <Sheet
        visible={open === "orders"}
        title={t("sacrament.holyOrders")}
        onClose={close}
        opener={box}
        testID="orders-sheet"
      >
        <Text
          variant="note"
          tone="soft"
          style={{ paddingHorizontal: space.gutter, paddingBottom: space.tight }}
        >
          {t("sacraments.orders.lede")}
        </Text>
        <View accessibilityRole="radiogroup" accessibilityLabel={t("sacraments.orders.lede")}>
          {DEGREES.map((d) => (
            <ListRow
              key={d}
              testID={`orders-${d}`}
              title={t(`site:label.role.${d}`)}
              role="radio"
              selected={d === degree}
              divider={d !== "bishop" || received !== null}
              onPress={() => {
                close();
                // The same order again changes nothing, unless another still stands beside it
                // (one that could not be removed without the internet): that one goes now.
                const besides = here.some((m) => isOrders(m) && m.slug !== degreeSlug(d));
                if (d !== degree || besides) void choose(d, received !== null);
              }}
            />
          ))}
        </View>
        {received ? (
          <ListRow
            testID="orders-remove"
            title={t("sacraments.orders.remove")}
            role="button"
            divider={false}
            onPress={() => {
              const name = receivedName(received, t);
              // Asked over the sheet: Cancel leaves the reader where they were.
              askFirst(t, {
                title: t("sacraments.removeQuestion", { title: name }),
                yes: t("site:save.remove"),
                onYes: () => {
                  close();
                  void remove(here.filter(isOrders), name);
                },
              });
            }}
          />
        ) : null}
      </Sheet>
      <SignInSheet visible={open === "signIn"} onClose={close} opener={box} />
    </>
  );
}

/**
 * Nobody is logged in (the sign-in wall keeps the pages for members, so this is rare): the
 * sacraments are kept in the account, so the sheet offers Log in and Create account.
 */
export function SignInSheet({
  visible,
  onClose,
  opener,
}: {
  visible: boolean;
  onClose: () => void;
  opener: RefObject<ViewRef | null>;
}) {
  const t = useT();
  const nav = useNav();
  // Closed by Log in or Create account, the page that opens takes the screen reader: it is not
  // put back on the box behind it.
  const [leaving, setLeaving] = useState(false);
  if (visible && leaving) setLeaving(false);
  const go = (path: "/account/sign-in" | "/account/sign-up") => {
    setLeaving(true);
    onClose();
    setTimeout(() => nav.push(path), SHEET_GONE_MS);
  };
  return (
    <Sheet
      visible={visible}
      title={t("sacraments.signInTitle")}
      onClose={onClose}
      opener={leaving ? undefined : opener}
      testID="sacraments-sign-in"
    >
      <View
        style={{ paddingHorizontal: space.gutter, paddingBottom: space.gutter, gap: space.close }}
      >
        <Text variant="note">{t("sacraments.signIn")}</Text>
        <Button
          block
          label={t("site:auth.signIn")}
          onPress={() => go("/account/sign-in")}
          testID="sacraments-sign-in-login"
        />
        <Button
          variant="secondary"
          block
          label={t("site:auth.toRegister")}
          onPress={() => go("/account/sign-up")}
          testID="sacraments-sign-in-create"
        />
      </View>
    </Sheet>
  );
}
