import { isSupportedLocale, type Locale } from "@/lib/i18n/locales";

/**
 * The words around Support's emails, in each of the site's twelve languages, chosen by the
 * ticket's language. What an admin writes is in whatever language they write it; the frame is
 * always wholly in the reader's. The register follows the site's other emails: tú (es),
 * vous (fr), tu (it), du (de), você (pt), ty (pl), tu (la), ikaw (tl), bạn (vi), polite (ko),
 * 您 (zh).
 *
 * `{n}` is the request's number with its letter (V5), `{name}` the person's name, `{year}` the
 * year it is sent.
 */
export interface SupportStrings {
  /** After the VIA FIDEI wordmark. */
  brandNote: string;
  greetingNamed: string;
  greeting: string;
  /** The confirmation's subject, heading and body. */
  confirmSubject: string;
  confirmHeading: string;
  confirmBody: string;
  /** The line at the foot of every email on the ticket. */
  replyLine: string;
  /** A reply's subject when the ticket has none: "Re: Your message to Via Fidei [#42]". */
  subjectFallback: string;
  /** Under the confirmation: an address typed by somebody else. */
  notYou: string;
  /** Why the email came, at the foot. */
  footerNote: string;
  signoffBlessing: string;
  signoffTeam: string;
  copyright: string;
}

const STRINGS: Record<Locale, SupportStrings> = {
  en: {
    brandNote: "Support",
    greetingNamed: "Hello {name},",
    greeting: "Hello,",
    confirmSubject: "We received your request #{n}",
    confirmHeading: "We received your request",
    confirmBody:
      "Thank you for writing to Via Fidei. Your request number is #{n}. Our support team will read your message and answer you by email.",
    replyLine: "Reply to this email to continue the conversation. Request #{n}.",
    subjectFallback: "Your message to Via Fidei",
    notYou: "If you did not write to Via Fidei, you can ignore this email.",
    footerNote:
      "You received this email because a support request was sent to Via Fidei with this address.",
    signoffBlessing: "Blessings,",
    signoffTeam: "Via Fidei Support",
    copyright: "© {year} Via Fidei. All rights reserved.",
  },
  es: {
    brandNote: "Soporte",
    greetingNamed: "Hola, {name}:",
    greeting: "Hola:",
    confirmSubject: "Hemos recibido tu solicitud #{n}",
    confirmHeading: "Hemos recibido tu solicitud",
    confirmBody:
      "Gracias por escribir a Via Fidei. El número de tu solicitud es #{n}. Nuestro equipo de soporte leerá tu mensaje y te responderá por correo electrónico.",
    replyLine: "Responde a este correo para continuar la conversación. Solicitud #{n}.",
    subjectFallback: "Tu mensaje a Via Fidei",
    notYou: "Si no escribiste a Via Fidei, puedes ignorar este correo.",
    footerNote:
      "Recibiste este correo porque se envió una solicitud de soporte a Via Fidei con esta dirección.",
    signoffBlessing: "Bendiciones,",
    signoffTeam: "El equipo de soporte de Via Fidei",
    copyright: "© {year} Via Fidei. Todos los derechos reservados.",
  },
  fr: {
    brandNote: "Assistance",
    greetingNamed: "Bonjour {name},",
    greeting: "Bonjour,",
    confirmSubject: "Nous avons bien reçu votre demande #{n}",
    confirmHeading: "Nous avons bien reçu votre demande",
    confirmBody:
      "Merci d’avoir écrit à Via Fidei. Le numéro de votre demande est le #{n}. Notre équipe d’assistance lira votre message et vous répondra par e-mail.",
    replyLine: "Répondez à cet e-mail pour poursuivre la conversation. Demande #{n}.",
    subjectFallback: "Votre message à Via Fidei",
    notYou: "Si vous n’avez pas écrit à Via Fidei, vous pouvez ignorer cet e-mail.",
    footerNote:
      "Vous recevez cet e-mail parce qu’une demande d’assistance a été envoyée à Via Fidei avec cette adresse.",
    signoffBlessing: "Que Dieu vous bénisse,",
    signoffTeam: "L’équipe d’assistance de Via Fidei",
    copyright: "© {year} Via Fidei. Tous droits réservés.",
  },
  it: {
    brandNote: "Assistenza",
    greetingNamed: "Ciao {name},",
    greeting: "Ciao,",
    confirmSubject: "Abbiamo ricevuto la tua richiesta #{n}",
    confirmHeading: "Abbiamo ricevuto la tua richiesta",
    confirmBody:
      "Grazie per aver scritto a Via Fidei. Il numero della tua richiesta è #{n}. Il nostro team di assistenza leggerà il tuo messaggio e ti risponderà via email.",
    replyLine: "Rispondi a questa email per continuare la conversazione. Richiesta #{n}.",
    subjectFallback: "Il tuo messaggio a Via Fidei",
    notYou: "Se non hai scritto a Via Fidei, puoi ignorare questa email.",
    footerNote:
      "Hai ricevuto questa email perché è stata inviata una richiesta di assistenza a Via Fidei con questo indirizzo.",
    signoffBlessing: "Dio ti benedica,",
    signoffTeam: "Il team di assistenza di Via Fidei",
    copyright: "© {year} Via Fidei. Tutti i diritti riservati.",
  },
  de: {
    brandNote: "Support",
    greetingNamed: "Hallo {name},",
    greeting: "Hallo,",
    confirmSubject: "Wir haben deine Anfrage #{n} erhalten",
    confirmHeading: "Wir haben deine Anfrage erhalten",
    confirmBody:
      "Danke, dass du Via Fidei geschrieben hast. Deine Anfragenummer ist #{n}. Unser Support-Team liest deine Nachricht und antwortet dir per E-Mail.",
    replyLine: "Antworte auf diese E-Mail, um das Gespräch fortzusetzen. Anfrage #{n}.",
    subjectFallback: "Deine Nachricht an Via Fidei",
    notYou: "Wenn du Via Fidei nicht geschrieben hast, kannst du diese E-Mail ignorieren.",
    footerNote:
      "Du erhältst diese E-Mail, weil mit dieser Adresse eine Support-Anfrage an Via Fidei gesendet wurde.",
    signoffBlessing: "Gottes Segen",
    signoffTeam: "Das Support-Team von Via Fidei",
    copyright: "© {year} Via Fidei. Alle Rechte vorbehalten.",
  },
  pt: {
    brandNote: "Suporte",
    greetingNamed: "Olá, {name},",
    greeting: "Olá,",
    confirmSubject: "Recebemos sua solicitação #{n}",
    confirmHeading: "Recebemos sua solicitação",
    confirmBody:
      "Obrigado por escrever para a Via Fidei. O número da sua solicitação é #{n}. Nossa equipe de suporte vai ler sua mensagem e responder por e-mail.",
    replyLine: "Responda a este e-mail para continuar a conversa. Solicitação #{n}.",
    subjectFallback: "Sua mensagem para a Via Fidei",
    notYou: "Se você não escreveu para a Via Fidei, pode ignorar este e-mail.",
    footerNote:
      "Você recebeu este e-mail porque uma solicitação de suporte foi enviada à Via Fidei com este endereço.",
    signoffBlessing: "Deus abençoe,",
    signoffTeam: "Equipe de suporte Via Fidei",
    copyright: "© {year} Via Fidei. Todos os direitos reservados.",
  },
  pl: {
    brandNote: "Pomoc",
    greetingNamed: "Cześć {name},",
    greeting: "Dzień dobry,",
    confirmSubject: "Otrzymaliśmy Twoje zgłoszenie #{n}",
    confirmHeading: "Otrzymaliśmy Twoje zgłoszenie",
    confirmBody:
      "Dziękujemy za wiadomość do Via Fidei. Numer Twojego zgłoszenia to #{n}. Nasz zespół pomocy przeczyta Twoją wiadomość i odpowie Ci e-mailem.",
    replyLine: "Odpowiedz na tę wiadomość, aby kontynuować rozmowę. Zgłoszenie #{n}.",
    subjectFallback: "Twoja wiadomość do Via Fidei",
    notYou: "Jeśli ta wiadomość Ciebie nie dotyczy, możesz ją zignorować.",
    footerNote:
      "Otrzymujesz tę wiadomość, ponieważ z użyciem tego adresu wysłano zgłoszenie do zespołu pomocy Via Fidei.",
    signoffBlessing: "Szczęść Boże!",
    signoffTeam: "Zespół pomocy Via Fidei",
    copyright: "© {year} Via Fidei. Wszelkie prawa zastrzeżone.",
  },
  la: {
    brandNote: "Auxilium",
    greetingNamed: "Salve, {name},",
    greeting: "Salve,",
    confirmSubject: "Petitionem tuam #{n} accepimus",
    confirmHeading: "Petitionem tuam accepimus",
    confirmBody:
      "Gratias tibi agimus quod ad Via Fidei scripsisti. Numerus petitionis tuae est #{n}. Coetus noster auxilii nuntium tuum leget et tibi per epistulam electronicam respondebit.",
    replyLine: "Huic epistulae responde ut colloquium pergas. Petitio #{n}.",
    subjectFallback: "Nuntius tuus ad Via Fidei",
    notYou: "Si ad Via Fidei non scripsisti, hanc epistulam neglegere potes.",
    footerNote:
      "Hanc epistulam accepisti quia petitio auxilii ad Via Fidei hac inscriptione missa est.",
    signoffBlessing: "Benedicat te Deus,",
    signoffTeam: "Coetus auxilii Via Fidei",
    copyright: "© {year} Via Fidei. Omnia iura reservata.",
  },
  tl: {
    brandNote: "Suporta",
    greetingNamed: "Kumusta {name},",
    greeting: "Kumusta,",
    confirmSubject: "Natanggap namin ang iyong kahilingan #{n}",
    confirmHeading: "Natanggap namin ang iyong kahilingan",
    confirmBody:
      "Salamat sa pagsulat sa Via Fidei. Ang numero ng iyong kahilingan ay #{n}. Babasahin ng aming koponan ng suporta ang iyong mensahe at sasagutin ka namin sa pamamagitan ng email.",
    replyLine: "Sumagot sa email na ito upang ipagpatuloy ang usapan. Kahilingan #{n}.",
    subjectFallback: "Ang iyong mensahe sa Via Fidei",
    notYou: "Kung hindi ka sumulat sa Via Fidei, maaari mong balewalain ang email na ito.",
    footerNote:
      "Natanggap mo ang email na ito dahil may ipinadalang kahilingan sa suporta ng Via Fidei gamit ang address na ito.",
    signoffBlessing: "Pagpalain ka ng Diyos,",
    signoffTeam: "Ang Koponan ng Suporta ng Via Fidei",
    copyright: "© {year} Via Fidei. Nakalaan ang lahat ng karapatan.",
  },
  vi: {
    brandNote: "Hỗ trợ",
    greetingNamed: "Chào {name},",
    greeting: "Xin chào,",
    confirmSubject: "Chúng tôi đã nhận được yêu cầu #{n} của bạn",
    confirmHeading: "Chúng tôi đã nhận được yêu cầu của bạn",
    confirmBody:
      "Cảm ơn bạn đã viết thư cho Via Fidei. Số yêu cầu của bạn là #{n}. Đội ngũ hỗ trợ của chúng tôi sẽ đọc tin nhắn của bạn và trả lời bạn qua email.",
    replyLine: "Hãy trả lời email này để tiếp tục cuộc trao đổi. Yêu cầu #{n}.",
    subjectFallback: "Tin nhắn của bạn gửi Via Fidei",
    notYou: "Nếu bạn không viết thư cho Via Fidei, bạn có thể bỏ qua email này.",
    footerNote:
      "Bạn nhận được email này vì một yêu cầu hỗ trợ đã được gửi đến Via Fidei bằng địa chỉ này.",
    signoffBlessing: "Xin Chúa chúc lành cho bạn,",
    signoffTeam: "Đội ngũ hỗ trợ Via Fidei",
    copyright: "© {year} Via Fidei. Bảo lưu mọi quyền.",
  },
  ko: {
    brandNote: "고객 지원",
    greetingNamed: "{name}님, 안녕하세요.",
    greeting: "안녕하세요.",
    confirmSubject: "문의(#{n})가 접수되었습니다",
    confirmHeading: "문의가 접수되었습니다",
    confirmBody:
      "Via Fidei에 문의해 주셔서 감사합니다. 문의 번호는 #{n}입니다. 지원팀이 메시지를 읽고 이메일로 답변드리겠습니다.",
    replyLine: "대화를 이어가시려면 이 이메일에 회신해 주세요. 문의 #{n}.",
    subjectFallback: "Via Fidei에 보내신 메시지",
    notYou: "Via Fidei에 문의하신 적이 없다면 이 이메일은 무시하셔도 됩니다.",
    footerNote: "이 주소로 Via Fidei에 지원 요청이 접수되어 이 이메일을 받으셨습니다.",
    signoffBlessing: "주님의 축복을 빕니다.",
    signoffTeam: "Via Fidei 지원팀 드림",
    copyright: "© {year} Via Fidei. 모든 권리 보유.",
  },
  zh: {
    brandNote: "支持",
    greetingNamed: "{name}，您好：",
    greeting: "您好：",
    confirmSubject: "我们已收到您的请求 #{n}",
    confirmHeading: "我们已收到您的请求",
    confirmBody:
      "感谢您联系 Via Fidei。您的请求编号是 #{n}。我们的支持团队会阅读您的留言，并通过电子邮件回复您。",
    replyLine: "直接回复此邮件即可继续对话。请求编号 #{n}。",
    subjectFallback: "您发给 Via Fidei 的消息",
    notYou: "如果您没有联系过 Via Fidei，可以忽略此邮件。",
    footerNote: "您收到此邮件，是因为有人使用此地址向 Via Fidei 提交了支持请求。",
    signoffBlessing: "愿天主降福您，",
    signoffTeam: "Via Fidei 支持团队",
    copyright: "© {year} Via Fidei 版权所有。",
  },
};

/** The site language a stored one names; English for anything else. */
export function localeOf(value: string | null | undefined): Locale {
  return isSupportedLocale(value) ? value : "en";
}

/** The strings for a stored locale (unknown or none: English). */
export function supportStrings(locale: string | null | undefined): SupportStrings {
  return STRINGS[localeOf(locale)];
}

/** Every locale's strings, for the tests that check each one is whole. */
export const SUPPORT_STRINGS: Readonly<Record<Locale, SupportStrings>> = STRINGS;

/** A string with its `{key}` places filled. */
export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (whole, key: string) =>
    key in values ? String(values[key]) : whole,
  );
}
