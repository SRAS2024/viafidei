import { EMAIL_COLORS, renderEmail, type EmailBlock, type EmailDocument } from "@/lib/email/layout";
import { appConfig } from "@/lib/config";
import { fill, localeOf, supportStrings, type SupportStrings } from "./email-strings";
import { replySubject } from "./headers";
import { markupToText, parseMarkup, renderMarkupHtml } from "./markup";

/**
 * Support's emails, in the design every Via Fidei email has and the language of the person
 * they go to: an answer an admin wrote, and the confirmation that a request arrived. The
 * confirmation repeats nothing the person typed but, for a signed-in member, the name on
 * their account: the address may have been typed by somebody else.
 */

const SERIF = "'Cormorant Garamond', Georgia, 'Times New Roman', serif";
const WRAP = "word-break:break-word;overflow-wrap:anywhere;";
const BODY = `font-family:${SERIF};font-size:19px;line-height:30px;color:${EMAIL_COLORS.inkSoft};mso-line-height-rule:exactly;${WRAP}`;

const MARKUP_STYLE = {
  paragraph: `margin:0 0 18px 0;${BODY}`,
  list: `margin:0 0 18px 26px;padding:0;${BODY}`,
  listItem: "margin:0 0 10px 0;padding:0 0 0 6px;",
  link: `color:${EMAIL_COLORS.action};text-decoration:underline;`,
};

export type RenderedSupportEmail = { subject: string; htmlBody: string; textBody: string };

function footerFor(words: SupportStrings, code: string, now: Date): EmailDocument["footer"] {
  return {
    link: { url: appConfig.canonicalUrl, label: new URL(appConfig.canonicalUrl).host },
    lines: [fill(words.replyLine, { n: code }), words.footerNote],
    copyright: fill(words.copyright, { year: String(now.getUTCFullYear()) }),
  };
}

export function renderSupportReply(input: {
  code: string;
  subject: string;
  body: string;
  locale: string;
  now: Date;
  /** Whether the store badges close it (showAppBadges in src/lib/email/app-badges.ts). */
  appBadges?: boolean;
}): RenderedSupportEmail {
  const locale = localeOf(input.locale);
  const words = supportStrings(locale);
  const blocks = parseMarkup(input.body);
  const text = markupToText(blocks);
  const subject = replySubject(input.subject, input.code, words.subjectFallback);
  const body: EmailBlock[] = [
    { type: "rendered", html: renderMarkupHtml(blocks, MARKUP_STYLE), text },
  ];
  return {
    subject,
    ...renderEmail({
      locale,
      title: subject,
      preheader: text.replace(/\s+/g, " ").slice(0, 110),
      brandNote: words.brandNote,
      blocks: body,
      footer: footerFor(words, input.code, input.now),
      siteUrl: appConfig.canonicalUrl,
      appBadges: input.appBadges,
    }),
  };
}

export function renderSupportConfirmation(input: {
  code: string;
  locale: string;
  memberName: string | null;
  now: Date;
  /** Whether the store badges close it (showAppBadges in src/lib/email/app-badges.ts). */
  appBadges?: boolean;
}): RenderedSupportEmail {
  const locale = localeOf(input.locale);
  const words = supportStrings(locale);
  const name = (input.memberName ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
  const subject = fill(words.confirmSubject, { n: input.code });
  const body = fill(words.confirmBody, { n: input.code });
  return {
    subject,
    ...renderEmail({
      locale,
      title: subject,
      preheader: body.slice(0, 110),
      brandNote: words.brandNote,
      blocks: [
        { type: "heading", text: words.confirmHeading },
        {
          type: "paragraph",
          text: name === "" ? words.greeting : fill(words.greetingNamed, { name }),
        },
        { type: "paragraph", text: body },
        { type: "signature", lines: [words.signoffBlessing, words.signoffTeam] },
        { type: "fineprint", text: words.notYou },
      ],
      footer: footerFor(words, input.code, input.now),
      siteUrl: appConfig.canonicalUrl,
      appBadges: input.appBadges,
    }),
  };
}
