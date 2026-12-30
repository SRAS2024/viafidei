import type { Locale } from "../locales";
import type { Dict } from "./types";

/**
 * The words of the Support page, the download page and the footer's links, in all 12
 * languages. Kept in one file of their own, merged over each language's dictionary in
 * ./index, so the pages that use them can be read and checked together.
 *
 * English is the source. Each other language is a proper translation, never English
 * left in place (tests/i18n/support-dictionaries.test.ts holds every key to that).
 * "Via Fidei", "Averentium", "App Store", "Google Play", "iPhone", "iPad" and "Android"
 * are names and stay as they are.
 */

const en: Dict = {
  "support.title": "Support",
  "support.metaDescription": "Ask a question or tell us about a problem with Via Fidei.",
  "support.lede": "Ask a question or tell us about a problem. Our support team answers by email.",
  "support.name": "Your name",
  "support.email": "Your email address",
  "support.subject": "Subject",
  "support.message": "Message",
  "support.fromAccount": "Your name and email address come from your account.",
  "support.submit": "Send request",
  "support.sending": "Sending your request…",
  "support.sent.title": "Thank you",
  "support.sent.number": "Your request number is {number}.",
  "support.sent.body": "Your request has reached our support team. We will reply by email.",
  "support.queued.body":
    "Your request has been received and will reach our support team shortly. We will reply by email.",
  "support.another": "Send another request",
  "support.error.name": "Please type your name.",
  "support.error.email": "Please type a valid email address.",
  "support.error.subject": "Please type a subject.",
  "support.error.message": "Please type your message, at least two characters long.",
  "support.error.retry": "Your request was not sent. Please select “{button}” again.",
  "support.error.rate":
    "Several requests have been sent from here in the last hour. Please try again later, or write to us by email.",
  "support.error.busy":
    "No more requests can be sent through this page today. Please write to us by email, or try again tomorrow.",
  "support.error.server": "Your request could not be sent. Please try again in a few minutes.",
  "support.error.offline":
    "Your request could not be sent. Please check your internet connection and try again. Your message is still here.",
  "support.needsScript":
    "Sending this form needs JavaScript, which is turned off in this browser. You can write to us by email instead.",
  "support.emailInstead": "Prefer to write from your own email?",
  "support.privacy.before":
    "Requests are answered by Averentium's support desk, which keeps a conversation for three years after its last activity. Read our ",
  "support.privacy.link": "privacy policy",
  "support.privacy.after": ".",
  "footer.links": "Site information",
  "footer.link.support": "Support",
  "footer.link.privacy": "Privacy",
  "footer.link.give": "Give",
  "footer.link.sources": "Sources",
  "download.title": "Download Via Fidei",
  "download.description": "The Via Fidei app for iPhone, iPad and Android.",
  "download.comingSoon":
    "The Via Fidei apps for iPhone, iPad and Android are coming soon. Until then, all of Via Fidei is here on the website.",
  "download.googlePlayOnly":
    "Via Fidei is now on Google Play, for Android phones and tablets. The app for iPhone and iPad is coming soon. Until then, all of Via Fidei is here on the website.",
  "download.appStoreOnly":
    "Via Fidei is now on the App Store, for iPhone and iPad. The app for Android is coming soon. Until then, all of Via Fidei is here on the website.",
  "download.appStore": "Download Via Fidei on the App Store",
  "download.googlePlay": "Get Via Fidei on Google Play",
  "download.imageAlt": "A crucifix beside the words Via Fidei, The Way of Faith",
  "download.continue": "Go to Via Fidei",
  "appBadges.appStore": "Download on the App Store",
  "appBadges.appStoreLead": "Download on the",
  "appBadges.googlePlay": "Get it on Google Play",
  "appBadges.googlePlayLead": "Get it on",
};

const es: Dict = {
  "support.title": "Soporte",
  "support.metaDescription": "Haz una pregunta o cuéntanos un problema con Via Fidei.",
  "support.lede":
    "Haz una pregunta o cuéntanos un problema. Nuestro equipo de soporte responde por correo electrónico.",
  "support.name": "Tu nombre",
  "support.email": "Tu correo electrónico",
  "support.subject": "Asunto",
  "support.message": "Mensaje",
  "support.fromAccount": "Tu nombre y tu correo electrónico provienen de tu cuenta.",
  "support.submit": "Enviar solicitud",
  "support.sending": "Enviando tu solicitud…",
  "support.sent.title": "Gracias",
  "support.sent.number": "Tu número de solicitud es {number}.",
  "support.sent.body":
    "Tu solicitud ha llegado a nuestro equipo de soporte. Te responderemos por correo electrónico.",
  "support.queued.body":
    "Hemos recibido tu solicitud y llegará en breve a nuestro equipo de soporte. Te responderemos por correo electrónico.",
  "support.another": "Enviar otra solicitud",
  "support.error.name": "Escribe tu nombre.",
  "support.error.email": "Escribe una dirección de correo electrónico válida.",
  "support.error.subject": "Escribe un asunto.",
  "support.error.message": "Escribe tu mensaje, de al menos dos caracteres.",
  "support.error.retry": "Tu solicitud no se envió. Selecciona «{button}» de nuevo.",
  "support.error.rate":
    "Se han enviado varias solicitudes desde aquí en la última hora. Inténtalo más tarde o escríbenos por correo electrónico.",
  "support.error.busy":
    "Hoy ya no se pueden enviar más solicitudes desde esta página. Escríbenos por correo electrónico o inténtalo mañana.",
  "support.error.server":
    "No se pudo enviar tu solicitud. Inténtalo de nuevo dentro de unos minutos.",
  "support.error.offline":
    "No se pudo enviar tu solicitud. Comprueba tu conexión a internet e inténtalo de nuevo. Tu mensaje sigue aquí.",
  "support.needsScript":
    "Para enviar este formulario hace falta JavaScript, que está desactivado en este navegador. Puedes escribirnos por correo electrónico.",
  "support.emailInstead": "¿Prefieres escribir desde tu propio correo?",
  "support.privacy.before":
    "Las solicitudes las atiende el servicio de soporte de Averentium, que conserva cada conversación durante tres años después de su última actividad. Lee nuestra ",
  "support.privacy.link": "política de privacidad",
  "support.privacy.after": ".",
  "footer.links": "Información del sitio",
  "footer.link.support": "Soporte",
  "footer.link.privacy": "Privacidad",
  "footer.link.give": "Donar",
  "footer.link.sources": "Fuentes",
  "download.title": "Descargar Via Fidei",
  "download.description": "La aplicación Via Fidei para iPhone, iPad y Android.",
  "download.comingSoon":
    "Las aplicaciones de Via Fidei para iPhone, iPad y Android llegarán pronto. Mientras tanto, todo Via Fidei está aquí, en el sitio web.",
  "download.googlePlayOnly":
    "Via Fidei ya está en Google Play, para teléfonos y tabletas Android. La aplicación para iPhone y iPad llegará pronto. Mientras tanto, todo Via Fidei está aquí, en el sitio web.",
  "download.appStoreOnly":
    "Via Fidei ya está en el App Store, para iPhone y iPad. La aplicación para Android llegará pronto. Mientras tanto, todo Via Fidei está aquí, en el sitio web.",
  "download.appStore": "Descargar Via Fidei en el App Store",
  "download.googlePlay": "Obtener Via Fidei en Google Play",
  "download.imageAlt": "Un crucifijo junto a las palabras Via Fidei, El Camino de la Fe",
  "download.continue": "Ir a Via Fidei",
  "appBadges.appStore": "Descárgalo en el App Store",
  "appBadges.appStoreLead": "Descárgalo en el",
  "appBadges.googlePlay": "Disponible en Google Play",
  "appBadges.googlePlayLead": "Disponible en",
};

const fr: Dict = {
  "support.title": "Assistance",
  "support.metaDescription": "Posez une question ou signalez-nous un problème avec Via Fidei.",
  "support.lede":
    "Posez une question ou signalez-nous un problème. Notre équipe d’assistance répond par e-mail.",
  "support.name": "Votre nom",
  "support.email": "Votre adresse e-mail",
  "support.subject": "Objet",
  "support.message": "Message",
  "support.fromAccount": "Votre nom et votre adresse e-mail proviennent de votre compte.",
  "support.submit": "Envoyer la demande",
  "support.sending": "Envoi de votre demande…",
  "support.sent.title": "Merci",
  "support.sent.number": "Le numéro de votre demande est {number}.",
  "support.sent.body":
    "Votre demande est parvenue à notre équipe d’assistance. Nous vous répondrons par e-mail.",
  "support.queued.body":
    "Votre demande a bien été reçue et parviendra sous peu à notre équipe d’assistance. Nous vous répondrons par e-mail.",
  "support.another": "Envoyer une autre demande",
  "support.error.name": "Veuillez saisir votre nom.",
  "support.error.email": "Veuillez saisir une adresse e-mail valide.",
  "support.error.subject": "Veuillez saisir un objet.",
  "support.error.message": "Veuillez saisir votre message, d'au moins deux caractères.",
  "support.error.retry":
    "Votre demande n'a pas été envoyée. Veuillez sélectionner « {button} » de nouveau.",
  "support.error.rate":
    "Plusieurs demandes ont été envoyées d’ici au cours de la dernière heure. Veuillez réessayer plus tard ou nous écrire par e-mail.",
  "support.error.busy":
    "Aucune autre demande ne peut être envoyée par cette page aujourd’hui. Veuillez nous écrire par e-mail ou réessayer demain.",
  "support.error.server":
    "Votre demande n'a pas pu être envoyée. Veuillez réessayer dans quelques minutes.",
  "support.error.offline":
    "Votre demande n'a pas pu être envoyée. Vérifiez votre connexion internet, puis réessayez. Votre message est toujours là.",
  "support.needsScript":
    "L’envoi de ce formulaire nécessite JavaScript, qui est désactivé dans ce navigateur. Vous pouvez plutôt nous écrire par e-mail.",
  "support.emailInstead": "Vous préférez écrire depuis votre propre messagerie ?",
  "support.privacy.before":
    "Les demandes sont traitées par le service d’assistance d’Averentium, qui conserve chaque conversation pendant trois ans après sa dernière activité. Consultez notre ",
  "support.privacy.link": "politique de confidentialité",
  "support.privacy.after": ".",
  "footer.links": "Informations sur le site",
  "footer.link.support": "Assistance",
  "footer.link.privacy": "Confidentialité",
  "footer.link.give": "Faire un don",
  "footer.link.sources": "Sources",
  "download.title": "Télécharger Via Fidei",
  "download.description": "L'application Via Fidei pour iPhone, iPad et Android.",
  "download.comingSoon":
    "Les applications Via Fidei pour iPhone, iPad et Android arrivent bientôt. D'ici là, tout Via Fidei se trouve ici, sur le site web.",
  "download.googlePlayOnly":
    "Via Fidei est désormais sur Google Play, pour les téléphones et tablettes Android. L’application pour iPhone et iPad arrive bientôt. D’ici là, tout Via Fidei se trouve ici, sur le site web.",
  "download.appStoreOnly":
    "Via Fidei est désormais dans l’App Store, pour iPhone et iPad. L’application pour Android arrive bientôt. D’ici là, tout Via Fidei se trouve ici, sur le site web.",
  "download.appStore": "Télécharger Via Fidei dans l'App Store",
  "download.googlePlay": "Obtenir Via Fidei sur Google Play",
  "download.imageAlt": "Un crucifix à côté des mots Via Fidei, La Voie de la Foi",
  "download.continue": "Aller sur Via Fidei",
  "appBadges.appStore": "Télécharger dans l'App Store",
  "appBadges.appStoreLead": "Télécharger dans l'",
  "appBadges.googlePlay": "Disponible sur Google Play",
  "appBadges.googlePlayLead": "Disponible sur",
};

const it: Dict = {
  "support.title": "Assistenza",
  "support.metaDescription": "Fai una domanda o segnalaci un problema con Via Fidei.",
  "support.lede":
    "Fai una domanda o segnalaci un problema. Il nostro team di assistenza risponde via email.",
  "support.name": "Il tuo nome",
  "support.email": "Il tuo indirizzo email",
  "support.subject": "Oggetto",
  "support.message": "Messaggio",
  "support.fromAccount": "Il tuo nome e il tuo indirizzo email provengono dal tuo account.",
  "support.submit": "Invia richiesta",
  "support.sending": "Invio della richiesta in corso…",
  "support.sent.title": "Grazie",
  "support.sent.number": "Il numero della tua richiesta è {number}.",
  "support.sent.body":
    "La tua richiesta è arrivata al nostro team di assistenza. Ti risponderemo via email.",
  "support.queued.body":
    "Abbiamo ricevuto la tua richiesta, che arriverà a breve al nostro team di assistenza. Ti risponderemo via email.",
  "support.another": "Invia un'altra richiesta",
  "support.error.name": "Scrivi il tuo nome.",
  "support.error.email": "Scrivi un indirizzo email valido.",
  "support.error.subject": "Scrivi un oggetto.",
  "support.error.message": "Scrivi il tuo messaggio, di almeno due caratteri.",
  "support.error.retry": "La tua richiesta non è stata inviata. Seleziona di nuovo «{button}».",
  "support.error.rate":
    "Nell'ultima ora sono state inviate da qui diverse richieste. Riprova più tardi oppure scrivici via email.",
  "support.error.busy":
    "Oggi non è possibile inviare altre richieste da questa pagina. Scrivici via email oppure riprova domani.",
  "support.error.server":
    "Non è stato possibile inviare la tua richiesta. Riprova tra qualche minuto.",
  "support.error.offline":
    "Non è stato possibile inviare la tua richiesta. Controlla la connessione a internet e riprova. Il tuo messaggio è ancora qui.",
  "support.needsScript":
    "Per inviare questo modulo serve JavaScript, che in questo browser è disattivato. Puoi invece scriverci via email.",
  "support.emailInstead": "Preferisci scrivere dal tuo programma di posta?",
  "support.privacy.before":
    "Le richieste vengono gestite dal servizio di assistenza di Averentium, che conserva ogni conversazione per tre anni dalla sua ultima attività. Leggi la nostra ",
  "support.privacy.link": "informativa sulla privacy",
  "support.privacy.after": ".",
  "footer.links": "Informazioni sul sito",
  "footer.link.support": "Assistenza",
  "footer.link.privacy": "Privacy",
  "footer.link.give": "Fai una donazione",
  "footer.link.sources": "Fonti",
  "download.title": "Scarica Via Fidei",
  "download.description": "L'app Via Fidei per iPhone, iPad e Android.",
  "download.comingSoon":
    "Le app di Via Fidei per iPhone, iPad e Android arriveranno presto. Nel frattempo, tutto Via Fidei è qui, sul sito.",
  "download.googlePlayOnly":
    "Via Fidei è ora su Google Play, per telefoni e tablet Android. L’app per iPhone e iPad arriverà presto. Nel frattempo, tutto Via Fidei è qui, sul sito.",
  "download.appStoreOnly":
    "Via Fidei è ora sull’App Store, per iPhone e iPad. L’app per Android arriverà presto. Nel frattempo, tutto Via Fidei è qui, sul sito.",
  "download.appStore": "Scarica Via Fidei dall'App Store",
  "download.googlePlay": "Scarica Via Fidei da Google Play",
  "download.imageAlt": "Un crocifisso accanto alle parole Via Fidei, La Via della Fede",
  "download.continue": "Vai a Via Fidei",
  "appBadges.appStore": "Scarica su App Store",
  "appBadges.appStoreLead": "Scarica su",
  "appBadges.googlePlay": "Disponibile su Google Play",
  "appBadges.googlePlayLead": "Disponibile su",
};

const de: Dict = {
  "support.title": "Hilfe",
  "support.metaDescription":
    "Stellen Sie eine Frage oder melden Sie uns ein Problem mit Via Fidei.",
  "support.lede":
    "Stellen Sie eine Frage oder melden Sie uns ein Problem. Unser Support-Team antwortet per E-Mail.",
  "support.name": "Ihr Name",
  "support.email": "Ihre E-Mail-Adresse",
  "support.subject": "Betreff",
  "support.message": "Nachricht",
  "support.fromAccount": "Ihr Name und Ihre E-Mail-Adresse stammen aus Ihrem Konto.",
  "support.submit": "Anfrage senden",
  "support.sending": "Ihre Anfrage wird gesendet …",
  "support.sent.title": "Vielen Dank",
  "support.sent.number": "Ihre Anfragenummer lautet {number}.",
  "support.sent.body":
    "Ihre Anfrage ist bei unserem Support-Team angekommen. Wir antworten Ihnen per E-Mail.",
  "support.queued.body":
    "Ihre Anfrage ist eingegangen und erreicht unser Support-Team in Kürze. Wir antworten Ihnen per E-Mail.",
  "support.another": "Weitere Anfrage senden",
  "support.error.name": "Bitte geben Sie Ihren Namen ein.",
  "support.error.email": "Bitte geben Sie eine gültige E-Mail-Adresse ein.",
  "support.error.subject": "Bitte geben Sie einen Betreff ein.",
  "support.error.message": "Bitte geben Sie Ihre Nachricht ein, mindestens zwei Zeichen lang.",
  "support.error.retry":
    "Ihre Anfrage wurde nicht gesendet. Bitte wählen Sie noch einmal „{button}“.",
  "support.error.rate":
    "Von hier wurden in der letzten Stunde mehrere Anfragen gesendet. Bitte versuchen Sie es später noch einmal oder schreiben Sie uns eine E-Mail.",
  "support.error.busy":
    "Über diese Seite können heute keine weiteren Anfragen gesendet werden. Bitte schreiben Sie uns eine E-Mail oder versuchen Sie es morgen noch einmal.",
  "support.error.server":
    "Ihre Anfrage konnte nicht gesendet werden. Bitte versuchen Sie es in einigen Minuten noch einmal.",
  "support.error.offline":
    "Ihre Anfrage konnte nicht gesendet werden. Bitte prüfen Sie Ihre Internetverbindung und versuchen Sie es noch einmal. Ihre Nachricht ist noch da.",
  "support.needsScript":
    "Zum Senden dieses Formulars wird JavaScript benötigt, das in diesem Browser ausgeschaltet ist. Sie können uns stattdessen eine E-Mail schreiben.",
  "support.emailInstead": "Möchten Sie lieber aus Ihrem eigenen E-Mail-Programm schreiben?",
  "support.privacy.before":
    "Anfragen beantwortet der Support von Averentium, der jede Unterhaltung nach ihrer letzten Aktivität drei Jahre lang aufbewahrt. Lesen Sie unsere ",
  "support.privacy.link": "Datenschutzerklärung",
  "support.privacy.after": ".",
  "footer.links": "Informationen zur Website",
  "footer.link.support": "Hilfe",
  "footer.link.privacy": "Datenschutz",
  "footer.link.give": "Spenden",
  "footer.link.sources": "Quellen",
  "download.title": "Via Fidei herunterladen",
  "download.description": "Die Via-Fidei-App für iPhone, iPad und Android.",
  "download.comingSoon":
    "Die Via-Fidei-Apps für iPhone, iPad und Android erscheinen bald. Bis dahin finden Sie ganz Via Fidei hier auf der Website.",
  "download.googlePlayOnly":
    "Via Fidei gibt es jetzt bei Google Play, für Smartphones und Tablets mit Android. Die App für iPhone und iPad erscheint bald. Bis dahin finden Sie ganz Via Fidei hier auf der Website.",
  "download.appStoreOnly":
    "Via Fidei gibt es jetzt im App Store, für iPhone und iPad. Die App für Android erscheint bald. Bis dahin finden Sie ganz Via Fidei hier auf der Website.",
  "download.appStore": "Via Fidei im App Store laden",
  "download.googlePlay": "Via Fidei bei Google Play holen",
  "download.imageAlt": "Ein Kruzifix neben den Worten Via Fidei, Der Weg des Glaubens",
  "download.continue": "Zu Via Fidei",
  "appBadges.appStore": "Laden im App Store",
  "appBadges.appStoreLead": "Laden im",
  "appBadges.googlePlay": "Jetzt bei Google Play",
  "appBadges.googlePlayLead": "Jetzt bei",
};

const pt: Dict = {
  "support.title": "Suporte",
  "support.metaDescription": "Faça uma pergunta ou conte-nos um problema com o Via Fidei.",
  "support.lede":
    "Faça uma pergunta ou conte-nos um problema. Nossa equipe de suporte responde por e-mail.",
  "support.name": "Seu nome",
  "support.email": "Seu endereço de e-mail",
  "support.subject": "Assunto",
  "support.message": "Mensagem",
  "support.fromAccount": "Seu nome e seu endereço de e-mail vêm da sua conta.",
  "support.submit": "Enviar pedido",
  "support.sending": "Enviando seu pedido…",
  "support.sent.title": "Obrigado",
  "support.sent.number": "O número do seu pedido é {number}.",
  "support.sent.body": "Seu pedido chegou à nossa equipe de suporte. Responderemos por e-mail.",
  "support.queued.body":
    "Recebemos seu pedido, que chegará em breve à nossa equipe de suporte. Responderemos por e-mail.",
  "support.another": "Enviar outro pedido",
  "support.error.name": "Digite seu nome.",
  "support.error.email": "Digite um endereço de e-mail válido.",
  "support.error.subject": "Digite um assunto.",
  "support.error.message": "Digite sua mensagem, com pelo menos dois caracteres.",
  "support.error.retry": "Seu pedido não foi enviado. Selecione “{button}” novamente.",
  "support.error.rate":
    "Vários pedidos foram enviados daqui na última hora. Tente novamente mais tarde ou escreva-nos por e-mail.",
  "support.error.busy":
    "Não é possível enviar mais pedidos por esta página hoje. Escreva-nos por e-mail ou tente novamente amanhã.",
  "support.error.server":
    "Não foi possível enviar seu pedido. Tente novamente daqui a alguns minutos.",
  "support.error.offline":
    "Não foi possível enviar seu pedido. Verifique sua conexão com a internet e tente novamente. Sua mensagem continua aqui.",
  "support.needsScript":
    "Para enviar este formulário é preciso JavaScript, que está desativado neste navegador. Você pode nos escrever por e-mail.",
  "support.emailInstead": "Prefere escrever do seu próprio e-mail?",
  "support.privacy.before":
    "Os pedidos são atendidos pelo serviço de suporte da Averentium, que guarda cada conversa por três anos após a sua última atividade. Leia nossa ",
  "support.privacy.link": "política de privacidade",
  "support.privacy.after": ".",
  "footer.links": "Informações do site",
  "footer.link.support": "Suporte",
  "footer.link.privacy": "Privacidade",
  "footer.link.give": "Doar",
  "footer.link.sources": "Fontes",
  "download.title": "Baixar o Via Fidei",
  "download.description": "O aplicativo Via Fidei para iPhone, iPad e Android.",
  "download.comingSoon":
    "Os aplicativos do Via Fidei para iPhone, iPad e Android chegam em breve. Até lá, todo o Via Fidei está aqui, no site.",
  "download.googlePlayOnly":
    "O Via Fidei já está no Google Play, para celulares e tablets Android. O aplicativo para iPhone e iPad chega em breve. Até lá, todo o Via Fidei está aqui, no site.",
  "download.appStoreOnly":
    "O Via Fidei já está na App Store, para iPhone e iPad. O aplicativo para Android chega em breve. Até lá, todo o Via Fidei está aqui, no site.",
  "download.appStore": "Baixar o Via Fidei na App Store",
  "download.googlePlay": "Baixar o Via Fidei no Google Play",
  "download.imageAlt": "Um crucifixo ao lado das palavras Via Fidei, O Caminho da Fé",
  "download.continue": "Ir para o Via Fidei",
  "appBadges.appStore": "Baixar na App Store",
  "appBadges.appStoreLead": "Baixar na",
  "appBadges.googlePlay": "Disponível no Google Play",
  "appBadges.googlePlayLead": "Disponível no",
};

const pl: Dict = {
  "support.title": "Pomoc",
  "support.metaDescription": "Zadaj pytanie lub zgłoś nam problem z Via Fidei.",
  "support.lede": "Zadaj pytanie lub zgłoś nam problem. Nasz zespół pomocy odpowiada e-mailem.",
  "support.name": "Twoje imię i nazwisko",
  "support.email": "Twój adres e-mail",
  "support.subject": "Temat",
  "support.message": "Wiadomość",
  "support.fromAccount": "Twoje imię i nazwisko oraz adres e-mail pochodzą z Twojego konta.",
  "support.submit": "Wyślij zgłoszenie",
  "support.sending": "Wysyłanie zgłoszenia…",
  "support.sent.title": "Dziękujemy",
  "support.sent.number": "Numer Twojego zgłoszenia to {number}.",
  "support.sent.body": "Twoje zgłoszenie dotarło do naszego zespołu pomocy. Odpowiemy e-mailem.",
  "support.queued.body":
    "Otrzymaliśmy Twoje zgłoszenie; wkrótce dotrze ono do naszego zespołu pomocy. Odpowiemy e-mailem.",
  "support.another": "Wyślij kolejne zgłoszenie",
  "support.error.name": "Wpisz swoje imię i nazwisko.",
  "support.error.email": "Wpisz prawidłowy adres e-mail.",
  "support.error.subject": "Wpisz temat.",
  "support.error.message": "Wpisz wiadomość, co najmniej dwa znaki.",
  "support.error.retry": "Twoje zgłoszenie nie zostało wysłane. Wybierz ponownie „{button}”.",
  "support.error.rate":
    "W ciągu ostatniej godziny wysłano stąd kilka zgłoszeń. Spróbuj ponownie później lub napisz do nas e-mail.",
  "support.error.busy":
    "Dziś nie można już wysłać kolejnych zgłoszeń przez tę stronę. Napisz do nas e-mail lub spróbuj jutro.",
  "support.error.server": "Nie udało się wysłać zgłoszenia. Spróbuj ponownie za kilka minut.",
  "support.error.offline":
    "Nie udało się wysłać zgłoszenia. Sprawdź połączenie z internetem i spróbuj ponownie. Twoja wiadomość nadal tu jest.",
  "support.needsScript":
    "Do wysłania tego formularza potrzebny jest JavaScript, który jest wyłączony w tej przeglądarce. Zamiast tego możesz napisać do nas e-mail.",
  "support.emailInstead": "Wolisz napisać z własnej poczty?",
  "support.privacy.before":
    "Zgłoszenia obsługuje dział pomocy Averentium, który przechowuje każdą rozmowę przez trzy lata od ostatniej aktywności. Przeczytaj naszą ",
  "support.privacy.link": "politykę prywatności",
  "support.privacy.after": ".",
  "footer.links": "Informacje o witrynie",
  "footer.link.support": "Pomoc",
  "footer.link.privacy": "Prywatność",
  "footer.link.give": "Wesprzyj",
  "footer.link.sources": "Źródła",
  "download.title": "Pobierz Via Fidei",
  "download.description": "Aplikacja Via Fidei na iPhone'a, iPada i Androida.",
  "download.comingSoon":
    "Aplikacje Via Fidei na iPhone'a, iPada i Androida pojawią się wkrótce. Do tego czasu całe Via Fidei jest tutaj, na stronie internetowej.",
  "download.googlePlayOnly":
    "Via Fidei jest już w Google Play, na telefony i tablety z Androidem. Aplikacja na iPhone’a i iPada pojawi się wkrótce. Do tego czasu całe Via Fidei jest tutaj, na stronie internetowej.",
  "download.appStoreOnly":
    "Via Fidei jest już w App Store, na iPhone’a i iPada. Aplikacja na Androida pojawi się wkrótce. Do tego czasu całe Via Fidei jest tutaj, na stronie internetowej.",
  "download.appStore": "Pobierz Via Fidei z App Store",
  "download.googlePlay": "Pobierz Via Fidei z Google Play",
  "download.imageAlt": "Krucyfiks obok słów Via Fidei, Droga Wiary",
  "download.continue": "Przejdź do Via Fidei",
  "appBadges.appStore": "Pobierz z App Store",
  "appBadges.appStoreLead": "Pobierz z",
  "appBadges.googlePlay": "Pobierz z Google Play",
  "appBadges.googlePlayLead": "Pobierz z",
};

const la: Dict = {
  "support.title": "Auxilium",
  "support.metaDescription": "Interroga nos aut de difficultate in Via Fidei certiores fac.",
  "support.lede":
    "Interroga nos aut de difficultate certiores fac. Ministri nostri auxilii per epistulam electronicam respondent.",
  "support.name": "Nomen tuum",
  "support.email": "Inscriptio electronica tua",
  "support.subject": "Argumentum",
  "support.message": "Nuntius",
  "support.fromAccount": "Nomen et inscriptio electronica tua ex ratione tua sumuntur.",
  "support.submit": "Petitionem mitte",
  "support.sending": "Petitio tua mittitur…",
  "support.sent.title": "Gratias tibi agimus",
  "support.sent.number": "Numerus petitionis tuae est {number}.",
  "support.sent.body":
    "Petitio tua ad ministros nostros auxilii pervenit. Per epistulam electronicam respondebimus.",
  "support.queued.body":
    "Petitio tua accepta est et mox ad ministros nostros auxilii perveniet. Per epistulam electronicam respondebimus.",
  "support.another": "Aliam petitionem mitte",
  "support.error.name": "Nomen tuum scribe.",
  "support.error.email": "Inscriptionem electronicam validam scribe.",
  "support.error.subject": "Argumentum scribe.",
  "support.error.message": "Nuntium tuum scribe, saltem duarum litterarum.",
  "support.error.retry": "Petitio tua missa non est. Iterum elige «{button}».",
  "support.error.rate":
    "Hinc hac proxima hora plures petitiones missae sunt. Postea iterum tenta, aut nobis per epistulam electronicam scribe.",
  "support.error.busy":
    "Hodie per hanc paginam nullae aliae petitiones mitti possunt. Nobis per epistulam electronicam scribe, aut cras iterum tenta.",
  "support.error.server": "Petitio tua mitti non potuit. Paucis minutis post iterum tenta.",
  "support.error.offline":
    "Petitio tua mitti non potuit. Conexum tuum interretialem inspice et iterum conare. Nuntius tuus hic adhuc manet.",
  "support.needsScript":
    "Ad hanc formulam mittendam JavaScript necessarium est, quod in hoc navigatro exstinctum est. Nobis per epistulam electronicam scribere potes.",
  "support.emailInstead": "Mavisne ex tuo programmate epistularum scribere?",
  "support.privacy.before":
    "Petitionibus respondet officium auxilii Averentium, quod quodque colloquium per tres annos post postremam eius actionem servat. Lege nostram ",
  "support.privacy.link": "rationem secreti tuendi",
  "support.privacy.after": ".",
  "footer.links": "De hoc situ",
  "footer.link.support": "Auxilium",
  "footer.link.privacy": "Secretum",
  "footer.link.give": "Dona",
  "footer.link.sources": "Fontes",
  "download.title": "Deprome Via Fidei",
  "download.description": "Applicatio Via Fidei pro iPhone, iPad et Android.",
  "download.comingSoon":
    "Applicationes Via Fidei pro iPhone, iPad et Android mox aderunt. Interea tota Via Fidei hic in situ praesto est.",
  "download.googlePlayOnly":
    "Via Fidei iam in Google Play est, pro instrumentis Android. Applicatio pro iPhone et iPad mox aderit. Interea tota Via Fidei hic in situ praesto est.",
  "download.appStoreOnly":
    "Via Fidei iam in App Store est, pro iPhone et iPad. Applicatio pro Android mox aderit. Interea tota Via Fidei hic in situ praesto est.",
  "download.appStore": "Via Fidei ex App Store deprome",
  "download.googlePlay": "Via Fidei ex Google Play deprome",
  "download.imageAlt": "Crucifixus iuxta verba Via Fidei",
  "download.continue": "Ad Via Fidei perge",
  "appBadges.appStore": "Deprome ex App Store",
  "appBadges.appStoreLead": "Deprome ex",
  "appBadges.googlePlay": "Obtine ex Google Play",
  "appBadges.googlePlayLead": "Obtine ex",
};

const tl: Dict = {
  "support.title": "Suporta",
  "support.metaDescription": "Magtanong o ipaalam sa amin ang problema sa Via Fidei.",
  "support.lede":
    "Magtanong o ipaalam sa amin ang isang problema. Sumasagot sa email ang aming support team.",
  "support.name": "Ang iyong pangalan",
  "support.email": "Ang iyong email address",
  "support.subject": "Paksa",
  "support.message": "Mensahe",
  "support.fromAccount": "Ang iyong pangalan at email address ay mula sa iyong account.",
  "support.submit": "Ipadala ang kahilingan",
  "support.sending": "Ipinapadala ang iyong kahilingan…",
  "support.sent.title": "Salamat",
  "support.sent.number": "Ang numero ng iyong kahilingan ay {number}.",
  "support.sent.body":
    "Nakarating na sa aming support team ang iyong kahilingan. Sasagot kami sa pamamagitan ng email.",
  "support.queued.body":
    "Natanggap na ang iyong kahilingan at makakarating ito sa aming support team sa lalong madaling panahon. Sasagot kami sa pamamagitan ng email.",
  "support.another": "Magpadala ng isa pang kahilingan",
  "support.error.name": "Pakisulat ang iyong pangalan.",
  "support.error.email": "Pakisulat ang isang wastong email address.",
  "support.error.subject": "Pakisulat ang paksa.",
  "support.error.message": "Pakisulat ang iyong mensahe, na may hindi bababa sa dalawang titik.",
  "support.error.retry": "Hindi naipadala ang iyong kahilingan. Pakipili muli ang “{button}”.",
  "support.error.rate":
    "Ilang kahilingan na ang naipadala mula rito sa nakaraang oras. Pakisubukang muli mamaya, o sumulat sa amin sa email.",
  "support.error.busy":
    "Wala nang maipapadalang kahilingan sa pahinang ito ngayong araw. Pakisulat sa amin sa email, o subukang muli bukas.",
  "support.error.server":
    "Hindi maipadala ang iyong kahilingan. Pakisubukang muli pagkalipas ng ilang minuto.",
  "support.error.offline":
    "Hindi maipadala ang iyong kahilingan. Pakisuri ang iyong koneksyon sa internet at subukang muli. Narito pa rin ang iyong mensahe.",
  "support.needsScript":
    "Kailangan ang JavaScript para maipadala ang form na ito, at naka-off ito sa browser na ito. Maaari kang sumulat sa amin sa email sa halip.",
  "support.emailInstead": "Mas gusto mo bang sumulat mula sa sarili mong email?",
  "support.privacy.before":
    "Ang support desk ng Averentium ang sumasagot sa mga kahilingan at itinatago nito ang bawat usapan nang tatlong taon pagkatapos ng huling aktibidad nito. Basahin ang aming ",
  "support.privacy.link": "patakaran sa privacy",
  "support.privacy.after": ".",
  "footer.links": "Impormasyon tungkol sa site",
  "footer.link.support": "Suporta",
  "footer.link.privacy": "Privacy",
  "footer.link.give": "Magbigay",
  "footer.link.sources": "Mga Pinagkunan",
  "download.title": "I-download ang Via Fidei",
  "download.description": "Ang Via Fidei app para sa iPhone, iPad at Android.",
  "download.comingSoon":
    "Malapit nang dumating ang mga Via Fidei app para sa iPhone, iPad at Android. Habang hinihintay, narito sa website ang buong Via Fidei.",
  "download.googlePlayOnly":
    "Nasa Google Play na ang Via Fidei, para sa mga Android phone at tablet. Malapit nang dumating ang app para sa iPhone at iPad. Habang hinihintay, narito sa website ang buong Via Fidei.",
  "download.appStoreOnly":
    "Nasa App Store na ang Via Fidei, para sa iPhone at iPad. Malapit nang dumating ang app para sa Android. Habang hinihintay, narito sa website ang buong Via Fidei.",
  "download.appStore": "I-download ang Via Fidei sa App Store",
  "download.googlePlay": "Kunin ang Via Fidei sa Google Play",
  "download.imageAlt":
    "Isang krusipiho sa tabi ng mga salitang Via Fidei, Ang Landas ng Pananampalataya",
  "download.continue": "Pumunta sa Via Fidei",
  "appBadges.appStore": "I-download sa App Store",
  "appBadges.appStoreLead": "I-download sa",
  "appBadges.googlePlay": "Kunin sa Google Play",
  "appBadges.googlePlayLead": "Kunin sa",
};

const vi: Dict = {
  "support.title": "Hỗ trợ",
  "support.metaDescription": "Đặt câu hỏi hoặc báo cho chúng tôi một vấn đề với Via Fidei.",
  "support.lede":
    "Đặt câu hỏi hoặc báo cho chúng tôi một vấn đề. Nhóm hỗ trợ của chúng tôi trả lời qua email.",
  "support.name": "Tên của bạn",
  "support.email": "Địa chỉ email của bạn",
  "support.subject": "Chủ đề",
  "support.message": "Nội dung",
  "support.fromAccount": "Tên và địa chỉ email của bạn được lấy từ tài khoản của bạn.",
  "support.submit": "Gửi yêu cầu",
  "support.sending": "Đang gửi yêu cầu của bạn…",
  "support.sent.title": "Xin cảm ơn",
  "support.sent.number": "Số yêu cầu của bạn là {number}.",
  "support.sent.body":
    "Yêu cầu của bạn đã đến nhóm hỗ trợ của chúng tôi. Chúng tôi sẽ trả lời qua email.",
  "support.queued.body":
    "Chúng tôi đã nhận được yêu cầu của bạn và yêu cầu sẽ sớm đến nhóm hỗ trợ. Chúng tôi sẽ trả lời qua email.",
  "support.another": "Gửi yêu cầu khác",
  "support.error.name": "Vui lòng nhập tên của bạn.",
  "support.error.email": "Vui lòng nhập một địa chỉ email hợp lệ.",
  "support.error.subject": "Vui lòng nhập chủ đề.",
  "support.error.message": "Vui lòng nhập nội dung, ít nhất hai ký tự.",
  "support.error.retry": "Yêu cầu của bạn chưa được gửi. Vui lòng chọn “{button}” lần nữa.",
  "support.error.rate":
    "Trong một giờ qua đã có nhiều yêu cầu được gửi từ đây. Vui lòng thử lại sau, hoặc viết email cho chúng tôi.",
  "support.error.busy":
    "Hôm nay không thể gửi thêm yêu cầu qua trang này. Vui lòng viết email cho chúng tôi, hoặc thử lại vào ngày mai.",
  "support.error.server": "Không thể gửi yêu cầu của bạn. Vui lòng thử lại sau vài phút.",
  "support.error.offline":
    "Không thể gửi yêu cầu của bạn. Vui lòng kiểm tra kết nối internet rồi thử lại. Nội dung của bạn vẫn còn ở đây.",
  "support.needsScript":
    "Cần có JavaScript để gửi biểu mẫu này, nhưng JavaScript đang bị tắt trong trình duyệt này. Bạn có thể viết email cho chúng tôi.",
  "support.emailInstead": "Bạn muốn viết từ email của riêng mình?",
  "support.privacy.before":
    "Các yêu cầu do bộ phận hỗ trợ của Averentium trả lời; bộ phận này lưu giữ mỗi cuộc trao đổi trong ba năm sau hoạt động gần nhất. Hãy đọc ",
  "support.privacy.link": "chính sách quyền riêng tư",
  "support.privacy.after": " của chúng tôi.",
  "footer.links": "Thông tin về trang",
  "footer.link.support": "Hỗ trợ",
  "footer.link.privacy": "Quyền riêng tư",
  "footer.link.give": "Dâng cúng",
  "footer.link.sources": "Nguồn tài liệu",
  "download.title": "Tải Via Fidei",
  "download.description": "Ứng dụng Via Fidei cho iPhone, iPad và Android.",
  "download.comingSoon":
    "Các ứng dụng Via Fidei cho iPhone, iPad và Android sắp ra mắt. Trong lúc chờ đợi, toàn bộ Via Fidei có ở đây, trên trang web.",
  "download.googlePlayOnly":
    "Via Fidei đã có trên Google Play, dành cho điện thoại và máy tính bảng Android. Ứng dụng cho iPhone và iPad sắp ra mắt. Trong lúc chờ đợi, toàn bộ Via Fidei có ở đây, trên trang web.",
  "download.appStoreOnly":
    "Via Fidei đã có trên App Store, dành cho iPhone và iPad. Ứng dụng cho Android sắp ra mắt. Trong lúc chờ đợi, toàn bộ Via Fidei có ở đây, trên trang web.",
  "download.appStore": "Tải Via Fidei trên App Store",
  "download.googlePlay": "Tải Via Fidei trên Google Play",
  "download.imageAlt": "Một cây thánh giá bên cạnh dòng chữ Via Fidei, Đường Đức Tin",
  "download.continue": "Đến Via Fidei",
  "appBadges.appStore": "Tải về trên App Store",
  "appBadges.appStoreLead": "Tải về trên",
  "appBadges.googlePlay": "Tải về trên Google Play",
  "appBadges.googlePlayLead": "Tải về trên",
};

const ko: Dict = {
  "support.title": "고객 지원",
  "support.metaDescription": "Via Fidei에 대해 질문하거나 문제를 알려 주세요.",
  "support.lede": "질문하시거나 문제를 알려 주세요. 지원팀이 이메일로 답변해 드립니다.",
  "support.name": "이름",
  "support.email": "이메일 주소",
  "support.subject": "제목",
  "support.message": "내용",
  "support.fromAccount": "이름과 이메일 주소는 계정에서 가져옵니다.",
  "support.submit": "요청 보내기",
  "support.sending": "요청을 보내는 중…",
  "support.sent.title": "감사합니다",
  "support.sent.number": "요청 번호는 {number}입니다.",
  "support.sent.body": "요청이 지원팀에 전달되었습니다. 이메일로 답변해 드리겠습니다.",
  "support.queued.body": "요청을 받았으며 곧 지원팀에 전달됩니다. 이메일로 답변해 드리겠습니다.",
  "support.another": "다른 요청 보내기",
  "support.error.name": "이름을 입력하세요.",
  "support.error.email": "올바른 이메일 주소를 입력하세요.",
  "support.error.subject": "제목을 입력하세요.",
  "support.error.message": "내용을 두 글자 이상 입력하세요.",
  "support.error.retry": "요청이 전송되지 않았습니다. ‘{button}’을(를) 다시 선택하세요.",
  "support.error.rate":
    "지난 한 시간 동안 이곳에서 여러 요청이 전송되었습니다. 나중에 다시 시도하시거나 이메일로 문의하세요.",
  "support.error.busy":
    "오늘은 이 페이지에서 더 이상 요청을 보낼 수 없습니다. 이메일로 문의하시거나 내일 다시 시도하세요.",
  "support.error.server": "요청을 보낼 수 없습니다. 몇 분 후에 다시 시도하세요.",
  "support.error.offline":
    "요청을 보낼 수 없습니다. 인터넷 연결을 확인한 후 다시 시도하세요. 작성하신 내용은 그대로 남아 있습니다.",
  "support.needsScript":
    "이 양식을 보내려면 JavaScript가 필요하지만 이 브라우저에서 꺼져 있습니다. 대신 이메일로 문의하실 수 있습니다.",
  "support.emailInstead": "사용하시는 이메일로 직접 보내시겠어요?",
  "support.privacy.before":
    "요청에는 Averentium 지원 데스크가 답변하며, 대화는 마지막 활동 후 3년 동안 보관합니다. 자세한 내용은 ",
  "support.privacy.link": "개인정보 처리방침",
  "support.privacy.after": "을 참고하세요.",
  "footer.links": "사이트 정보",
  "footer.link.support": "고객 지원",
  "footer.link.privacy": "개인정보",
  "footer.link.give": "후원",
  "footer.link.sources": "출처",
  "download.title": "Via Fidei 다운로드",
  "download.description": "iPhone, iPad, Android용 Via Fidei 앱.",
  "download.comingSoon":
    "iPhone, iPad, Android용 Via Fidei 앱이 곧 출시됩니다. 그때까지는 이 웹사이트에서 Via Fidei의 모든 것을 이용하실 수 있습니다.",
  "download.googlePlayOnly":
    "이제 Google Play에서 Android 휴대폰과 태블릿용 Via Fidei를 받으실 수 있습니다. iPhone과 iPad용 앱도 곧 출시됩니다. 그때까지는 이 웹사이트에서 Via Fidei의 모든 것을 이용하실 수 있습니다.",
  "download.appStoreOnly":
    "이제 App Store에서 iPhone과 iPad용 Via Fidei를 받으실 수 있습니다. Android용 앱도 곧 출시됩니다. 그때까지는 이 웹사이트에서 Via Fidei의 모든 것을 이용하실 수 있습니다.",
  "download.appStore": "App Store에서 Via Fidei 다운로드",
  "download.googlePlay": "Google Play에서 Via Fidei 받기",
  "download.imageAlt": "십자고상과 그 옆의 글자 Via Fidei, 믿음의 길",
  "download.continue": "Via Fidei로 가기",
  "appBadges.appStore": "App Store에서 다운로드",
  "appBadges.appStoreLead": "다운로드",
  "appBadges.googlePlay": "Google Play에서 다운로드",
  "appBadges.googlePlayLead": "다운로드",
};

const zh: Dict = {
  "support.title": "支持",
  "support.metaDescription": "就 Via Fidei 提出问题或告诉我们遇到的问题。",
  "support.lede": "提出问题或告诉我们遇到的问题。我们的支持团队会通过电子邮件回复。",
  "support.name": "您的姓名",
  "support.email": "您的电子邮件地址",
  "support.subject": "主题",
  "support.message": "内容",
  "support.fromAccount": "您的姓名和电子邮件地址来自您的账户。",
  "support.submit": "发送请求",
  "support.sending": "正在发送您的请求…",
  "support.sent.title": "谢谢",
  "support.sent.number": "您的请求编号是 {number}。",
  "support.sent.body": "您的请求已送达我们的支持团队。我们会通过电子邮件回复。",
  "support.queued.body": "我们已收到您的请求，它很快会送达支持团队。我们会通过电子邮件回复。",
  "support.another": "发送另一个请求",
  "support.error.name": "请输入您的姓名。",
  "support.error.email": "请输入有效的电子邮件地址。",
  "support.error.subject": "请输入主题。",
  "support.error.message": "请输入内容，至少两个字符。",
  "support.error.retry": "您的请求未能发送。请再次选择“{button}”。",
  "support.error.rate": "过去一小时内已从这里发送了多个请求。请稍后再试，或通过电子邮件联系我们。",
  "support.error.busy": "今天无法再通过本页发送请求。请通过电子邮件联系我们，或明天再试。",
  "support.error.server": "您的请求未能发送。请几分钟后再试。",
  "support.error.offline": "您的请求未能发送。请检查网络连接后再试。您写的内容仍保留在这里。",
  "support.needsScript":
    "发送此表单需要 JavaScript，但此浏览器已将其关闭。您也可以通过电子邮件联系我们。",
  "support.emailInstead": "想用您自己的电子邮件发送吗？",
  "support.privacy.before":
    "请求由 Averentium 支持服务台答复，每次对话在最后一次活动后保存三年。请阅读我们的",
  "support.privacy.link": "隐私政策",
  "support.privacy.after": "。",
  "footer.links": "网站信息",
  "footer.link.support": "支持",
  "footer.link.privacy": "隐私",
  "footer.link.give": "奉献",
  "footer.link.sources": "资料来源",
  "download.title": "下载 Via Fidei",
  "download.description": "适用于 iPhone、iPad 和 Android 的 Via Fidei 应用。",
  "download.comingSoon":
    "适用于 iPhone、iPad 和 Android 的 Via Fidei 应用即将推出。在此之前，Via Fidei 的全部内容都在本网站上。",
  "download.googlePlayOnly":
    "Via Fidei 现已在 Google Play 上架，适用于 Android 手机和平板电脑。适用于 iPhone 和 iPad 的应用即将推出。在此之前，Via Fidei 的全部内容都在本网站上。",
  "download.appStoreOnly":
    "Via Fidei 现已在 App Store 上架，适用于 iPhone 和 iPad。适用于 Android 的应用即将推出。在此之前，Via Fidei 的全部内容都在本网站上。",
  "download.appStore": "在 App Store 下载 Via Fidei",
  "download.googlePlay": "在 Google Play 获取 Via Fidei",
  "download.imageAlt": "苦像十字架，旁边是文字 Via Fidei，信仰之路",
  "download.continue": "前往 Via Fidei",
  "appBadges.appStore": "在 App Store 下载",
  "appBadges.appStoreLead": "下载",
  "appBadges.googlePlay": "在 Google Play 获取",
  "appBadges.googlePlayLead": "获取",
};

export const SUPPORT_DICTIONARIES: Record<Locale, Dict> = {
  en,
  es,
  fr,
  it,
  de,
  pt,
  pl,
  la,
  tl,
  vi,
  ko,
  zh,
};
