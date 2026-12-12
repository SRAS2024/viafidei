import { useEffect, useRef, useState } from "react";
import { Linking, Platform, View } from "react-native";

import { announce, announceAfterClosing, focusScreenReaderOn, type ViewRef } from "@/a11y";
import { locale as appLocale } from "@/account";
import { nameOf, useMember } from "@/account/useMember";
import { apiBase, getSession } from "@/api";
import {
  Button,
  Focusable,
  FormPanel,
  Notice,
  PrivacyNote,
  Screen,
  Text,
  TextField,
  useScreenHandle,
} from "@/components";
import { useT, type Translate } from "@/i18n";
import { usePageNow } from "@/routes/usePageNow";
import { useTheme } from "@/theme";
import { space } from "@/theme/tokens";

export const SUPPORT_ADDRESS = "support@averentium.com";
/** The support desk's own (src/lib/support/fields.ts). */
const LIMITS = { name: 120, email: 200, subject: 200, message: 5000 } as const;

type Outcome =
  | { kind: "filed"; number: number | string | null }
  | { kind: "queued" }
  | { kind: "error"; key: string; field?: string };

/**
 * Pure and tested: what an answer of POST /api/v1/support means (src/app/api/v1/support).
 * 201 filed (with its number, which servers from before 1.4 send as text), 202 queued, 400 a
 * field, 429 rate/busy, else try later.
 */
export function supportOutcome(status: number, body: Record<string, unknown> | null): Outcome {
  if (status === 201) {
    const number = body?.number;
    const told = typeof number === "number" || (typeof number === "string" && number !== "");
    return { kind: "filed", number: told ? number : null };
  }
  if (status === 202) return { kind: "queued" };
  if (status === 400) {
    const field = typeof body?.field === "string" ? body.field : undefined;
    return {
      kind: "error",
      key: field ? `site:support.error.${field}` : "site:support.error.server",
      field,
    };
  }
  if (status === 429)
    return {
      kind: "error",
      key: body?.outcome === "busy" ? "site:support.error.busy" : "site:support.error.rate",
    };
  return { kind: "error", key: "site:support.error.server" };
}

type Arrived = Exclude<Outcome, { kind: "error" }>;

/** "Your request has reached our support team. …" and its number, when the desk gave one. */
const arrivedWords = (t: Translate, done: Arrived): string[] =>
  done.kind === "queued"
    ? [t("site:support.queued.body")]
    : [
        t("site:support.sent.body"),
        ...(done.number === null ? [] : [t("site:support.sent.number", { number: done.number })]),
      ];

const thankYou = (t: Translate, done: Arrived): string =>
  [`${t("site:support.sent.title")}.`, ...arrivedWords(t, done)].join(" ");

/** Support: a request to Averentium's support desk, as a visitor or as the signed-in member. */
export default function SupportScreen() {
  const t = useT();
  const { minTarget } = useTheme();
  const page = useScreenHandle();
  const pageNow = usePageNow();
  const user = useMember();
  const [f, setF] = useState({ name: "", email: "", subject: "", message: "" });
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Arrived | null>(null);
  const doneRef = useRef<ViewRef>(null);
  const [error, setError] = useState<string | null>(null);
  // One request at a time: a second press before the page is drawn again sends nothing more.
  const sending = useRef(false);

  // The form goes, and the button that was pressed with it: the screen reader is put on what
  // stands in its place, and reads it.
  useEffect(() => (done ? focusScreenReaderOn(doneRef, 350) : undefined), [done]);

  const fail = (msg: string) => {
    setError(msg);
    announce(msg);
  };

  const send = async () => {
    if (sending.current) return;
    if (!user && !f.name.trim()) return fail(t("site:support.error.name"));
    if (!user && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim()))
      return fail(t("site:support.error.email"));
    if (!f.subject.trim()) return fail(t("site:support.error.subject"));
    if (f.message.trim().length < 2) return fail(t("site:support.error.message"));
    sending.current = true;
    setBusy(true);
    setError(null);
    announce(t("site:support.sending"));
    // A member writes as their account, by the login that goes with it. The name and the address
    // go too: should the server have ended that login meanwhile, the request still arrives and
    // the answer still finds them, instead of asking for a name that has no field here.
    const from = user ? { name: nameOf(user), email: user.email } : f;
    try {
      const token = user
        ? await getSession()
            .accessToken()
            .catch(() => null)
        : null;
      const res = await fetch(`${(await apiBase()).replace(/\/+$/, "")}/support`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          name: from.name.trim().slice(0, LIMITS.name),
          email: from.email.trim(),
          subject: f.subject.trim(),
          message: f.message.trim(),
          locale: appLocale(),
          channel: Platform.OS === "android" ? "android" : "ios",
        }),
      });
      let body: Record<string, unknown> | null = null;
      try {
        body = (await res.json()) as Record<string, unknown>;
      } catch {
        body = null;
      }
      const out = supportOutcome(res.status, body);
      if (out.kind === "error") fail(t(out.key as never));
      else {
        setDone(out);
        if (pageNow() !== "open") announceAfterClosing(thankYou(t, out));
      }
    } catch {
      fail(t("site:support.error.offline"));
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  return (
    <Screen
      header="stack"
      title={t("site:support.title")}
      lede={t("site:support.lede")}
      testID="screen-support"
      handle={page}
    >
      <View style={{ paddingHorizontal: space.gutter, gap: space.close }}>
        {done ? (
          <View style={{ gap: space.close }}>
            <View
              ref={doneRef}
              accessible
              accessibilityLabel={thankYou(t, done)}
              testID="support-done"
              style={{ gap: space.close }}
            >
              <Text variant="subsection">{t("site:support.sent.title")}</Text>
              {arrivedWords(t, done).map((text) => (
                <Text key={text} variant="body">
                  {text}
                </Text>
              ))}
            </View>
            <Button
              variant="secondary"
              label={t("site:support.another")}
              testID="support-another"
              onPress={() => {
                setDone(null);
                page.focusHeading(250);
                setF({ name: "", email: "", subject: "", message: "" });
              }}
            />
          </View>
        ) : (
          <FormPanel inset={false}>
            {error ? <Notice tone="error" text={error} testID="support-error" /> : null}
            {user ? (
              <Text variant="note" tone="soft">
                {t("site:support.fromAccount")}
              </Text>
            ) : (
              <>
                <TextField
                  testID="support-name"
                  label={t("site:support.name")}
                  value={f.name}
                  onChangeText={set("name")}
                  autoComplete="name"
                  maxLength={LIMITS.name}
                />
                <TextField
                  testID="support-email"
                  label={t("site:support.email")}
                  value={f.email}
                  onChangeText={set("email")}
                  autoCapitalize="none"
                  autoComplete="email"
                  keyboardType="email-address"
                  maxLength={LIMITS.email}
                />
              </>
            )}
            <TextField
              testID="support-subject"
              label={t("site:support.subject")}
              value={f.subject}
              onChangeText={set("subject")}
              maxLength={LIMITS.subject}
            />
            <TextField
              testID="support-message"
              label={t("site:support.message")}
              value={f.message}
              onChangeText={set("message")}
              multiline
              textAlignVertical="top"
              maxLength={LIMITS.message}
            />
            <PrivacyNote
              testID="support-privacy"
              before={t("site:support.privacy.before")}
              link={t("site:support.privacy.link")}
              after={t("site:support.privacy.after")}
            />
            <Button
              label={t("site:support.submit")}
              busy={busy}
              testID="support-submit"
              onPress={() => void send()}
            />
            <Focusable
              accessibilityRole="link"
              accessibilityLabel={`${t("site:support.emailInstead")} ${SUPPORT_ADDRESS}`}
              onPress={() =>
                void Linking.openURL(
                  `mailto:${SUPPORT_ADDRESS}?subject=${encodeURIComponent("Via Fidei: ")}`,
                ).catch(() => undefined)
              }
              style={{ minHeight: minTarget, justifyContent: "center" }}
            >
              <Text
                variant="meta"
                tone="link"
                style={{ textDecorationLine: "underline", textAlign: "center" }}
              >
                {`${t("site:support.emailInstead")} ${SUPPORT_ADDRESS}`}
              </Text>
            </Focusable>
          </FormPanel>
        )}
      </View>
    </Screen>
  );
}
