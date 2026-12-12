import { useLocalSearchParams } from "expo-router";
import { View } from "react-native";

import { useVoiceFor } from "@/a11y";
import { useApiResource } from "@/api/hooks";
import type { ItemSources } from "@/api/types";
import {
  Button,
  Focusable,
  LicenceLine,
  ListRow,
  Notice,
  Screen,
  Skeleton,
  Text,
  editionLine,
  shortUrl,
} from "@/components";
import { useLocale, useT } from "@/i18n";
import { openExternal, TITLE_MAX } from "@/routes/links";
import { useNav } from "@/routes/nav";
import { useTheme } from "@/theme";
import { space } from "@/theme/tokens";

const ID = /^[a-z0-9]{8,64}$/i;

/** A link that opens outside the app, drawn as the website's underlined link. */
function OutLink({
  label,
  text,
  url,
  lang,
  testID,
}: {
  label?: string;
  text: string;
  url: string;
  lang?: string;
  testID?: string;
}) {
  const t = useT();
  const { colors, minTarget } = useTheme();
  const voice = useVoiceFor();
  return (
    <Focusable
      testID={testID}
      accessibilityRole="link"
      accessibilityLabel={label ?? text}
      accessibilityHint={t("common.opensBrowser")}
      accessibilityLanguage={voice(lang)}
      onPress={() => openExternal(url)}
      style={{ minHeight: minTarget, justifyContent: "center", alignSelf: "flex-start" }}
    >
      <Text
        variant="meta"
        tone="link"
        lang={lang}
        style={{ textDecorationLine: "underline", color: colors.link }}
      >
        {text}
      </Text>
    </Focusable>
  );
}

/**
 * "Sources for <title>": what one page draws on (GET /api/v1/items/by-id/{id}/sources):
 * each source under its own heading (the rotor moves source by source), what it was used
 * for, a Wikipedia text's article and its history (CC BY-SA asks for both, one tap away),
 * the pages read, the licence and any credit. Ends with the link to every source.
 */
export default function ItemSourcesScreen() {
  const t = useT();
  const locale = useLocale();
  const router = useNav();
  const { colors } = useTheme();
  const english = locale === "en" ? undefined : "en";
  const { id, title: passed } = useLocalSearchParams<{ id: string; title?: string }>();
  const validId = typeof id === "string" && ID.test(id) ? id : null;
  const itemTitle = typeof passed === "string" ? passed.trim().slice(0, TITLE_MAX) : "";
  const res = useApiResource<ItemSources>(
    validId ? `/items/by-id/${encodeURIComponent(validId)}/sources` : null,
  );
  const uses = Array.isArray(res.data?.uses) ? res.data.uses : [];
  const title = itemTitle
    ? t("site:sources.for.title", { title: itemTitle })
    : t("site:sources.title");
  return (
    <Screen
      header="stack"
      align="start"
      title={title}
      lede={t("sources.forLede")}
      testID="screen-item-sources"
    >
      {!validId ? (
        <View style={{ padding: space.gutter }}>
          <Notice live tone="error" text={t("notFound.body")} />
        </View>
      ) : null}
      {validId && res.status === "loading" ? (
        <Skeleton what={title} layout="detail" rows={6} />
      ) : null}
      {res.status === "error" && res.error ? (
        <View style={{ padding: space.gutter }}>
          <Notice
            live
            tone={res.error.code === "offline" ? "offline" : "error"}
            text={
              res.error.code === "offline"
                ? t("offline.nothingSaved")
                : res.error.code === "not_found"
                  ? t("notFound.body")
                  : t("error.generic")
            }
            action={
              res.error.code === "not_found" ? undefined : (
                <Button variant="secondary" label={t("error.retry")} onPress={res.reload} />
              )
            }
          />
        </View>
      ) : null}
      {res.data ? (
        <View testID="item-sources">
          {res.offline ? (
            <View style={{ paddingHorizontal: space.gutter, paddingBottom: space.close }}>
              <Notice tone="offline" text={t("offline.showingSaved")} />
            </View>
          ) : null}
          {uses.length === 0 ? (
            <View style={{ paddingHorizontal: space.gutter }}>
              <Text variant="note">{t("sources.none")}</Text>
            </View>
          ) : null}
          {uses.map((use, i) => {
            const s = use.source;
            const edition = editionLine(s);
            const pages = use.pages.filter((p) => p !== use.article?.url);
            return (
              <View
                key={`${s.key}-${use.role}-${use.article?.url ?? i}`}
                testID={`use-${s.key}`}
                style={{
                  paddingHorizontal: space.gutter,
                  paddingVertical: space.close,
                  gap: space.hair,
                  borderBottomWidth: 1,
                  borderBottomColor: colors.rule,
                }}
              >
                <Text variant="cardTitle" accessibilityRole="header" lang={s.titleLang ?? english}>
                  {s.title}
                </Text>
                {use.roleLabel ? <Text variant="note">{use.roleLabel}</Text> : null}
                {edition ? (
                  <Text variant="meta" tone="faint" lang={english}>
                    {edition}
                  </Text>
                ) : null}
                {s.note ? (
                  <Text variant="meta" tone="soft" lang={english}>
                    {s.note}
                  </Text>
                ) : null}
                <OutLink text={shortUrl(s.url).replace(/\/$/, "")} url={s.url} />
                {use.article ? (
                  <View style={{ gap: space.hair }}>
                    <OutLink
                      text={t("site:sources.article", { title: use.article.title })}
                      url={use.article.url}
                    />
                    <OutLink text={t("site:sources.authors")} url={use.article.historyUrl} />
                  </View>
                ) : null}
                {pages.length ? (
                  <View style={{ gap: space.hair, paddingTop: space.hair }}>
                    <Text variant="meta" weight="strong" tone="faint">
                      {t("site:sources.pagesUsed")}
                    </Text>
                    {pages.map((p) => (
                      <OutLink key={p} text={shortUrl(p)} url={p} />
                    ))}
                  </View>
                ) : null}
                <LicenceLine source={s} />
                {s.credit ? (
                  <Text variant="meta" tone="soft" lang="en">
                    {s.credit}
                  </Text>
                ) : null}
              </View>
            );
          })}
          <View style={{ paddingTop: space.related }}>
            <ListRow
              testID="all-sources"
              title={t("site:sources.allSources")}
              onPress={() => router.push("/sources")}
            />
          </View>
        </View>
      ) : null}
    </Screen>
  );
}
