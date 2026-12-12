import type { Locale } from "../locales";
import type { Dict } from "./types";

/**
 * Verifying the email address (owner, 2026-12-05): the /verify-email page after sign-up
 * ("We have sent a verification email to … Open it and select Verify email, or enter the
 * 6-digit code below."), its code form and Resend, the link page, and the notice on Profile
 * and Settings, in all twelve site languages. Kept in one file and merged over each locale in
 * ./index.ts, so other lanes' edits to the locale files never conflict with these. The apps
 * take the same words through their site-dictionary sync (`site:auth.verify.*`).
 *
 * English keeps its older auth.verify.* words in ./en.ts; the other languages had only those
 * English words until now, and have their own here. Each message that names a button names it
 * as the button reads: the email's (src/lib/email/translations.ts verify_cta) and Resend's
 * (auth.verify.resend). `{email}` is the member's address.
 */
export const VERIFY_EMAIL_STRINGS: Record<Locale, Dict> = {
  en: {
    "auth.verify.code.sent":
      "We have sent a verification email to {email}. Open it and select “Verify email”, or enter the 6-digit code below.",
    "auth.verify.code.notSent":
      "We could not send the verification email just now. Select “Resend verification email” to try again.",
    "auth.verify.code.label": "6-digit code",
    "auth.verify.code.submit": "Verify",
    "auth.verify.code.format": "Enter the 6 digits of the code in the email.",
    "auth.verify.code.wrong": "That code is not right. Check the email and try again.",
    "auth.verify.code.expired":
      "This code has expired. Select “Resend verification email” to get a new one.",
    "auth.verify.code.tooManyTries":
      "This code can no longer be used after too many tries. In the email, select “Verify email”, or select “Resend verification email” to get a new code.",
    "auth.verify.code.rateLimited": "Too many tries. Please wait a few minutes and try again.",
    "auth.verify.code.error": "Something went wrong. Please try again.",
    "auth.verify.code.resent": "We have sent a new verification email to {email}.",
    "auth.verify.code.later": "Not now",
    "auth.verify.code.continue": "Continue",
    "auth.verify.code.signIn": "Log in to enter the 6-digit code from your verification email.",
    "auth.verify.code.enterCode": "Enter the 6-digit code",
    "auth.verify.code.leadExpired":
      "Your verification email has expired or could not be sent. Select “Resend verification email” to get a new link and code.",
    "auth.verify.code.leadLinkOnly":
      "We have sent a verification email to {email}. Open it and select “Verify email”. To get a 6-digit code as well, select “Resend verification email”.",
    "auth.verify.code.wrongLeft.one": "That code is not right. You have {count} try left.",
    "auth.verify.code.wrongLeft.other": "That code is not right. You have {count} tries left.",
  },
  es: {
    "auth.verify.title": "Verificar correo",
    "auth.verify.checking": "Verificando tu correo…",
    "auth.verify.success": "Tu correo está verificado. ¡Gracias!",
    "auth.verify.invalidToken": "Este enlace de verificación no es válido.",
    "auth.verify.expiredToken":
      "Este enlace de verificación ha caducado. Solicita uno nuevo desde tu perfil.",
    "auth.verify.usedToken": "Este enlace de verificación ya se ha usado.",
    "auth.verify.unverifiedNotice":
      "Tu correo aún no está verificado. Busca el correo de verificación en tu bandeja de entrada. Si no lo encuentras, selecciona «Reenviar correo de verificación».",
    "auth.verify.resend": "Reenviar correo de verificación",
    "auth.verify.resendSent": "Correo de verificación enviado. Revisa tu bandeja de entrada.",
    "auth.verify.resendRateLimited": "Espera un poco antes de pedir otro correo de verificación.",
    "auth.verify.resendDeliveryFailed":
      "No se pudo enviar el correo de verificación. Inténtalo de nuevo más tarde o ponte en contacto con soporte.",
    "auth.verify.resendError":
      "No se pudo enviar el correo de verificación. Inténtalo de nuevo más tarde.",
    "auth.verify.alreadyVerified": "Tu correo ya está verificado.",
    "auth.verify.code.sent":
      "Te hemos enviado un correo de verificación a {email}. Ábrelo y selecciona «Verificar correo», o escribe abajo el código de 6 dígitos.",
    "auth.verify.code.notSent":
      "No pudimos enviar el correo de verificación en este momento. Selecciona «Reenviar correo de verificación» para intentarlo de nuevo.",
    "auth.verify.code.label": "Código de 6 dígitos",
    "auth.verify.code.submit": "Verificar",
    "auth.verify.code.format": "Escribe los 6 dígitos del código que aparece en el correo.",
    "auth.verify.code.wrong": "Ese código no es correcto. Revisa el correo e inténtalo de nuevo.",
    "auth.verify.code.expired":
      "Este código ha caducado. Selecciona «Reenviar correo de verificación» para recibir uno nuevo.",
    "auth.verify.code.tooManyTries":
      "Este código ya no se puede usar tras demasiados intentos. En el correo, selecciona «Verificar correo», o selecciona «Reenviar correo de verificación» para recibir un código nuevo.",
    "auth.verify.code.rateLimited":
      "Demasiados intentos. Espera unos minutos e inténtalo de nuevo.",
    "auth.verify.code.error": "Algo salió mal. Inténtalo de nuevo.",
    "auth.verify.code.resent": "Te hemos enviado un nuevo correo de verificación a {email}.",
    "auth.verify.code.later": "Ahora no",
    "auth.verify.code.continue": "Continuar",
    "auth.verify.code.signIn":
      "Inicia sesión para escribir el código de 6 dígitos de tu correo de verificación.",
    "auth.verify.code.enterCode": "Escribir el código de 6 dígitos",
    "auth.verify.code.leadExpired":
      "Tu correo de verificación ha caducado o no se pudo enviar. Selecciona «Reenviar correo de verificación» para recibir un enlace y un código nuevos.",
    "auth.verify.code.leadLinkOnly":
      "Te hemos enviado un correo de verificación a {email}. Ábrelo y selecciona «Verificar correo». Para recibir también un código de 6 dígitos, selecciona «Reenviar correo de verificación».",
    "auth.verify.code.wrongLeft.one": "Ese código no es correcto. Te queda {count} intento.",
    "auth.verify.code.wrongLeft.other": "Ese código no es correcto. Te quedan {count} intentos.",
  },
  fr: {
    "auth.verify.title": "Vérifier l’e-mail",
    "auth.verify.checking": "Vérification de votre e-mail…",
    "auth.verify.success": "Votre e-mail est vérifié. Merci !",
    "auth.verify.invalidToken": "Ce lien de vérification n’est pas valide.",
    "auth.verify.expiredToken":
      "Ce lien de vérification a expiré. Demandez-en un nouveau depuis votre profil.",
    "auth.verify.usedToken": "Ce lien de vérification a déjà été utilisé.",
    "auth.verify.unverifiedNotice":
      "Votre e-mail n’est pas encore vérifié. Cherchez l’e-mail de vérification dans votre boîte de réception. S’il n’y est pas, sélectionnez « Renvoyer l’e-mail de vérification ».",
    "auth.verify.resend": "Renvoyer l’e-mail de vérification",
    "auth.verify.resendSent": "E-mail de vérification envoyé. Consultez votre boîte de réception.",
    "auth.verify.resendRateLimited":
      "Veuillez patienter avant de demander un autre e-mail de vérification.",
    "auth.verify.resendDeliveryFailed":
      "L’e-mail de vérification n’a pas pu être envoyé. Réessayez plus tard ou contactez l’assistance.",
    "auth.verify.resendError":
      "Impossible d’envoyer l’e-mail de vérification. Veuillez réessayer plus tard.",
    "auth.verify.alreadyVerified": "Votre e-mail est déjà vérifié.",
    "auth.verify.code.sent":
      "Nous avons envoyé un e-mail de vérification à {email}. Ouvrez-le et sélectionnez « Vérifier l’e-mail », ou saisissez ci-dessous le code à 6 chiffres.",
    "auth.verify.code.notSent":
      "Nous n’avons pas pu envoyer l’e-mail de vérification pour le moment. Sélectionnez « Renvoyer l’e-mail de vérification » pour réessayer.",
    "auth.verify.code.label": "Code à 6 chiffres",
    "auth.verify.code.submit": "Vérifier",
    "auth.verify.code.format": "Saisissez les 6 chiffres du code indiqué dans l’e-mail.",
    "auth.verify.code.wrong": "Ce code n’est pas le bon. Vérifiez l’e-mail et réessayez.",
    "auth.verify.code.expired":
      "Ce code a expiré. Sélectionnez « Renvoyer l’e-mail de vérification » pour en recevoir un nouveau.",
    "auth.verify.code.tooManyTries":
      "Ce code ne peut plus être utilisé après trop d’essais. Dans l’e-mail, sélectionnez « Vérifier l’e-mail », ou sélectionnez « Renvoyer l’e-mail de vérification » pour recevoir un nouveau code.",
    "auth.verify.code.rateLimited":
      "Trop d’essais. Veuillez patienter quelques minutes, puis réessayer.",
    "auth.verify.code.error": "Un problème est survenu. Veuillez réessayer.",
    "auth.verify.code.resent": "Nous avons envoyé un nouvel e-mail de vérification à {email}.",
    "auth.verify.code.later": "Plus tard",
    "auth.verify.code.continue": "Continuer",
    "auth.verify.code.signIn":
      "Connectez-vous pour saisir le code à 6 chiffres de votre e-mail de vérification.",
    "auth.verify.code.enterCode": "Saisir le code à 6 chiffres",
    "auth.verify.code.leadExpired":
      "Votre e-mail de vérification a expiré ou n’a pas pu être envoyé. Sélectionnez « Renvoyer l’e-mail de vérification » pour recevoir un nouveau lien et un nouveau code.",
    "auth.verify.code.leadLinkOnly":
      "Nous avons envoyé un e-mail de vérification à {email}. Ouvrez-le et sélectionnez « Vérifier l’e-mail ». Pour recevoir aussi un code à 6 chiffres, sélectionnez « Renvoyer l’e-mail de vérification ».",
    "auth.verify.code.wrongLeft.one": "Ce code n’est pas le bon. Il vous reste {count} essai.",
    "auth.verify.code.wrongLeft.other": "Ce code n’est pas le bon. Il vous reste {count} essais.",
  },
  it: {
    "auth.verify.title": "Verifica email",
    "auth.verify.checking": "Verifica della tua email in corso…",
    "auth.verify.success": "La tua email è verificata. Grazie!",
    "auth.verify.invalidToken": "Questo link di verifica non è valido.",
    "auth.verify.expiredToken":
      "Questo link di verifica è scaduto. Richiedine uno nuovo dal tuo profilo.",
    "auth.verify.usedToken": "Questo link di verifica è già stato usato.",
    "auth.verify.unverifiedNotice":
      "La tua email non è ancora verificata. Cerca l’email di verifica nella tua casella di posta. Se non c’è, seleziona «Invia di nuovo l’email di verifica».",
    "auth.verify.resend": "Invia di nuovo l’email di verifica",
    "auth.verify.resendSent": "Email di verifica inviata. Controlla la tua casella di posta.",
    "auth.verify.resendRateLimited": "Attendi prima di richiedere un’altra email di verifica.",
    "auth.verify.resendDeliveryFailed":
      "Non è stato possibile inviare l’email di verifica. Riprova più tardi o contatta l’assistenza.",
    "auth.verify.resendError": "Impossibile inviare l’email di verifica. Riprova più tardi.",
    "auth.verify.alreadyVerified": "La tua email è già verificata.",
    "auth.verify.code.sent":
      "Abbiamo inviato un’email di verifica a {email}. Aprila e seleziona «Verifica email», oppure inserisci qui sotto il codice di 6 cifre.",
    "auth.verify.code.notSent":
      "Non siamo riusciti a inviare l’email di verifica in questo momento. Seleziona «Invia di nuovo l’email di verifica» per riprovare.",
    "auth.verify.code.label": "Codice di 6 cifre",
    "auth.verify.code.submit": "Verifica",
    "auth.verify.code.format": "Inserisci le 6 cifre del codice presente nell’email.",
    "auth.verify.code.wrong": "Il codice non è corretto. Controlla l’email e riprova.",
    "auth.verify.code.expired":
      "Questo codice è scaduto. Seleziona «Invia di nuovo l’email di verifica» per riceverne uno nuovo.",
    "auth.verify.code.tooManyTries":
      "Questo codice non si può più usare dopo troppi tentativi. Nell’email seleziona «Verifica email», oppure seleziona «Invia di nuovo l’email di verifica» per ricevere un nuovo codice.",
    "auth.verify.code.rateLimited": "Troppi tentativi. Attendi qualche minuto e riprova.",
    "auth.verify.code.error": "Si è verificato un problema. Riprova.",
    "auth.verify.code.resent": "Abbiamo inviato una nuova email di verifica a {email}.",
    "auth.verify.code.later": "Non ora",
    "auth.verify.code.continue": "Continua",
    "auth.verify.code.signIn":
      "Accedi per inserire il codice di 6 cifre della tua email di verifica.",
    "auth.verify.code.enterCode": "Inserisci il codice di 6 cifre",
    "auth.verify.code.leadExpired":
      "La tua email di verifica è scaduta o non è stato possibile inviarla. Seleziona «Invia di nuovo l’email di verifica» per ricevere un nuovo link e un nuovo codice.",
    "auth.verify.code.leadLinkOnly":
      "Abbiamo inviato un’email di verifica a {email}. Aprila e seleziona «Verifica email». Per ricevere anche un codice di 6 cifre, seleziona «Invia di nuovo l’email di verifica».",
    "auth.verify.code.wrongLeft.one": "Il codice non è corretto. Ti resta {count} tentativo.",
    "auth.verify.code.wrongLeft.other": "Il codice non è corretto. Ti restano {count} tentativi.",
  },
  de: {
    "auth.verify.title": "E-Mail bestätigen",
    "auth.verify.checking": "Ihre E-Mail-Adresse wird bestätigt …",
    "auth.verify.success": "Ihre E-Mail-Adresse ist bestätigt. Vielen Dank!",
    "auth.verify.invalidToken": "Dieser Bestätigungslink ist ungültig.",
    "auth.verify.expiredToken":
      "Dieser Bestätigungslink ist abgelaufen. Fordern Sie in Ihrem Profil einen neuen an.",
    "auth.verify.usedToken": "Dieser Bestätigungslink wurde bereits verwendet.",
    "auth.verify.unverifiedNotice":
      "Ihre E-Mail-Adresse ist noch nicht bestätigt. Suchen Sie in Ihrem Posteingang nach der Bestätigungs-E-Mail. Falls sie nicht dort ist, wählen Sie „Bestätigungs-E-Mail erneut senden“.",
    "auth.verify.resend": "Bestätigungs-E-Mail erneut senden",
    "auth.verify.resendSent": "Bestätigungs-E-Mail gesendet. Sehen Sie in Ihrem Posteingang nach.",
    "auth.verify.resendRateLimited":
      "Bitte warten Sie, bevor Sie eine weitere Bestätigungs-E-Mail anfordern.",
    "auth.verify.resendDeliveryFailed":
      "Die Bestätigungs-E-Mail konnte nicht gesendet werden. Bitte versuchen Sie es später erneut oder wenden Sie sich an den Support.",
    "auth.verify.resendError":
      "Die Bestätigungs-E-Mail konnte nicht gesendet werden. Bitte versuchen Sie es später erneut.",
    "auth.verify.alreadyVerified": "Ihre E-Mail-Adresse ist bereits bestätigt.",
    "auth.verify.code.sent":
      "Wir haben eine Bestätigungs-E-Mail an {email} gesendet. Öffnen Sie sie und wählen Sie „E-Mail bestätigen“, oder geben Sie unten den 6-stelligen Code ein.",
    "auth.verify.code.notSent":
      "Wir konnten die Bestätigungs-E-Mail gerade nicht senden. Wählen Sie „Bestätigungs-E-Mail erneut senden“, um es noch einmal zu versuchen.",
    "auth.verify.code.label": "6-stelliger Code",
    "auth.verify.code.submit": "Bestätigen",
    "auth.verify.code.format": "Geben Sie die 6 Ziffern des Codes aus der E-Mail ein.",
    "auth.verify.code.wrong":
      "Dieser Code ist nicht richtig. Prüfen Sie die E-Mail und versuchen Sie es erneut.",
    "auth.verify.code.expired":
      "Dieser Code ist abgelaufen. Wählen Sie „Bestätigungs-E-Mail erneut senden“, um einen neuen zu erhalten.",
    "auth.verify.code.tooManyTries":
      "Dieser Code kann nach zu vielen Versuchen nicht mehr verwendet werden. Wählen Sie in der E-Mail „E-Mail bestätigen“, oder wählen Sie „Bestätigungs-E-Mail erneut senden“, um einen neuen Code zu erhalten.",
    "auth.verify.code.rateLimited":
      "Zu viele Versuche. Bitte warten Sie einige Minuten und versuchen Sie es dann erneut.",
    "auth.verify.code.error": "Etwas ist schiefgelaufen. Bitte versuchen Sie es erneut.",
    "auth.verify.code.resent": "Wir haben eine neue Bestätigungs-E-Mail an {email} gesendet.",
    "auth.verify.code.later": "Später",
    "auth.verify.code.continue": "Weiter",
    "auth.verify.code.signIn":
      "Melden Sie sich an, um den 6-stelligen Code aus Ihrer Bestätigungs-E-Mail einzugeben.",
    "auth.verify.code.enterCode": "6-stelligen Code eingeben",
    "auth.verify.code.leadExpired":
      "Ihre Bestätigungs-E-Mail ist abgelaufen oder konnte nicht gesendet werden. Wählen Sie „Bestätigungs-E-Mail erneut senden“, um einen neuen Link und einen neuen Code zu erhalten.",
    "auth.verify.code.leadLinkOnly":
      "Wir haben eine Bestätigungs-E-Mail an {email} gesendet. Öffnen Sie sie und wählen Sie „E-Mail bestätigen“. Um auch einen 6-stelligen Code zu erhalten, wählen Sie „Bestätigungs-E-Mail erneut senden“.",
    "auth.verify.code.wrongLeft.one":
      "Dieser Code ist nicht richtig. Sie haben noch {count} Versuch.",
    "auth.verify.code.wrongLeft.other":
      "Dieser Code ist nicht richtig. Sie haben noch {count} Versuche.",
  },
  pt: {
    "auth.verify.title": "Verificar e-mail",
    "auth.verify.checking": "Verificando seu e-mail…",
    "auth.verify.success": "Seu e-mail está verificado. Obrigado!",
    "auth.verify.invalidToken": "Este link de verificação não é válido.",
    "auth.verify.expiredToken": "Este link de verificação expirou. Peça um novo no seu perfil.",
    "auth.verify.usedToken": "Este link de verificação já foi usado.",
    "auth.verify.unverifiedNotice":
      "Seu e-mail ainda não foi verificado. Procure o e-mail de verificação na sua caixa de entrada. Se não estiver lá, selecione “Reenviar e-mail de verificação”.",
    "auth.verify.resend": "Reenviar e-mail de verificação",
    "auth.verify.resendSent": "E-mail de verificação enviado. Confira sua caixa de entrada.",
    "auth.verify.resendRateLimited": "Aguarde um pouco antes de pedir outro e-mail de verificação.",
    "auth.verify.resendDeliveryFailed":
      "Não foi possível enviar o e-mail de verificação. Tente novamente mais tarde ou fale com o suporte.",
    "auth.verify.resendError":
      "Não foi possível enviar o e-mail de verificação. Tente novamente mais tarde.",
    "auth.verify.alreadyVerified": "Seu e-mail já está verificado.",
    "auth.verify.code.sent":
      "Enviamos um e-mail de verificação para {email}. Abra-o e selecione “Verificar e-mail”, ou digite abaixo o código de 6 dígitos.",
    "auth.verify.code.notSent":
      "Não conseguimos enviar o e-mail de verificação agora. Selecione “Reenviar e-mail de verificação” para tentar de novo.",
    "auth.verify.code.label": "Código de 6 dígitos",
    "auth.verify.code.submit": "Verificar",
    "auth.verify.code.format": "Digite os 6 dígitos do código que está no e-mail.",
    "auth.verify.code.wrong": "Esse código não está correto. Confira o e-mail e tente de novo.",
    "auth.verify.code.expired":
      "Este código expirou. Selecione “Reenviar e-mail de verificação” para receber um novo.",
    "auth.verify.code.tooManyTries":
      "Este código não pode mais ser usado depois de muitas tentativas. No e-mail, selecione “Verificar e-mail”, ou selecione “Reenviar e-mail de verificação” para receber um novo código.",
    "auth.verify.code.rateLimited": "Muitas tentativas. Aguarde alguns minutos e tente de novo.",
    "auth.verify.code.error": "Algo deu errado. Tente de novo.",
    "auth.verify.code.resent": "Enviamos um novo e-mail de verificação para {email}.",
    "auth.verify.code.later": "Agora não",
    "auth.verify.code.continue": "Continuar",
    "auth.verify.code.signIn":
      "Entre para digitar o código de 6 dígitos do seu e-mail de verificação.",
    "auth.verify.code.enterCode": "Digitar o código de 6 dígitos",
    "auth.verify.code.leadExpired":
      "Seu e-mail de verificação expirou ou não pôde ser enviado. Selecione “Reenviar e-mail de verificação” para receber um novo link e um novo código.",
    "auth.verify.code.leadLinkOnly":
      "Enviamos um e-mail de verificação para {email}. Abra-o e selecione “Verificar e-mail”. Para receber também um código de 6 dígitos, selecione “Reenviar e-mail de verificação”.",
    "auth.verify.code.wrongLeft.one": "Esse código não está correto. Resta {count} tentativa.",
    "auth.verify.code.wrongLeft.other": "Esse código não está correto. Restam {count} tentativas.",
  },
  pl: {
    "auth.verify.title": "Zweryfikuj e-mail",
    "auth.verify.checking": "Trwa weryfikacja adresu e-mail…",
    "auth.verify.success": "Twój adres e-mail jest zweryfikowany. Dziękujemy!",
    "auth.verify.invalidToken": "Ten link weryfikacyjny jest nieprawidłowy.",
    "auth.verify.expiredToken": "Ten link weryfikacyjny wygasł. Poproś o nowy w swoim profilu.",
    "auth.verify.usedToken": "Ten link weryfikacyjny został już użyty.",
    "auth.verify.unverifiedNotice":
      "Twój adres e-mail nie jest jeszcze zweryfikowany. Poszukaj e-maila weryfikacyjnego w skrzynce odbiorczej. Jeśli go tam nie ma, wybierz „Wyślij ponownie e-mail weryfikacyjny”.",
    "auth.verify.resend": "Wyślij ponownie e-mail weryfikacyjny",
    "auth.verify.resendSent": "Wysłaliśmy e-mail weryfikacyjny. Sprawdź skrzynkę odbiorczą.",
    "auth.verify.resendRateLimited":
      "Zaczekaj chwilę, zanim poprosisz o kolejny e-mail weryfikacyjny.",
    "auth.verify.resendDeliveryFailed":
      "Nie udało się wysłać e-maila weryfikacyjnego. Spróbuj ponownie później lub skontaktuj się z pomocą techniczną.",
    "auth.verify.resendError":
      "Nie udało się wysłać e-maila weryfikacyjnego. Spróbuj ponownie później.",
    "auth.verify.alreadyVerified": "Twój adres e-mail jest już zweryfikowany.",
    "auth.verify.code.sent":
      "Wysłaliśmy e-mail weryfikacyjny na adres {email}. Otwórz go i wybierz „Zweryfikuj e-mail” albo wpisz poniżej 6-cyfrowy kod.",
    "auth.verify.code.notSent":
      "Nie udało się teraz wysłać e-maila weryfikacyjnego. Wybierz „Wyślij ponownie e-mail weryfikacyjny”, aby spróbować jeszcze raz.",
    "auth.verify.code.label": "6-cyfrowy kod",
    "auth.verify.code.submit": "Zweryfikuj",
    "auth.verify.code.format": "Wpisz 6 cyfr kodu z e-maila.",
    "auth.verify.code.wrong": "Ten kod jest nieprawidłowy. Sprawdź e-mail i spróbuj ponownie.",
    "auth.verify.code.expired":
      "Ten kod wygasł. Wybierz „Wyślij ponownie e-mail weryfikacyjny”, aby otrzymać nowy.",
    "auth.verify.code.tooManyTries":
      "Po zbyt wielu próbach tego kodu nie można już użyć. W e-mailu wybierz „Zweryfikuj e-mail” albo wybierz „Wyślij ponownie e-mail weryfikacyjny”, aby otrzymać nowy kod.",
    "auth.verify.code.rateLimited": "Zbyt wiele prób. Zaczekaj kilka minut i spróbuj ponownie.",
    "auth.verify.code.error": "Coś poszło nie tak. Spróbuj ponownie.",
    "auth.verify.code.resent": "Wysłaliśmy nowy e-mail weryfikacyjny na adres {email}.",
    "auth.verify.code.later": "Nie teraz",
    "auth.verify.code.continue": "Dalej",
    "auth.verify.code.signIn": "Zaloguj się, aby wpisać 6-cyfrowy kod z e-maila weryfikacyjnego.",
    "auth.verify.code.enterCode": "Wpisz 6-cyfrowy kod",
    "auth.verify.code.leadExpired":
      "Twój e-mail weryfikacyjny wygasł albo nie udało się go wysłać. Wybierz „Wyślij ponownie e-mail weryfikacyjny”, aby otrzymać nowy link i nowy kod.",
    "auth.verify.code.leadLinkOnly":
      "Wysłaliśmy e-mail weryfikacyjny na adres {email}. Otwórz go i wybierz „Zweryfikuj e-mail”. Aby otrzymać także 6-cyfrowy kod, wybierz „Wyślij ponownie e-mail weryfikacyjny”.",
    "auth.verify.code.wrongLeft.one": "Ten kod jest nieprawidłowy. Masz jeszcze {count} próbę.",
    "auth.verify.code.wrongLeft.few": "Ten kod jest nieprawidłowy. Masz jeszcze {count} próby.",
    "auth.verify.code.wrongLeft.many": "Ten kod jest nieprawidłowy. Masz jeszcze {count} prób.",
    "auth.verify.code.wrongLeft.other": "Ten kod jest nieprawidłowy. Masz jeszcze {count} próby.",
  },
  la: {
    "auth.verify.title": "Inscriptionem confirma",
    "auth.verify.checking": "Inscriptio tua confirmatur…",
    "auth.verify.success": "Inscriptio tua confirmata est. Gratias tibi!",
    "auth.verify.invalidToken": "Hic nexus confirmationis non valet.",
    "auth.verify.expiredToken": "Hic nexus confirmationis exspiravit. Novum ex pagina tua pete.",
    "auth.verify.usedToken": "Hic nexus confirmationis iam adhibitus est.",
    "auth.verify.unverifiedNotice":
      "Inscriptio tua nondum confirmata est. Epistulam confirmationis in capsa tua quaere. Si ibi non est, elige «Epistulam confirmationis iterum mitte».",
    "auth.verify.resend": "Epistulam confirmationis iterum mitte",
    "auth.verify.resendSent": "Epistula confirmationis missa est. Capsam tuam inspice.",
    "auth.verify.resendRateLimited":
      "Paulisper exspecta antequam aliam epistulam confirmationis petas.",
    "auth.verify.resendDeliveryFailed":
      "Epistula confirmationis mitti non potuit. Postea iterum conare vel auxilium roga.",
    "auth.verify.resendError": "Epistula confirmationis mitti non potuit. Postea iterum conare.",
    "auth.verify.alreadyVerified": "Inscriptio tua iam confirmata est.",
    "auth.verify.code.sent":
      "Epistulam confirmationis ad {email} misimus. Aperi eam et elige «Inscriptionem confirma», aut infra codicem sex numerorum inscribe.",
    "auth.verify.code.notSent":
      "Epistulam confirmationis nunc mittere non potuimus. Elige «Epistulam confirmationis iterum mitte» ut iterum conemur.",
    "auth.verify.code.label": "Codex sex numerorum",
    "auth.verify.code.submit": "Confirma",
    "auth.verify.code.format": "Sex numeros codicis ex epistula inscribe.",
    "auth.verify.code.wrong": "Hic codex rectus non est. Epistulam inspice et iterum conare.",
    "auth.verify.code.expired":
      "Hic codex exspiravit. Elige «Epistulam confirmationis iterum mitte» ut novum accipias.",
    "auth.verify.code.tooManyTries":
      "Post nimis multos conatus hic codex adhiberi non iam potest. In epistula elige «Inscriptionem confirma», aut elige «Epistulam confirmationis iterum mitte» ut novum codicem accipias.",
    "auth.verify.code.rateLimited":
      "Nimis multi conatus. Paucis minutis exspecta et iterum conare.",
    "auth.verify.code.error": "Aliquid erravit. Iterum conare.",
    "auth.verify.code.resent": "Novam epistulam confirmationis ad {email} misimus.",
    "auth.verify.code.later": "Non nunc",
    "auth.verify.code.continue": "Perge",
    "auth.verify.code.signIn":
      "Ingredere ut codicem sex numerorum ex epistula confirmationis inscribas.",
    "auth.verify.code.enterCode": "Codicem sex numerorum inscribe",
    "auth.verify.code.leadExpired":
      "Epistula confirmationis tua exspiravit aut mitti non potuit. Elige «Epistulam confirmationis iterum mitte» ut novum nexum et novum codicem accipias.",
    "auth.verify.code.leadLinkOnly":
      "Epistulam confirmationis ad {email} misimus. Aperi eam et elige «Inscriptionem confirma». Ut etiam codicem sex numerorum accipias, elige «Epistulam confirmationis iterum mitte».",
    "auth.verify.code.wrongLeft.one": "Hic codex rectus non est. Restat tibi {count} conatus.",
    "auth.verify.code.wrongLeft.other": "Hic codex rectus non est. Restant tibi {count} conatus.",
  },
  tl: {
    "auth.verify.title": "I-verify ang email",
    "auth.verify.checking": "Vine-verify ang iyong email…",
    "auth.verify.success": "Na-verify na ang iyong email. Salamat!",
    "auth.verify.invalidToken": "Hindi wasto ang link na ito para sa pag-verify.",
    "auth.verify.expiredToken":
      "Nag-expire na ang link na ito para sa pag-verify. Humingi ng bago mula sa iyong profile.",
    "auth.verify.usedToken": "Nagamit na ang link na ito para sa pag-verify.",
    "auth.verify.unverifiedNotice":
      "Hindi pa na-verify ang iyong email. Hanapin sa iyong inbox ang email para sa pag-verify. Kung wala ito roon, piliin ang “Ipadala muli ang email para sa pag-verify”.",
    "auth.verify.resend": "Ipadala muli ang email para sa pag-verify",
    "auth.verify.resendSent": "Naipadala ang email para sa pag-verify. Tingnan ang iyong inbox.",
    "auth.verify.resendRateLimited":
      "Maghintay muna bago humingi ng isa pang email para sa pag-verify.",
    "auth.verify.resendDeliveryFailed":
      "Hindi naipadala ang email para sa pag-verify. Subukang muli mamaya, o makipag-ugnayan sa Suporta.",
    "auth.verify.resendError":
      "Hindi maipadala ang email para sa pag-verify. Subukang muli mamaya.",
    "auth.verify.alreadyVerified": "Na-verify na dati ang iyong email.",
    "auth.verify.code.sent":
      "Nagpadala kami ng email para sa pag-verify sa {email}. Buksan ito at piliin ang “I-verify ang email”, o ilagay sa ibaba ang 6-digit na code.",
    "auth.verify.code.notSent":
      "Hindi namin maipadala ngayon ang email para sa pag-verify. Piliin ang “Ipadala muli ang email para sa pag-verify” para subukang muli.",
    "auth.verify.code.label": "6-digit na code",
    "auth.verify.code.submit": "I-verify",
    "auth.verify.code.format": "Ilagay ang 6 na digit ng code na nasa email.",
    "auth.verify.code.wrong": "Hindi tama ang code na iyan. Tingnan ang email at subukang muli.",
    "auth.verify.code.expired":
      "Nag-expire na ang code na ito. Piliin ang “Ipadala muli ang email para sa pag-verify” para makakuha ng bago.",
    "auth.verify.code.tooManyTries":
      "Hindi na magagamit ang code na ito dahil sa sobrang daming subok. Sa email, piliin ang “I-verify ang email”, o piliin ang “Ipadala muli ang email para sa pag-verify” para makakuha ng bagong code.",
    "auth.verify.code.rateLimited":
      "Sobrang daming subok. Maghintay ng ilang minuto at subukang muli.",
    "auth.verify.code.error": "May nangyaring mali. Subukang muli.",
    "auth.verify.code.resent": "Nagpadala kami ng bagong email para sa pag-verify sa {email}.",
    "auth.verify.code.later": "Hindi muna ngayon",
    "auth.verify.code.continue": "Magpatuloy",
    "auth.verify.code.signIn":
      "Mag-log in para mailagay ang 6-digit na code mula sa iyong email para sa pag-verify.",
    "auth.verify.code.enterCode": "Ilagay ang 6-digit na code",
    "auth.verify.code.leadExpired":
      "Nag-expire na ang iyong email para sa pag-verify o hindi ito naipadala. Piliin ang “Ipadala muli ang email para sa pag-verify” para makakuha ng bagong link at code.",
    "auth.verify.code.leadLinkOnly":
      "Nagpadala kami ng email para sa pag-verify sa {email}. Buksan ito at piliin ang “I-verify ang email”. Para makakuha rin ng 6-digit na code, piliin ang “Ipadala muli ang email para sa pag-verify”.",
    "auth.verify.code.wrongLeft.one": "Hindi tama ang code na iyan. May {count} subok ka pa.",
    "auth.verify.code.wrongLeft.other": "Hindi tama ang code na iyan. May {count} subok ka pa.",
  },
  vi: {
    "auth.verify.title": "Xác minh email",
    "auth.verify.checking": "Đang xác minh email của bạn…",
    "auth.verify.success": "Email của bạn đã được xác minh. Xin cảm ơn!",
    "auth.verify.invalidToken": "Liên kết xác minh này không hợp lệ.",
    "auth.verify.expiredToken":
      "Liên kết xác minh này đã hết hạn. Hãy yêu cầu liên kết mới từ hồ sơ của bạn.",
    "auth.verify.usedToken": "Liên kết xác minh này đã được sử dụng.",
    "auth.verify.unverifiedNotice":
      "Email của bạn chưa được xác minh. Hãy tìm email xác minh trong hộp thư đến. Nếu không thấy, hãy chọn “Gửi lại email xác minh”.",
    "auth.verify.resend": "Gửi lại email xác minh",
    "auth.verify.resendSent": "Đã gửi email xác minh. Hãy kiểm tra hộp thư đến.",
    "auth.verify.resendRateLimited": "Vui lòng chờ một lát trước khi yêu cầu email xác minh khác.",
    "auth.verify.resendDeliveryFailed":
      "Không gửi được email xác minh. Vui lòng thử lại sau hoặc liên hệ bộ phận hỗ trợ.",
    "auth.verify.resendError": "Không thể gửi email xác minh. Vui lòng thử lại sau.",
    "auth.verify.alreadyVerified": "Email của bạn đã được xác minh trước đó.",
    "auth.verify.code.sent":
      "Chúng tôi đã gửi email xác minh đến {email}. Hãy mở email đó và chọn “Xác minh email”, hoặc nhập mã gồm 6 chữ số bên dưới.",
    "auth.verify.code.notSent":
      "Hiện chúng tôi không gửi được email xác minh. Hãy chọn “Gửi lại email xác minh” để thử lại.",
    "auth.verify.code.label": "Mã gồm 6 chữ số",
    "auth.verify.code.submit": "Xác minh",
    "auth.verify.code.format": "Hãy nhập 6 chữ số của mã trong email.",
    "auth.verify.code.wrong": "Mã đó không đúng. Hãy kiểm tra email và thử lại.",
    "auth.verify.code.expired":
      "Mã này đã hết hạn. Hãy chọn “Gửi lại email xác minh” để nhận mã mới.",
    "auth.verify.code.tooManyTries":
      "Không thể dùng mã này nữa vì đã thử quá nhiều lần. Trong email, hãy chọn “Xác minh email”, hoặc chọn “Gửi lại email xác minh” để nhận mã mới.",
    "auth.verify.code.rateLimited": "Bạn đã thử quá nhiều lần. Vui lòng chờ vài phút rồi thử lại.",
    "auth.verify.code.error": "Đã xảy ra lỗi. Vui lòng thử lại.",
    "auth.verify.code.resent": "Chúng tôi đã gửi một email xác minh mới đến {email}.",
    "auth.verify.code.later": "Để sau",
    "auth.verify.code.continue": "Tiếp tục",
    "auth.verify.code.signIn": "Hãy đăng nhập để nhập mã gồm 6 chữ số trong email xác minh.",
    "auth.verify.code.enterCode": "Nhập mã gồm 6 chữ số",
    "auth.verify.code.leadExpired":
      "Email xác minh của bạn đã hết hạn hoặc không gửi được. Hãy chọn “Gửi lại email xác minh” để nhận liên kết và mã mới.",
    "auth.verify.code.leadLinkOnly":
      "Chúng tôi đã gửi email xác minh đến {email}. Hãy mở email đó và chọn “Xác minh email”. Để nhận thêm mã gồm 6 chữ số, hãy chọn “Gửi lại email xác minh”.",
    "auth.verify.code.wrongLeft.other": "Mã đó không đúng. Bạn còn {count} lần thử.",
  },
  ko: {
    "auth.verify.title": "이메일 인증",
    "auth.verify.checking": "이메일을 인증하는 중…",
    "auth.verify.success": "이메일이 인증되었습니다. 감사합니다!",
    "auth.verify.invalidToken": "유효하지 않은 인증 링크입니다.",
    "auth.verify.expiredToken": "인증 링크가 만료되었습니다. 프로필에서 새 링크를 요청하세요.",
    "auth.verify.usedToken": "이미 사용된 인증 링크입니다.",
    "auth.verify.unverifiedNotice":
      "이메일이 아직 인증되지 않았습니다. 받은편지함에서 인증 이메일을 확인하세요. 이메일이 없으면 ‘인증 이메일 다시 보내기’를 선택하세요.",
    "auth.verify.resend": "인증 이메일 다시 보내기",
    "auth.verify.resendSent": "인증 이메일을 보냈습니다. 받은편지함을 확인하세요.",
    "auth.verify.resendRateLimited": "다른 인증 이메일을 요청하기 전에 잠시 기다려 주세요.",
    "auth.verify.resendDeliveryFailed":
      "인증 이메일을 보내지 못했습니다. 나중에 다시 시도하거나 고객 지원에 문의하세요.",
    "auth.verify.resendError": "인증 이메일을 보낼 수 없습니다. 나중에 다시 시도하세요.",
    "auth.verify.alreadyVerified": "이메일이 이미 인증되었습니다.",
    "auth.verify.code.sent":
      "{email}(으)로 인증 이메일을 보냈습니다. 이메일을 열고 ‘이메일 인증’을 선택하거나, 아래에 6자리 코드를 입력하세요.",
    "auth.verify.code.notSent":
      "지금은 인증 이메일을 보낼 수 없습니다. 다시 시도하려면 ‘인증 이메일 다시 보내기’를 선택하세요.",
    "auth.verify.code.label": "6자리 코드",
    "auth.verify.code.submit": "인증",
    "auth.verify.code.format": "이메일에 있는 코드 6자리를 입력하세요.",
    "auth.verify.code.wrong": "코드가 올바르지 않습니다. 이메일을 확인하고 다시 시도하세요.",
    "auth.verify.code.expired":
      "이 코드는 만료되었습니다. 새 코드를 받으려면 ‘인증 이메일 다시 보내기’를 선택하세요.",
    "auth.verify.code.tooManyTries":
      "시도 횟수가 너무 많아 이 코드는 더 이상 사용할 수 없습니다. 이메일에서 ‘이메일 인증’을 선택하거나, 새 코드를 받으려면 ‘인증 이메일 다시 보내기’를 선택하세요.",
    "auth.verify.code.rateLimited": "시도 횟수가 너무 많습니다. 몇 분 후에 다시 시도하세요.",
    "auth.verify.code.error": "문제가 발생했습니다. 다시 시도하세요.",
    "auth.verify.code.resent": "{email}(으)로 새 인증 이메일을 보냈습니다.",
    "auth.verify.code.later": "나중에",
    "auth.verify.code.continue": "계속",
    "auth.verify.code.signIn": "인증 이메일의 6자리 코드를 입력하려면 로그인하세요.",
    "auth.verify.code.enterCode": "6자리 코드 입력",
    "auth.verify.code.leadExpired":
      "인증 이메일이 만료되었거나 전송되지 않았습니다. 새 링크와 코드를 받으려면 ‘인증 이메일 다시 보내기’를 선택하세요.",
    "auth.verify.code.leadLinkOnly":
      "{email}(으)로 인증 이메일을 보냈습니다. 이메일을 열고 ‘이메일 인증’을 선택하세요. 6자리 코드도 받으려면 ‘인증 이메일 다시 보내기’를 선택하세요.",
    "auth.verify.code.wrongLeft.other":
      "코드가 올바르지 않습니다. {count}번 더 시도할 수 있습니다.",
  },
  zh: {
    "auth.verify.title": "验证邮箱",
    "auth.verify.checking": "正在验证您的邮箱…",
    "auth.verify.success": "您的邮箱已验证。谢谢！",
    "auth.verify.invalidToken": "此验证链接无效。",
    "auth.verify.expiredToken": "此验证链接已过期。请在个人资料中申请新的链接。",
    "auth.verify.usedToken": "此验证链接已被使用。",
    "auth.verify.unverifiedNotice":
      "您的邮箱尚未验证。请在收件箱中查找验证邮件。如果没有找到，请选择“重新发送验证邮件”。",
    "auth.verify.resend": "重新发送验证邮件",
    "auth.verify.resendSent": "验证邮件已发送。请查看收件箱。",
    "auth.verify.resendRateLimited": "请稍候再申请新的验证邮件。",
    "auth.verify.resendDeliveryFailed": "验证邮件发送失败。请稍后再试，或联系支持人员。",
    "auth.verify.resendError": "无法发送验证邮件。请稍后重试。",
    "auth.verify.alreadyVerified": "您的邮箱已经验证过了。",
    "auth.verify.code.sent":
      "我们已向 {email} 发送了一封验证邮件。请打开邮件并选择“验证邮箱”，或在下方输入 6 位数验证码。",
    "auth.verify.code.notSent": "我们暂时无法发送验证邮件。请选择“重新发送验证邮件”再试一次。",
    "auth.verify.code.label": "6 位数验证码",
    "auth.verify.code.submit": "验证",
    "auth.verify.code.format": "请输入邮件中验证码的 6 位数字。",
    "auth.verify.code.wrong": "验证码不正确。请查看邮件后重试。",
    "auth.verify.code.expired": "此验证码已过期。请选择“重新发送验证邮件”获取新的验证码。",
    "auth.verify.code.tooManyTries":
      "尝试次数过多，此验证码已无法使用。请在邮件中选择“验证邮箱”，或选择“重新发送验证邮件”获取新的验证码。",
    "auth.verify.code.rateLimited": "尝试次数过多。请等待几分钟后重试。",
    "auth.verify.code.error": "出了点问题。请重试。",
    "auth.verify.code.resent": "我们已向 {email} 发送了一封新的验证邮件。",
    "auth.verify.code.later": "以后再说",
    "auth.verify.code.continue": "继续",
    "auth.verify.code.signIn": "请登录后输入验证邮件中的 6 位数验证码。",
    "auth.verify.code.enterCode": "输入 6 位数验证码",
    "auth.verify.code.leadExpired":
      "您的验证邮件已过期或未能发送。请选择“重新发送验证邮件”获取新的链接和验证码。",
    "auth.verify.code.leadLinkOnly":
      "我们已向 {email} 发送了一封验证邮件。请打开邮件并选择“验证邮箱”。如需同时获得 6 位数验证码，请选择“重新发送验证邮件”。",
    "auth.verify.code.wrongLeft.other": "验证码不正确。您还可以尝试 {count} 次。",
  },
};

/** The keys this file adds in every language, English included. */
export const VERIFY_EMAIL_NEW_KEYS = [
  "auth.verify.code.leadExpired",
  "auth.verify.code.leadLinkOnly",
  "auth.verify.code.sent",
  "auth.verify.code.notSent",
  "auth.verify.code.label",
  "auth.verify.code.submit",
  "auth.verify.code.format",
  "auth.verify.code.wrong",
  "auth.verify.code.expired",
  "auth.verify.code.tooManyTries",
  "auth.verify.code.rateLimited",
  "auth.verify.code.error",
  "auth.verify.code.resent",
  "auth.verify.code.later",
  "auth.verify.code.continue",
  "auth.verify.code.signIn",
  "auth.verify.code.enterCode",
] as const;

/**
 * "That code is not right. You have {count} tries left.", said when two or fewer are left:
 * `${VERIFY_EMAIL_TRIES_LEFT_KEY}.<plural category>` in each language's own categories for
 * 1 to 4 (CLDR), and `.other` in every language.
 */
export const VERIFY_EMAIL_TRIES_LEFT_KEY = "auth.verify.code.wrongLeft";

/** English's older words (./en.ts) that this file gives the other eleven languages. */
export const VERIFY_EMAIL_TRANSLATED_KEYS = [
  "auth.verify.title",
  "auth.verify.checking",
  "auth.verify.success",
  "auth.verify.invalidToken",
  "auth.verify.expiredToken",
  "auth.verify.usedToken",
  "auth.verify.unverifiedNotice",
  "auth.verify.resend",
  "auth.verify.resendSent",
  "auth.verify.resendRateLimited",
  "auth.verify.resendDeliveryFailed",
  "auth.verify.resendError",
  "auth.verify.alreadyVerified",
] as const;
