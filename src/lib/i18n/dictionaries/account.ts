import type { Locale } from "../locales";
import type { Dict } from "./types";

/**
 * Account settings (change password, log out of every device, delete account), the public
 * account-deletion page and the sign-in page's holds (an account, or a network, after many
 * wrong passwords), in all twelve site languages. Kept in one file and merged over each locale in
 * ./index.ts, so other lanes' edits to the locale files never conflict with these.
 *
 * "auth.error.networkHeld" takes {duration}, which is
 * "auth.error.networkHeld.duration.<plural category>" with {count} minutes (tPlural):
 * each language has exactly the categories its grammar uses, and the phrase carries its
 * own preposition, so the number agrees with it ("na 1 minutę", "na 5 minut").
 *
 * The apps' path to deletion is named here (Profile, Account management, Delete account);
 * the apps must use the same words for those screens. What deletion erases is listed in
 * two places, "account.delete.body" and "account.deletion.what": a new kind of record a
 * member keeps (eraseAccountRecords) is added to both, in every language.
 */
export const ACCOUNT_STRINGS: Record<Locale, Dict> = {
  en: {
    "auth.error.accountLocked":
      "After many wrong passwords, this account is held for up to 15 minutes. Try again later, or reset your password to log in now.",
    // An admin put the account on hold (src/lib/accounts/holds.ts); {address} is support's.
    "auth.error.accountHeld": "This account is on hold: for help, write to {address}.",
    "auth.error.networkHeld":
      "Too many wrong passwords have come from this network, so logging in from it is paused {duration}. Your account is not locked. To log in now, reset your password in this browser, or try again on another network, such as mobile data.",
    "auth.error.networkHeld.duration.one": "for {count} minute",
    "auth.error.networkHeld.duration.other": "for {count} minutes",
    "account.section": "Account",
    "account.password.heading": "Change password",
    "account.password.current": "Current password",
    "account.password.submit": "Change password",
    "account.password.changed":
      "Your password was changed. You are still logged in here, and every other device has been logged out.",
    "account.password.wrongCurrent": "Your current password is not right. Please type it again.",
    "account.notReady":
      "This page had not finished loading, so nothing was changed. Please try again.",
    "account.rateLimited": "Too many attempts. Please wait a few minutes, then try again.",
    "account.logoutAll.heading": "Log out of every device",
    "account.logoutAll.body":
      "This ends every login to your account at once: in this browser, in every other browser, and in the Via Fidei app on iPhone, iPad and Android. Nothing you saved is deleted.",
    "account.logoutAll.confirmTitle": "Log out of every device?",
    "account.logoutAll.confirmBody":
      "You will be logged out in this browser too. To log in again, you will need your email address and password.",
    "account.logoutAll.busy": "Logging you out of every device…",
    "account.logoutAll.noAnswer":
      "No answer came back, so your devices may still be logged in. Check your connection, then try again.",
    "account.logoutAll.failed":
      "There was a problem on our side, so your devices may still be logged in. Wait a moment, then try again.",
    "account.logoutAll.done":
      "You were logged out of every device. Log in again wherever you want to use your account.",
    "account.logoutAll.loginEnded":
      "You were no longer logged in here, so this did not log out your other devices. Log in, then choose “Log out of every device” again.",
    "account.delete.heading": "Delete account",
    "account.delete.body":
      "Deleting your account erases your journal, goals, milestones, prayer streak, saved content, saved readings, settings and support conversations at once, and logs you out everywhere. It cannot be undone.",
    "account.delete.password": "Type your password to confirm",
    "account.delete.submit": "Delete my account",
    "account.delete.confirmTitle": "Delete your account?",
    "account.delete.confirmBody":
      "Everything in your account will be erased at once. This cannot be undone.",
    "account.delete.confirm": "Delete account",
    "account.delete.wrongPassword": "That password is not right. Your account was not deleted.",
    "account.deletion.title": "Delete your Via Fidei account",
    "account.deletion.lede":
      "You can delete your Via Fidei account, and everything in it, at any time.",
    "account.deletion.howHeading": "How to delete it",
    "account.deletion.appSteps":
      "In the Via Fidei app on iPhone, iPad or Android: open “Profile”, go to “Account management”, choose “Delete account”, confirm, and type your password.",
    "account.deletion.webSteps":
      "On this website: log in, open “Settings” from your profile, and under “Delete account” type your password to confirm.",
    "account.deletion.cantSignIn":
      "If you cannot log in, first reset your password from the login page, then delete the account.",
    "account.deletion.signedInCta": "Go to Settings",
    "account.deletion.signInCta": "Log in to delete your account",
    "account.deletion.whatHeading": "What is deleted",
    "account.deletion.what":
      "Your account with your name and email address, your journal entries, goals and milestones, prayer streak, saved content, saved readings, settings and profile photo, every device you are logged in on, and your Via Fidei support conversations.",
    "account.deletion.kept":
      "What remains is only what the Privacy Policy (section 37) keeps for a set time: a record, without your name or email address, that an account was deleted; your records of accepting the Terms & Conditions, for 5 years; gift records, for 7 years; security records and logs until they expire; and backup copies until they are replaced, within 90 days.",
    "account.deletion.when": "Everything is deleted at once, as soon as you confirm.",
    "account.deletion.done": "Your account has been deleted. Thank you for praying with Via Fidei.",
  },
  es: {
    "auth.error.accountLocked":
      "Tras muchas contraseñas incorrectas, esta cuenta queda bloqueada hasta 15 minutos. Vuelve a intentarlo más tarde o restablece tu contraseña para iniciar sesión ahora.",
    "auth.error.accountHeld":
      "Esta cuenta está suspendida: para recibir ayuda, escribe a {address}.",
    "auth.error.networkHeld":
      "Desde esta red se han escrito demasiadas contraseñas incorrectas, así que el inicio de sesión desde ella está en pausa {duration}. Tu cuenta no está bloqueada. Para iniciar sesión ahora, restablece tu contraseña en este navegador o vuelve a intentarlo desde otra red, como los datos móviles.",
    "auth.error.networkHeld.duration.one": "durante {count} minuto",
    "auth.error.networkHeld.duration.many": "durante {count} de minutos",
    "auth.error.networkHeld.duration.other": "durante {count} minutos",
    "account.section": "Cuenta",
    "account.password.heading": "Cambiar la contraseña",
    "account.password.current": "Contraseña actual",
    "account.password.submit": "Cambiar la contraseña",
    "account.password.changed":
      "Tu contraseña se ha cambiado. Sigues con la sesión iniciada aquí y se ha cerrado la sesión en todos los demás dispositivos.",
    "account.password.wrongCurrent":
      "Tu contraseña actual no es correcta. Escríbela de nuevo, por favor.",
    "account.notReady":
      "Esta página no había terminado de cargarse, así que no se ha cambiado nada. Inténtalo de nuevo.",
    "account.rateLimited":
      "Demasiados intentos. Espera unos minutos y vuelve a intentarlo, por favor.",
    "account.logoutAll.heading": "Cerrar sesión en todos los dispositivos",
    "account.logoutAll.body":
      "Cierra de inmediato todas las sesiones de tu cuenta: en este navegador, en cualquier otro navegador y en la aplicación Via Fidei para iPhone, iPad y Android. No se borra nada de lo que has guardado.",
    "account.logoutAll.confirmTitle": "¿Cerrar sesión en todos los dispositivos?",
    "account.logoutAll.confirmBody":
      "También se cerrará la sesión en este navegador. Para volver a iniciarla necesitarás tu dirección de correo electrónico y tu contraseña.",
    "account.logoutAll.busy": "Cerrando la sesión en todos los dispositivos…",
    "account.logoutAll.noAnswer":
      "No ha llegado ninguna respuesta, así que la sesión puede seguir abierta en tus dispositivos. Comprueba tu conexión y vuelve a intentarlo.",
    "account.logoutAll.failed":
      "Ha habido un problema de nuestra parte, así que la sesión puede seguir abierta en tus dispositivos. Espera un momento y vuelve a intentarlo.",
    "account.logoutAll.done":
      "Se ha cerrado tu sesión en todos los dispositivos. Vuelve a iniciar sesión donde quieras usar tu cuenta.",
    "account.logoutAll.loginEnded":
      "Ya no tenías la sesión iniciada aquí, así que no se ha cerrado en tus otros dispositivos. Inicia sesión y vuelve a elegir «Cerrar sesión en todos los dispositivos».",
    "account.delete.heading": "Eliminar la cuenta",
    "account.delete.body":
      "Al eliminar tu cuenta se borran de inmediato tu diario, tus metas, tus hitos, tu racha de oración, tu contenido guardado, tus lecturas guardadas, tus ajustes y tus conversaciones con el servicio de ayuda, y se cierra tu sesión en todas partes. No se puede deshacer.",
    "account.delete.password": "Escribe tu contraseña para confirmar",
    "account.delete.submit": "Eliminar mi cuenta",
    "account.delete.confirmTitle": "¿Eliminar tu cuenta?",
    "account.delete.confirmBody":
      "Todo lo que hay en tu cuenta se borrará de inmediato. No se puede deshacer.",
    "account.delete.confirm": "Eliminar la cuenta",
    "account.delete.wrongPassword": "Esa contraseña no es correcta. Tu cuenta no se ha eliminado.",
    "account.deletion.title": "Eliminar tu cuenta de Via Fidei",
    "account.deletion.lede":
      "Puedes eliminar tu cuenta de Via Fidei, con todo lo que contiene, en cualquier momento.",
    "account.deletion.howHeading": "Cómo eliminarla",
    "account.deletion.appSteps":
      "En la aplicación Via Fidei para iPhone, iPad o Android: abre «Perfil», ve a «Gestión de la cuenta», elige «Eliminar la cuenta», confirma y escribe tu contraseña.",
    "account.deletion.webSteps":
      "En este sitio web: inicia sesión, abre «Ajustes» desde tu perfil y, en «Eliminar la cuenta», escribe tu contraseña para confirmar.",
    "account.deletion.cantSignIn":
      "Si no puedes iniciar sesión, restablece primero tu contraseña desde la página de inicio de sesión y después elimina la cuenta.",
    "account.deletion.signedInCta": "Ir a Ajustes",
    "account.deletion.signInCta": "Inicia sesión para eliminar tu cuenta",
    "account.deletion.whatHeading": "Qué se elimina",
    "account.deletion.what":
      "Tu cuenta con tu nombre y tu dirección de correo electrónico, las entradas de tu diario, tus metas e hitos, tu racha de oración, tu contenido guardado, tus lecturas guardadas, tus ajustes y tu foto de perfil, todos los dispositivos en los que tienes la sesión iniciada y tus conversaciones con el servicio de ayuda de Via Fidei.",
    "account.deletion.kept":
      "Solo queda lo que la Política de privacidad (sección 37) conserva durante un tiempo fijo: un registro, sin tu nombre ni tu correo electrónico, de que se eliminó una cuenta; tus registros de aceptación de los Términos y condiciones, durante 5 años; los registros de donativos, durante 7 años; los registros de seguridad y los registros técnicos hasta que caducan; y las copias de seguridad hasta que se sustituyen, en un plazo de 90 días.",
    "account.deletion.when": "Todo se elimina de inmediato, en cuanto lo confirmas.",
    "account.deletion.done": "Tu cuenta se ha eliminado. Gracias por orar con Via Fidei.",
  },
  fr: {
    "auth.error.accountLocked":
      "Après de nombreux mots de passe erronés, ce compte est bloqué jusqu’à 15 minutes. Réessayez plus tard, ou réinitialisez votre mot de passe pour vous connecter maintenant.",
    "auth.error.accountHeld":
      "Ce compte est suspendu : pour obtenir de l’aide, écrivez à {address}.",
    "auth.error.networkHeld":
      "Trop de mots de passe erronés ont été saisis depuis ce réseau, donc la connexion depuis ce réseau est suspendue {duration}. Votre compte n’est pas bloqué. Pour vous connecter maintenant, réinitialisez votre mot de passe dans ce navigateur, ou réessayez depuis un autre réseau, comme les données mobiles.",
    "auth.error.networkHeld.duration.one": "pendant {count} minute",
    "auth.error.networkHeld.duration.many": "pendant {count} de minutes",
    "auth.error.networkHeld.duration.other": "pendant {count} minutes",
    "account.section": "Compte",
    "account.password.heading": "Changer le mot de passe",
    "account.password.current": "Mot de passe actuel",
    "account.password.submit": "Changer le mot de passe",
    "account.password.changed":
      "Votre mot de passe a été changé. Votre session reste ouverte ici, et tous vos autres appareils ont été déconnectés.",
    "account.password.wrongCurrent":
      "Votre mot de passe actuel n’est pas le bon. Veuillez le saisir à nouveau.",
    "account.notReady":
      "Cette page n’avait pas fini de se charger, donc rien n’a été modifié. Veuillez réessayer.",
    "account.rateLimited":
      "Trop de tentatives. Veuillez patienter quelques minutes, puis réessayer.",
    "account.logoutAll.heading": "Se déconnecter de tous les appareils",
    "account.logoutAll.body":
      "Toutes les connexions à votre compte prennent fin aussitôt : dans ce navigateur, dans tous les autres et dans l’application Via Fidei sur iPhone, iPad et Android. Rien de ce que vous avez enregistré n’est supprimé.",
    "account.logoutAll.confirmTitle": "Se déconnecter de tous les appareils ?",
    "account.logoutAll.confirmBody":
      "Votre session prendra fin aussi dans ce navigateur. Pour vous reconnecter, il vous faudra votre adresse e-mail et votre mot de passe.",
    "account.logoutAll.busy": "Déconnexion de tous les appareils…",
    "account.logoutAll.noAnswer":
      "Aucune réponse n’est arrivée ; vos appareils sont peut-être encore connectés. Vérifiez votre connexion, puis réessayez.",
    "account.logoutAll.failed":
      "Un problème est survenu de notre côté ; vos appareils sont peut-être encore connectés. Patientez un instant, puis réessayez.",
    "account.logoutAll.done":
      "Toutes vos sessions ont pris fin. Reconnectez-vous là où vous voulez utiliser votre compte.",
    "account.logoutAll.loginEnded":
      "Votre session ici avait déjà pris fin ; vos autres appareils n’ont donc pas été déconnectés. Connectez-vous, puis choisissez de nouveau « Se déconnecter de tous les appareils ».",
    "account.delete.heading": "Supprimer le compte",
    "account.delete.body":
      "Supprimer votre compte efface aussitôt votre journal, vos objectifs, vos étapes, votre série de prières, votre contenu enregistré, vos lectures enregistrées, vos paramètres et vos échanges avec l’assistance, et vous déconnecte partout. Cette action est irréversible.",
    "account.delete.password": "Saisissez votre mot de passe pour confirmer",
    "account.delete.submit": "Supprimer mon compte",
    "account.delete.confirmTitle": "Supprimer votre compte ?",
    "account.delete.confirmBody":
      "Tout ce que contient votre compte sera effacé aussitôt. Cette action est irréversible.",
    "account.delete.confirm": "Supprimer le compte",
    "account.delete.wrongPassword":
      "Ce mot de passe n’est pas le bon. Votre compte n’a pas été supprimé.",
    "account.deletion.title": "Supprimer votre compte Via Fidei",
    "account.deletion.lede":
      "Vous pouvez supprimer votre compte Via Fidei, avec tout ce qu’il contient, à tout moment.",
    "account.deletion.howHeading": "Comment le supprimer",
    "account.deletion.appSteps":
      "Dans l’application Via Fidei sur iPhone, iPad ou Android : ouvrez « Profil », allez dans « Gestion du compte », choisissez « Supprimer le compte », confirmez, puis saisissez votre mot de passe.",
    "account.deletion.webSteps":
      "Sur ce site : connectez-vous, ouvrez « Paramètres » depuis votre profil et, sous « Supprimer le compte », saisissez votre mot de passe pour confirmer.",
    "account.deletion.cantSignIn":
      "Si vous ne pouvez pas vous connecter, réinitialisez d’abord votre mot de passe depuis la page de connexion, puis supprimez le compte.",
    "account.deletion.signedInCta": "Aller aux Paramètres",
    "account.deletion.signInCta": "Se connecter pour supprimer le compte",
    "account.deletion.whatHeading": "Ce qui est supprimé",
    "account.deletion.what":
      "Votre compte avec votre nom et votre adresse e-mail, les entrées de votre journal, vos objectifs et vos étapes, votre série de prières, votre contenu enregistré, vos lectures enregistrées, vos paramètres et votre photo de profil, tous les appareils où votre session est ouverte, et vos échanges avec l’assistance de Via Fidei.",
    "account.deletion.kept":
      "Il ne reste que ce que la Politique de confidentialité (section 37) conserve pour une durée fixée : une mention, sans votre nom ni votre adresse e-mail, qu’un compte a été supprimé ; vos preuves d’acceptation des Conditions générales, pendant 5 ans ; les traces des dons, pendant 7 ans ; les journaux et traces de sécurité jusqu’à leur expiration ; et les copies de sauvegarde jusqu’à leur remplacement, sous 90 jours.",
    "account.deletion.when": "Tout est supprimé aussitôt, dès que vous confirmez.",
    "account.deletion.done": "Votre compte a été supprimé. Merci d’avoir prié avec Via Fidei.",
  },
  it: {
    "auth.error.accountLocked":
      "Dopo molte password errate, questo account viene bloccato fino a 15 minuti. Riprova più tardi, oppure reimposta la password per accedere subito.",
    "auth.error.accountHeld": "Questo account è sospeso: per ricevere aiuto, scrivi a {address}.",
    "auth.error.networkHeld":
      "Da questa rete sono arrivate troppe password errate, quindi l’accesso da questa rete è sospeso {duration}. Il tuo account non è bloccato. Per accedere subito, reimposta la password in questo browser, oppure riprova da un’altra rete, come i dati mobili.",
    "auth.error.networkHeld.duration.one": "per {count} minuto",
    "auth.error.networkHeld.duration.many": "per {count} di minuti",
    "auth.error.networkHeld.duration.other": "per {count} minuti",
    "account.section": "Account",
    "account.password.heading": "Cambia la password",
    "account.password.current": "Password attuale",
    "account.password.submit": "Cambia la password",
    "account.password.changed":
      "La password è stata cambiata. Qui il tuo accesso resta attivo; su tutti gli altri dispositivi è terminato.",
    "account.password.wrongCurrent":
      "La password attuale non è corretta. Scrivila di nuovo, per favore.",
    "account.notReady":
      "Questa pagina non aveva finito di caricarsi, quindi non è stato cambiato nulla. Riprova.",
    "account.rateLimited": "Troppi tentativi. Attendi qualche minuto, poi riprova.",
    "account.logoutAll.heading": "Esci da tutti i dispositivi",
    "account.logoutAll.body":
      "Termina subito ogni accesso al tuo account: in questo browser, in ogni altro browser e nell’app Via Fidei su iPhone, iPad e Android. Nulla di ciò che hai salvato viene eliminato.",
    "account.logoutAll.confirmTitle": "Uscire da tutti i dispositivi?",
    "account.logoutAll.confirmBody":
      "Uscirai anche da questo browser. Per accedere di nuovo ti serviranno l’indirizzo email e la password.",
    "account.logoutAll.busy": "Uscita da tutti i dispositivi in corso…",
    "account.logoutAll.noAnswer":
      "Non è arrivata alcuna risposta, quindi i tuoi dispositivi potrebbero essere ancora connessi. Controlla la connessione, poi riprova.",
    "account.logoutAll.failed":
      "C’è stato un problema da parte nostra, quindi i tuoi dispositivi potrebbero essere ancora connessi. Attendi un momento, poi riprova.",
    "account.logoutAll.done":
      "Tutti i dispositivi sono stati disconnessi dal tuo account. Accedi di nuovo dove vuoi usarlo.",
    "account.logoutAll.loginEnded":
      "Qui il tuo accesso era già terminato, quindi gli altri dispositivi non sono stati disconnessi. Accedi, poi scegli di nuovo «Esci da tutti i dispositivi».",
    "account.delete.heading": "Elimina l’account",
    "account.delete.body":
      "Eliminando l’account si cancellano subito il diario, gli obiettivi, le tappe, la serie di preghiera, i contenuti salvati, le letture salvate, le impostazioni e le conversazioni con l’assistenza, e l’accesso termina su tutti i dispositivi. Non si può annullare.",
    "account.delete.password": "Scrivi la password per confermare",
    "account.delete.submit": "Elimina il mio account",
    "account.delete.confirmTitle": "Eliminare l’account?",
    "account.delete.confirmBody":
      "Tutto ciò che è nel tuo account sarà cancellato subito. Non si può annullare.",
    "account.delete.confirm": "Elimina l’account",
    "account.delete.wrongPassword":
      "Questa password non è corretta. L’account non è stato eliminato.",
    "account.deletion.title": "Eliminare l’account Via Fidei",
    "account.deletion.lede":
      "Puoi eliminare in qualsiasi momento il tuo account Via Fidei, con tutto ciò che contiene.",
    "account.deletion.howHeading": "Come eliminarlo",
    "account.deletion.appSteps":
      "Nell’app Via Fidei su iPhone, iPad o Android: apri «Profilo», vai a «Gestione dell’account», scegli «Elimina l’account», conferma e scrivi la password.",
    "account.deletion.webSteps":
      "Su questo sito: accedi, apri «Impostazioni» dal tuo profilo e, in «Elimina l’account», scrivi la password per confermare.",
    "account.deletion.cantSignIn":
      "Se non riesci ad accedere, reimposta prima la password dalla pagina di accesso, poi elimina l’account.",
    "account.deletion.signedInCta": "Vai alle Impostazioni",
    "account.deletion.signInCta": "Accedi per eliminare l’account",
    "account.deletion.whatHeading": "Che cosa viene eliminato",
    "account.deletion.what":
      "Il tuo account con il nome e l’indirizzo email, le pagine del diario, gli obiettivi e le tappe, la serie di preghiera, i contenuti salvati, le letture salvate, le impostazioni e la foto del profilo, tutti i dispositivi su cui hai effettuato l’accesso e le conversazioni con l’assistenza di Via Fidei.",
    "account.deletion.kept":
      "Resta solo ciò che l’Informativa sulla privacy (sezione 37) conserva per un tempo stabilito: una nota, senza il tuo nome né il tuo indirizzo email, che un account è stato eliminato; le registrazioni della tua accettazione dei Termini e condizioni, per 5 anni; le registrazioni delle offerte, per 7 anni; i registri di sicurezza e i log fino alla loro scadenza; e le copie di backup finché non vengono sostituite, entro 90 giorni.",
    "account.deletion.when": "Tutto viene eliminato subito, appena confermi.",
    "account.deletion.done":
      "Il tuo account è stato eliminato. Grazie di aver pregato con Via Fidei.",
  },
  de: {
    "auth.error.accountLocked":
      "Nach vielen falschen Passwörtern ist dieses Konto bis zu 15 Minuten gesperrt. Versuchen Sie es später erneut, oder setzen Sie Ihr Passwort zurück, um sich jetzt anzumelden.",
    "auth.error.accountHeld":
      "Dieses Konto ist gesperrt: Wenn Sie Hilfe brauchen, schreiben Sie an {address}.",
    "auth.error.networkHeld":
      "Aus diesem Netzwerk kamen zu viele falsche Passwörter, daher ist die Anmeldung aus diesem Netzwerk {duration} angehalten. Ihr Konto ist nicht gesperrt. Um sich jetzt anzumelden, setzen Sie Ihr Passwort in diesem Browser zurück, oder versuchen Sie es über ein anderes Netzwerk erneut, etwa über mobile Daten.",
    "auth.error.networkHeld.duration.one": "für {count} Minute",
    "auth.error.networkHeld.duration.other": "für {count} Minuten",
    "account.section": "Konto",
    "account.password.heading": "Passwort ändern",
    "account.password.current": "Aktuelles Passwort",
    "account.password.submit": "Passwort ändern",
    "account.password.changed":
      "Ihr Passwort wurde geändert. Hier bleiben Sie angemeldet; auf allen anderen Geräten wurden Sie abgemeldet.",
    "account.password.wrongCurrent":
      "Ihr aktuelles Passwort stimmt nicht. Bitte geben Sie es noch einmal ein.",
    "account.notReady":
      "Diese Seite war noch nicht fertig geladen, daher wurde nichts geändert. Bitte versuchen Sie es erneut.",
    "account.rateLimited":
      "Zu viele Versuche. Bitte warten Sie einige Minuten und versuchen Sie es dann erneut.",
    "account.logoutAll.heading": "Auf allen Geräten abmelden",
    "account.logoutAll.body":
      "Alle Anmeldungen bei Ihrem Konto enden sofort: in diesem Browser, in jedem anderen Browser und in der Via-Fidei-App auf iPhone, iPad und Android. Nichts von dem, was Sie gespeichert haben, wird gelöscht.",
    "account.logoutAll.confirmTitle": "Auf allen Geräten abmelden?",
    "account.logoutAll.confirmBody":
      "Auch in diesem Browser werden Sie abgemeldet. Um sich wieder anzumelden, brauchen Sie Ihre E-Mail-Adresse und Ihr Passwort.",
    "account.logoutAll.busy": "Sie werden auf allen Geräten abgemeldet …",
    "account.logoutAll.noAnswer":
      "Es kam keine Antwort. Ihre Geräte sind vielleicht noch angemeldet. Prüfen Sie Ihre Verbindung und versuchen Sie es dann erneut.",
    "account.logoutAll.failed":
      "Auf unserer Seite gab es ein Problem. Ihre Geräte sind vielleicht noch angemeldet. Warten Sie einen Moment und versuchen Sie es dann erneut.",
    "account.logoutAll.done":
      "Sie wurden auf allen Geräten abgemeldet. Melden Sie sich dort wieder an, wo Sie Ihr Konto nutzen möchten.",
    "account.logoutAll.loginEnded":
      "Sie waren hier nicht mehr angemeldet, deshalb wurden Ihre anderen Geräte nicht abgemeldet. Melden Sie sich an und wählen Sie dann noch einmal „Auf allen Geräten abmelden“.",
    "account.delete.heading": "Konto löschen",
    "account.delete.body":
      "Wenn Sie Ihr Konto löschen, werden Ihr Tagebuch, Ihre Ziele und Meilensteine, Ihre Gebetsserie, Ihre gespeicherten Inhalte, gespeicherten Lesungen und Einstellungen sowie Ihre Gespräche mit dem Support sofort gelöscht, und Sie werden überall abgemeldet. Das lässt sich nicht rückgängig machen.",
    "account.delete.password": "Geben Sie zur Bestätigung Ihr Passwort ein",
    "account.delete.submit": "Mein Konto löschen",
    "account.delete.confirmTitle": "Konto löschen?",
    "account.delete.confirmBody":
      "Alles in Ihrem Konto wird sofort gelöscht. Das lässt sich nicht rückgängig machen.",
    "account.delete.confirm": "Konto löschen",
    "account.delete.wrongPassword": "Dieses Passwort stimmt nicht. Ihr Konto wurde nicht gelöscht.",
    "account.deletion.title": "Ihr Via-Fidei-Konto löschen",
    "account.deletion.lede":
      "Sie können Ihr Via-Fidei-Konto mit allem, was darin ist, jederzeit löschen.",
    "account.deletion.howHeading": "So löschen Sie es",
    "account.deletion.appSteps":
      "In der Via-Fidei-App auf iPhone, iPad oder Android: Öffnen Sie „Profil“, gehen Sie zu „Kontoverwaltung“, wählen Sie „Konto löschen“, bestätigen Sie und geben Sie Ihr Passwort ein.",
    "account.deletion.webSteps":
      "Auf dieser Website: Melden Sie sich an, öffnen Sie in Ihrem Profil „Einstellungen“ und geben Sie unter „Konto löschen“ zur Bestätigung Ihr Passwort ein.",
    "account.deletion.cantSignIn":
      "Wenn Sie sich nicht anmelden können, setzen Sie zuerst auf der Anmeldeseite Ihr Passwort zurück und löschen Sie dann das Konto.",
    "account.deletion.signedInCta": "Zu den Einstellungen",
    "account.deletion.signInCta": "Anmelden, um das Konto zu löschen",
    "account.deletion.whatHeading": "Was gelöscht wird",
    "account.deletion.what":
      "Ihr Konto mit Ihrem Namen und Ihrer E-Mail-Adresse, Ihre Tagebucheinträge, Ziele und Meilensteine, Ihre Gebetsserie, Ihre gespeicherten Inhalte, gespeicherten Lesungen und Einstellungen, Ihr Profilbild, alle Geräte, auf denen Sie angemeldet sind, und Ihre Gespräche mit dem Support von Via Fidei.",
    "account.deletion.kept":
      "Es bleibt nur, was nach der Datenschutzerklärung (Abschnitt 37) für eine bestimmte Zeit aufbewahrt wird: ein Vermerk ohne Ihren Namen und Ihre E-Mail-Adresse, dass ein Konto gelöscht wurde; Ihre Nachweise der Zustimmung zu den Allgemeinen Geschäftsbedingungen, 5 Jahre lang; Spendenaufzeichnungen, 7 Jahre lang; Sicherheitsaufzeichnungen und Protokolle bis zu ihrem Ablauf; und Sicherungskopien, bis sie ersetzt werden, innerhalb von 90 Tagen.",
    "account.deletion.when": "Alles wird sofort gelöscht, sobald Sie bestätigen.",
    "account.deletion.done":
      "Ihr Konto wurde gelöscht. Danke, dass Sie mit Via Fidei gebetet haben.",
  },
  pt: {
    "auth.error.accountLocked":
      "Após muitas senhas erradas, esta conta fica bloqueada por até 15 minutos. Tente novamente mais tarde ou redefina sua senha para entrar agora.",
    "auth.error.accountHeld":
      "Esta conta está suspensa: para receber ajuda, escreva para {address}.",
    "auth.error.networkHeld":
      "Foram digitadas senhas erradas demais nesta rede, por isso o acesso a partir dela está pausado {duration}. Sua conta não está bloqueada. Para entrar agora, redefina sua senha neste navegador ou tente novamente em outra rede, como os dados móveis.",
    "auth.error.networkHeld.duration.one": "por {count} minuto",
    "auth.error.networkHeld.duration.many": "por {count} de minutos",
    "auth.error.networkHeld.duration.other": "por {count} minutos",
    "account.section": "Conta",
    "account.password.heading": "Alterar a senha",
    "account.password.current": "Senha atual",
    "account.password.submit": "Alterar a senha",
    "account.password.changed":
      "Sua senha foi alterada. Sua sessão continua aberta aqui e foi encerrada em todos os outros dispositivos.",
    "account.password.wrongCurrent":
      "Sua senha atual não está correta. Digite-a novamente, por favor.",
    "account.notReady":
      "Esta página ainda não tinha terminado de carregar, por isso nada foi alterado. Tente novamente.",
    "account.rateLimited":
      "Tentativas demais. Aguarde alguns minutos e tente novamente, por favor.",
    "account.logoutAll.heading": "Sair de todos os dispositivos",
    "account.logoutAll.body":
      "Encerra de imediato todas as sessões da sua conta: neste navegador, em qualquer outro navegador e no aplicativo Via Fidei para iPhone, iPad e Android. Nada do que você salvou é apagado.",
    "account.logoutAll.confirmTitle": "Sair de todos os dispositivos?",
    "account.logoutAll.confirmBody":
      "A sessão neste navegador também será encerrada. Para entrar de novo, você precisará do seu endereço de e-mail e da sua senha.",
    "account.logoutAll.busy": "Saindo de todos os dispositivos…",
    "account.logoutAll.noAnswer":
      "Não chegou nenhuma resposta, por isso seus dispositivos talvez ainda estejam conectados. Verifique sua conexão e tente novamente.",
    "account.logoutAll.failed":
      "Houve um problema da nossa parte, por isso seus dispositivos talvez ainda estejam conectados. Aguarde um momento e tente novamente.",
    "account.logoutAll.done":
      "Sua conta foi desconectada de todos os dispositivos. Entre novamente onde quiser usá-la.",
    "account.logoutAll.loginEnded":
      "Sua sessão aqui já tinha terminado, por isso seus outros dispositivos não foram desconectados. Entre na sua conta e escolha de novo “Sair de todos os dispositivos”.",
    "account.delete.heading": "Excluir a conta",
    "account.delete.body":
      "Ao excluir sua conta, seu diário, suas metas, seus marcos, sua sequência de oração, seu conteúdo salvo, suas leituras salvas, suas configurações e suas conversas com o suporte são apagados imediatamente, e sua sessão é encerrada em todos os dispositivos. Não é possível desfazer.",
    "account.delete.password": "Digite sua senha para confirmar",
    "account.delete.submit": "Excluir minha conta",
    "account.delete.confirmTitle": "Excluir sua conta?",
    "account.delete.confirmBody":
      "Tudo o que está em sua conta será apagado imediatamente. Não é possível desfazer.",
    "account.delete.confirm": "Excluir a conta",
    "account.delete.wrongPassword": "Essa senha não está correta. Sua conta não foi excluída.",
    "account.deletion.title": "Excluir sua conta do Via Fidei",
    "account.deletion.lede":
      "Você pode excluir sua conta do Via Fidei, com tudo o que ela contém, a qualquer momento.",
    "account.deletion.howHeading": "Como excluí-la",
    "account.deletion.appSteps":
      "No aplicativo Via Fidei para iPhone, iPad ou Android: abra “Perfil”, vá até “Gerenciamento da conta”, escolha “Excluir a conta”, confirme e digite sua senha.",
    "account.deletion.webSteps":
      "Neste site: entre, abra “Configurações” a partir do seu perfil e, em “Excluir a conta”, digite sua senha para confirmar.",
    "account.deletion.cantSignIn":
      "Se você não consegue entrar, redefina primeiro sua senha na página de entrada e depois exclua a conta.",
    "account.deletion.signedInCta": "Ir para Configurações",
    "account.deletion.signInCta": "Entre para excluir sua conta",
    "account.deletion.whatHeading": "O que é excluído",
    "account.deletion.what":
      "Sua conta com seu nome e seu endereço de e-mail, as anotações do seu diário, suas metas e marcos, sua sequência de oração, seu conteúdo salvo, suas leituras salvas, suas configurações e sua foto de perfil, todos os dispositivos em que sua sessão está aberta e suas conversas com o suporte do Via Fidei.",
    "account.deletion.kept":
      "Resta apenas o que a Política de Privacidade (seção 37) guarda por um prazo definido: um registro, sem seu nome nem seu e-mail, de que uma conta foi excluída; seus registros de aceitação dos Termos e Condições, por 5 anos; os registros de doações, por 7 anos; os registros de segurança e os logs até expirarem; e as cópias de segurança até serem substituídas, em até 90 dias.",
    "account.deletion.when": "Tudo é excluído imediatamente, assim que você confirma.",
    "account.deletion.done": "Sua conta foi excluída. Obrigado por rezar com o Via Fidei.",
  },
  pl: {
    "auth.error.accountLocked":
      "Po wielu błędnych hasłach to konto jest zablokowane na maksymalnie 15 minut. Spróbuj ponownie później albo zresetuj hasło, aby zalogować się teraz.",
    "auth.error.accountHeld":
      "To konto jest zawieszone: aby uzyskać pomoc, napisz na adres {address}.",
    "auth.error.networkHeld":
      "Z tej sieci wpisano zbyt wiele błędnych haseł, dlatego logowanie z niej jest wstrzymane {duration}. Twoje konto nie jest zablokowane. Aby zalogować się teraz, zresetuj hasło w tej przeglądarce albo spróbuj ponownie w innej sieci, na przykład korzystając z danych mobilnych.",
    "auth.error.networkHeld.duration.one": "na {count} minutę",
    "auth.error.networkHeld.duration.few": "na {count} minuty",
    "auth.error.networkHeld.duration.many": "na {count} minut",
    "auth.error.networkHeld.duration.other": "na {count} minuty",
    "account.section": "Konto",
    "account.password.heading": "Zmień hasło",
    "account.password.current": "Obecne hasło",
    "account.password.submit": "Zmień hasło",
    "account.password.changed":
      "Hasło zostało zmienione. Tutaj Twoja sesja trwa nadal, a na wszystkich innych urządzeniach nastąpiło wylogowanie.",
    "account.password.wrongCurrent": "Obecne hasło jest nieprawidłowe. Wpisz je ponownie.",
    "account.notReady":
      "Ta strona nie zdążyła się w pełni wczytać, więc nic nie zostało zmienione. Spróbuj ponownie.",
    "account.rateLimited": "Zbyt wiele prób. Odczekaj kilka minut i spróbuj ponownie.",
    "account.logoutAll.heading": "Wyloguj się ze wszystkich urządzeń",
    "account.logoutAll.body":
      "Od razu kończy wszystkie sesje Twojego konta: w tej przeglądarce, w każdej innej i w aplikacji Via Fidei na iPhonie, iPadzie i Androidzie. Nic z tego, co masz zapisane, nie zostanie usunięte.",
    "account.logoutAll.confirmTitle": "Wylogować się ze wszystkich urządzeń?",
    "account.logoutAll.confirmBody":
      "W tej przeglądarce też nastąpi wylogowanie. Aby zalogować się ponownie, trzeba będzie podać adres e-mail i hasło.",
    "account.logoutAll.busy": "Trwa wylogowywanie ze wszystkich urządzeń…",
    "account.logoutAll.noAnswer":
      "Nie nadeszła odpowiedź, więc Twoje urządzenia mogą być nadal zalogowane. Sprawdź połączenie i spróbuj ponownie.",
    "account.logoutAll.failed":
      "Wystąpił problem po naszej stronie, więc Twoje urządzenia mogą być nadal zalogowane. Poczekaj chwilę i spróbuj ponownie.",
    "account.logoutAll.done":
      "Nastąpiło wylogowanie ze wszystkich urządzeń. Zaloguj się ponownie tam, gdzie chcesz korzystać z konta.",
    "account.logoutAll.loginEnded":
      "Sesja w tej przeglądarce już się zakończyła, więc inne urządzenia nie zostały wylogowane. Zaloguj się, a potem ponownie wybierz „Wyloguj się ze wszystkich urządzeń”.",
    "account.delete.heading": "Usuń konto",
    "account.delete.body":
      "Usunięcie konta od razu kasuje Twój dziennik, cele, kamienie milowe, serię modlitwy, zapisane treści, zapisane czytania, ustawienia i rozmowy z pomocą techniczną oraz wylogowuje Cię wszędzie. Tego nie można cofnąć.",
    "account.delete.password": "Wpisz hasło, aby potwierdzić",
    "account.delete.submit": "Usuń moje konto",
    "account.delete.confirmTitle": "Usunąć konto?",
    "account.delete.confirmBody":
      "Wszystko, co jest na Twoim koncie, zostanie od razu skasowane. Tego nie można cofnąć.",
    "account.delete.confirm": "Usuń konto",
    "account.delete.wrongPassword": "To hasło jest nieprawidłowe. Konto nie zostało usunięte.",
    "account.deletion.title": "Usuwanie konta Via Fidei",
    "account.deletion.lede":
      "W każdej chwili możesz usunąć swoje konto Via Fidei wraz z całą jego zawartością.",
    "account.deletion.howHeading": "Jak je usunąć",
    "account.deletion.appSteps":
      "W aplikacji Via Fidei na iPhonie, iPadzie lub Androidzie: otwórz „Profil”, przejdź do sekcji „Zarządzanie kontem”, wybierz „Usuń konto”, potwierdź i wpisz hasło.",
    "account.deletion.webSteps":
      "Na tej stronie: zaloguj się, otwórz „Ustawienia” w swoim profilu i w sekcji „Usuń konto” wpisz hasło, aby potwierdzić.",
    "account.deletion.cantSignIn":
      "Jeśli nie możesz się zalogować, najpierw zresetuj hasło na stronie logowania, a potem usuń konto.",
    "account.deletion.signedInCta": "Przejdź do Ustawień",
    "account.deletion.signInCta": "Zaloguj się, aby usunąć konto",
    "account.deletion.whatHeading": "Co zostaje usunięte",
    "account.deletion.what":
      "Twoje konto z imieniem, nazwiskiem i adresem e-mail, wpisy w dzienniku, cele i kamienie milowe, seria modlitwy, zapisane treści, zapisane czytania, ustawienia i zdjęcie profilowe, wszystkie urządzenia, na których trwa Twoja sesja, oraz rozmowy z pomocą techniczną Via Fidei.",
    "account.deletion.kept":
      "Pozostaje tylko to, co zgodnie z Polityką prywatności (punkt 37) jest przechowywane przez określony czas: zapis, bez Twojego imienia i adresu e-mail, że usunięto konto; zapisy akceptacji Regulaminu przez 5 lat; zapisy darowizn przez 7 lat; zapisy bezpieczeństwa i logi do czasu ich wygaśnięcia; oraz kopie zapasowe do czasu ich zastąpienia, w ciągu 90 dni.",
    "account.deletion.when": "Wszystko zostaje usunięte od razu, gdy tylko potwierdzisz.",
    "account.deletion.done":
      "Twoje konto zostało usunięte. Dziękujemy za wspólną modlitwę z Via Fidei.",
  },
  la: {
    "auth.error.accountLocked":
      "Post multas tesseras falsas haec ratio usque ad quindecim minuta tenetur. Postea iterum conare, aut tesseram tuam renova ut nunc intres.",
    "auth.error.accountHeld": "Haec ratio suspensa est: si auxilio eges, scribe ad {address}.",
    "auth.error.networkHeld":
      "Ex hoc rete nimis multae tesserae falsae missae sunt, itaque {duration} ex eo ingredi non licet. Ratio tua non tenetur. Ut nunc ingrediaris, tesseram tuam in hoc navigatro renova, aut ex alio rete iterum conare, ut ex rete telephoni mobilis.",
    "auth.error.networkHeld.duration.one": "per {count} minutum",
    "auth.error.networkHeld.duration.other": "per {count} minuta",
    "account.section": "Ratio",
    "account.password.heading": "Tesseram muta",
    "account.password.current": "Tessera praesens",
    "account.password.submit": "Tesseram muta",
    "account.password.changed":
      "Tessera tua mutata est. Hic adhuc intus es; ex ceteris omnibus instrumentis exiisti.",
    "account.password.wrongCurrent": "Tessera tua praesens recta non est. Iterum scribe, quaeso.",
    "account.notReady":
      "Haec pagina nondum tota aperta erat, itaque nihil mutatum est. Iterum conare.",
    "account.rateLimited":
      "Nimis saepe temptatum est. Paucis minutis exspecta, deinde iterum conare.",
    "account.logoutAll.heading": "Exi ex omnibus instrumentis",
    "account.logoutAll.body":
      "Statim ubique ex ratione tua exis: in hoc navigatro, in omni alio navigatro et in applicatione Via Fidei in iPhone, iPad et Android. Nihil eorum quae servavisti deletur.",
    "account.logoutAll.confirmTitle": "Visne ex omnibus instrumentis exire?",
    "account.logoutAll.confirmBody":
      "Ex hoc navigatro quoque exibis. Ut iterum ingrediaris, inscriptione electronica et tessera tua opus erit.",
    "account.logoutAll.busy": "Ex omnibus instrumentis exis…",
    "account.logoutAll.noAnswer":
      "Nullum responsum venit; fortasse in instrumentis tuis adhuc intus es. Conexum tuum inspice, deinde iterum conare.",
    "account.logoutAll.failed":
      "Difficultas ex parte nostra orta est; fortasse in instrumentis tuis adhuc intus es. Paulisper exspecta, deinde iterum conare.",
    "account.logoutAll.done":
      "Ex omnibus instrumentis exiisti. Iterum ingredere ubicumque ratione tua uti vis.",
    "account.logoutAll.loginEnded":
      "Hic iam intus non eras, itaque ex ceteris instrumentis non exiisti. Ingredere, deinde iterum elige «Exi ex omnibus instrumentis».",
    "account.delete.heading": "Rationem dele",
    "account.delete.body":
      "Ratione deleta, commentarii, proposita, miliaria, series orationum, res servatae, lectiones servatae, optiones et colloquia cum auxilio statim delentur, et ubique exis. Hoc revocari non potest.",
    "account.delete.password": "Tesseram tuam scribe ut confirmes",
    "account.delete.submit": "Rationem meam dele",
    "account.delete.confirmTitle": "Rationemne tuam delere vis?",
    "account.delete.confirmBody":
      "Omnia quae in ratione tua sunt statim delebuntur. Hoc revocari non potest.",
    "account.delete.confirm": "Rationem dele",
    "account.delete.wrongPassword": "Haec tessera recta non est. Ratio tua deleta non est.",
    "account.deletion.title": "Rationem tuam Via Fidei dele",
    "account.deletion.lede":
      "Rationem tuam Via Fidei, cum omnibus quae continet, quovis tempore delere potes.",
    "account.deletion.howHeading": "Quomodo deleatur",
    "account.deletion.appSteps":
      "In applicatione Via Fidei in iPhone, iPad vel Android: aperi «Pagina tua», i ad «Rationis administratio», elige «Rationem dele», confirma, et tesseram tuam scribe.",
    "account.deletion.webSteps":
      "In hoc situ: ingredere, ex pagina tua «Optiones» aperi, et sub «Rationem dele» tesseram tuam scribe ut confirmes.",
    "account.deletion.cantSignIn":
      "Si ingredi non potes, primum tesseram tuam in pagina introitus renova, deinde rationem dele.",
    "account.deletion.signedInCta": "Ad Optiones",
    "account.deletion.signInCta": "Ingredere ut rationem deleas",
    "account.deletion.whatHeading": "Quae delentur",
    "account.deletion.what":
      "Ratio tua cum nomine et inscriptione electronica, commentarii, proposita et miliaria, series orationum, res servatae, lectiones servatae, optiones et imago tua, omnia instrumenta in quibus intus es, et colloquia tua cum auxilio Via Fidei.",
    "account.deletion.kept":
      "Manet tantum quod Ratio secreti tuendi (sectio 37) ad tempus definitum servat: nota, sine nomine et inscriptione tua, rationem deletam esse; testimonia assensus tui Legibus et condicionibus, per quinque annos; testimonia donorum, per septem annos; testimonia securitatis et acta donec exspirent; et exempla tutelae donec intra nonaginta dies substituantur.",
    "account.deletion.when": "Omnia statim delentur, simul ac confirmas.",
    "account.deletion.done": "Ratio tua deleta est. Gratias tibi, quod cum Via Fidei orasti.",
  },
  tl: {
    "auth.error.accountLocked":
      "Dahil sa maraming maling password, naka-hold ang account na ito nang hanggang 15 minuto. Subukang muli mamaya, o i-reset ang iyong password para makapag-log in ngayon.",
    "auth.error.accountHeld":
      "Suspendido ang account na ito: para sa tulong, sumulat sa {address}.",
    "auth.error.networkHeld":
      "Napakaraming maling password ang nanggaling sa network na ito, kaya naka-pause ang pag-log in mula rito {duration}. Hindi naka-lock ang iyong account. Para makapag-log in ngayon, i-reset ang iyong password sa browser na ito, o subukang muli sa ibang network, tulad ng mobile data.",
    "auth.error.networkHeld.duration.one": "nang {count} minuto",
    "auth.error.networkHeld.duration.other": "nang {count} minuto",
    "account.section": "Account",
    "account.password.heading": "Palitan ang password",
    "account.password.current": "Kasalukuyang password",
    "account.password.submit": "Palitan ang password",
    "account.password.changed":
      "Napalitan na ang iyong password. Naka-log in ka pa rin dito, at na-log out na ang lahat ng iba mo pang device.",
    "account.password.wrongCurrent":
      "Hindi tama ang iyong kasalukuyang password. Pakitype itong muli.",
    "account.notReady":
      "Hindi pa tapos mag-load ang pahinang ito, kaya walang nabago. Pakisubukang muli.",
    "account.rateLimited": "Napakaraming pagsubok. Maghintay ng ilang minuto, saka subukang muli.",
    "account.logoutAll.heading": "Mag-log out sa lahat ng device",
    "account.logoutAll.body":
      "Agad nitong tinatapos ang bawat pag-log in sa iyong account: sa browser na ito, sa bawat iba pang browser, at sa Via Fidei app sa iPhone, iPad at Android. Walang mabubura sa mga na-save mo.",
    "account.logoutAll.confirmTitle": "Mag-log out sa lahat ng device?",
    "account.logoutAll.confirmBody":
      "Mala-log out ka rin sa browser na ito. Para makapag-log in muli, kakailanganin mo ang iyong email address at password.",
    "account.logoutAll.busy": "Nagla-log out sa lahat ng device…",
    "account.logoutAll.noAnswer":
      "Walang dumating na sagot, kaya maaaring naka-log in pa ang iyong mga device. Suriin ang iyong koneksyon, saka subukang muli.",
    "account.logoutAll.failed":
      "Nagkaproblema sa aming panig, kaya maaaring naka-log in pa ang iyong mga device. Maghintay sandali, saka subukang muli.",
    "account.logoutAll.done":
      "Na-log out ka na sa lahat ng device. Mag-log in muli kung saan mo gustong gamitin ang iyong account.",
    "account.logoutAll.loginEnded":
      "Hindi ka na naka-log in dito, kaya hindi na-log out ang iba mong device. Mag-log in, saka piliin muli ang “Mag-log out sa lahat ng device”.",
    "account.delete.heading": "Burahin ang account",
    "account.delete.body":
      "Kapag binura mo ang iyong account, agad na mabubura ang iyong talaarawan, mga layunin, mga milestone, rekord ng sunod-sunod na panalangin, mga naka-save na nilalaman, mga naka-save na pagbasa, mga setting at mga pag-uusap sa suporta, at mala-log out ka saanman. Hindi na ito maibabalik.",
    "account.delete.password": "I-type ang iyong password para kumpirmahin",
    "account.delete.submit": "Burahin ang aking account",
    "account.delete.confirmTitle": "Burahin ang iyong account?",
    "account.delete.confirmBody":
      "Agad na mabubura ang lahat ng nasa iyong account. Hindi na ito maibabalik.",
    "account.delete.confirm": "Burahin ang account",
    "account.delete.wrongPassword":
      "Hindi tama ang password na iyan. Hindi nabura ang iyong account.",
    "account.deletion.title": "Burahin ang iyong Via Fidei account",
    "account.deletion.lede":
      "Maaari mong burahin anumang oras ang iyong Via Fidei account, kasama ang lahat ng laman nito.",
    "account.deletion.howHeading": "Paano ito buburahin",
    "account.deletion.appSteps":
      "Sa Via Fidei app sa iPhone, iPad o Android: buksan ang “Profile”, pumunta sa “Pamamahala ng account”, piliin ang “Burahin ang account”, kumpirmahin, at i-type ang iyong password.",
    "account.deletion.webSteps":
      "Sa website na ito: mag-log in, buksan ang “Settings” mula sa iyong profile, at sa ilalim ng “Burahin ang account”, i-type ang iyong password para kumpirmahin.",
    "account.deletion.cantSignIn":
      "Kung hindi ka makapag-log in, i-reset muna ang iyong password mula sa pahina ng pag-log in, saka burahin ang account.",
    "account.deletion.signedInCta": "Pumunta sa Settings",
    "account.deletion.signInCta": "Mag-log in para burahin ang iyong account",
    "account.deletion.whatHeading": "Ano ang mabubura",
    "account.deletion.what":
      "Ang iyong account kasama ang iyong pangalan at email address, ang mga entry sa iyong talaarawan, mga layunin at milestone, rekord ng sunod-sunod na panalangin, mga naka-save na nilalaman, mga naka-save na pagbasa, mga setting at larawan sa profile, lahat ng device kung saan ka naka-log in, at ang iyong mga pag-uusap sa suporta ng Via Fidei.",
    "account.deletion.kept":
      "Ang natitira lamang ay ang itinatago sa takdang panahon ayon sa Patakaran sa Privacy (seksiyon 37): isang tala, na walang pangalan o email address mo, na may account na binura; ang mga tala ng pagtanggap mo sa Mga Tuntunin at Kundisyon, sa loob ng 5 taon; ang mga tala ng handog, sa loob ng 7 taon; ang mga tala sa seguridad at log hanggang mag-expire; at ang mga backup na kopya hanggang mapalitan, sa loob ng 90 araw.",
    "account.deletion.when": "Agad na mabubura ang lahat, sa sandaling kumpirmahin mo.",
    "account.deletion.done":
      "Nabura na ang iyong account. Salamat sa pagdarasal kasama ang Via Fidei.",
  },
  vi: {
    "auth.error.accountLocked":
      "Sau nhiều lần nhập sai mật khẩu, tài khoản này bị tạm khóa tối đa 15 phút. Hãy thử lại sau, hoặc đặt lại mật khẩu để đăng nhập ngay.",
    "auth.error.accountHeld":
      "Tài khoản này đang bị tạm ngưng: để được trợ giúp, hãy viết thư tới {address}.",
    "auth.error.networkHeld":
      "Có quá nhiều mật khẩu sai được nhập từ mạng này, nên việc đăng nhập từ mạng này tạm dừng {duration}. Tài khoản của bạn không bị khóa. Để đăng nhập ngay, hãy đặt lại mật khẩu trong trình duyệt này, hoặc thử lại bằng một mạng khác, chẳng hạn như dữ liệu di động.",
    "auth.error.networkHeld.duration.other": "trong {count} phút",
    "account.section": "Tài khoản",
    "account.password.heading": "Đổi mật khẩu",
    "account.password.current": "Mật khẩu hiện tại",
    "account.password.submit": "Đổi mật khẩu",
    "account.password.changed":
      "Mật khẩu của bạn đã được đổi. Bạn vẫn đăng nhập ở đây, còn mọi thiết bị khác đã được đăng xuất.",
    "account.password.wrongCurrent": "Mật khẩu hiện tại không đúng. Vui lòng nhập lại.",
    "account.notReady": "Trang này chưa tải xong nên chưa có gì thay đổi. Vui lòng thử lại.",
    "account.rateLimited": "Bạn đã thử quá nhiều lần. Vui lòng đợi vài phút rồi thử lại.",
    "account.logoutAll.heading": "Đăng xuất khỏi mọi thiết bị",
    "account.logoutAll.body":
      "Thao tác này kết thúc ngay mọi lần đăng nhập vào tài khoản của bạn: trong trình duyệt này, trong mọi trình duyệt khác và trong ứng dụng Via Fidei trên iPhone, iPad và Android. Không có gì bạn đã lưu bị xóa.",
    "account.logoutAll.confirmTitle": "Đăng xuất khỏi mọi thiết bị?",
    "account.logoutAll.confirmBody":
      "Bạn cũng sẽ bị đăng xuất khỏi trình duyệt này. Để đăng nhập lại, bạn sẽ cần địa chỉ email và mật khẩu.",
    "account.logoutAll.busy": "Đang đăng xuất khỏi mọi thiết bị…",
    "account.logoutAll.noAnswer":
      "Không nhận được phản hồi nên các thiết bị của bạn có thể vẫn còn đăng nhập. Hãy kiểm tra kết nối rồi thử lại.",
    "account.logoutAll.failed":
      "Đã xảy ra sự cố từ phía chúng tôi nên các thiết bị của bạn có thể vẫn còn đăng nhập. Hãy đợi một lát rồi thử lại.",
    "account.logoutAll.done":
      "Bạn đã được đăng xuất khỏi mọi thiết bị. Hãy đăng nhập lại ở nơi bạn muốn dùng tài khoản.",
    "account.logoutAll.loginEnded":
      "Bạn không còn đăng nhập ở đây nên các thiết bị khác của bạn chưa được đăng xuất. Hãy đăng nhập, rồi chọn lại “Đăng xuất khỏi mọi thiết bị”.",
    "account.delete.heading": "Xóa tài khoản",
    "account.delete.body":
      "Xóa tài khoản sẽ xóa ngay nhật ký, mục tiêu, cột mốc, chuỗi cầu nguyện, nội dung đã lưu, bài đọc đã lưu, cài đặt và các cuộc trao đổi với bộ phận hỗ trợ của bạn, đồng thời đăng xuất bạn ở mọi nơi. Không thể hoàn tác.",
    "account.delete.password": "Nhập mật khẩu để xác nhận",
    "account.delete.submit": "Xóa tài khoản của tôi",
    "account.delete.confirmTitle": "Xóa tài khoản của bạn?",
    "account.delete.confirmBody":
      "Mọi thứ trong tài khoản của bạn sẽ bị xóa ngay. Không thể hoàn tác.",
    "account.delete.confirm": "Xóa tài khoản",
    "account.delete.wrongPassword": "Mật khẩu đó không đúng. Tài khoản của bạn chưa bị xóa.",
    "account.deletion.title": "Xóa tài khoản Via Fidei của bạn",
    "account.deletion.lede":
      "Bạn có thể xóa tài khoản Via Fidei cùng mọi thứ trong đó bất cứ lúc nào.",
    "account.deletion.howHeading": "Cách xóa",
    "account.deletion.appSteps":
      "Trong ứng dụng Via Fidei trên iPhone, iPad hoặc Android: mở “Hồ sơ”, vào “Quản lý tài khoản”, chọn “Xóa tài khoản”, xác nhận, rồi nhập mật khẩu.",
    "account.deletion.webSteps":
      "Trên trang web này: đăng nhập, mở “Cài đặt” từ hồ sơ của bạn, và tại mục “Xóa tài khoản”, nhập mật khẩu để xác nhận.",
    "account.deletion.cantSignIn":
      "Nếu bạn không đăng nhập được, trước hết hãy đặt lại mật khẩu từ trang đăng nhập, rồi xóa tài khoản.",
    "account.deletion.signedInCta": "Đến Cài đặt",
    "account.deletion.signInCta": "Đăng nhập để xóa tài khoản",
    "account.deletion.whatHeading": "Những gì bị xóa",
    "account.deletion.what":
      "Tài khoản của bạn cùng tên và địa chỉ email, các trang nhật ký, mục tiêu và cột mốc, chuỗi cầu nguyện, nội dung đã lưu, bài đọc đã lưu, cài đặt và ảnh hồ sơ, mọi thiết bị bạn đang đăng nhập, và các cuộc trao đổi của bạn với bộ phận hỗ trợ của Via Fidei.",
    "account.deletion.kept":
      "Chỉ còn lại những gì Chính sách quyền riêng tư (mục 37) lưu giữ trong một thời hạn nhất định: một ghi nhận, không kèm tên hay địa chỉ email của bạn, rằng một tài khoản đã bị xóa; hồ sơ bạn chấp nhận Điều khoản và Điều kiện, trong 5 năm; hồ sơ dâng tặng, trong 7 năm; hồ sơ bảo mật và nhật ký cho đến khi hết hạn; và các bản sao lưu cho đến khi được thay thế, trong vòng 90 ngày.",
    "account.deletion.when": "Mọi thứ bị xóa ngay khi bạn xác nhận.",
    "account.deletion.done":
      "Tài khoản của bạn đã được xóa. Cảm ơn bạn đã cầu nguyện cùng Via Fidei.",
  },
  ko: {
    "auth.error.accountLocked":
      "잘못된 비밀번호가 여러 번 입력되어 이 계정이 최대 15분 동안 잠겼습니다. 나중에 다시 시도하거나, 지금 로그인하려면 비밀번호를 재설정하세요.",
    "auth.error.accountHeld":
      "이 계정은 정지되었으니, 도움이 필요하면 {address}으로 이메일을 보내 주세요.",
    "auth.error.networkHeld":
      "이 네트워크에서 잘못된 비밀번호가 너무 많이 입력되어 이 네트워크에서의 로그인이 {duration} 일시 중지되었습니다. 계정이 잠긴 것은 아닙니다. 지금 로그인하려면 이 브라우저에서 비밀번호를 재설정하거나, 모바일 데이터 같은 다른 네트워크에서 다시 시도하세요.",
    "auth.error.networkHeld.duration.other": "{count}분 동안",
    "account.section": "계정",
    "account.password.heading": "비밀번호 변경",
    "account.password.current": "현재 비밀번호",
    "account.password.submit": "비밀번호 변경",
    "account.password.changed":
      "비밀번호가 변경되었습니다. 이 기기에서는 계속 로그인되어 있으며, 다른 모든 기기에서는 로그아웃되었습니다.",
    "account.password.wrongCurrent": "현재 비밀번호가 올바르지 않습니다. 다시 입력해 주세요.",
    "account.notReady":
      "이 페이지가 아직 다 열리지 않아 변경된 내용이 없습니다. 다시 시도해 주세요.",
    "account.rateLimited": "시도 횟수가 너무 많습니다. 몇 분 기다린 후 다시 시도해 주세요.",
    "account.logoutAll.heading": "모든 기기에서 로그아웃",
    "account.logoutAll.body":
      "이 브라우저와 다른 모든 브라우저, 그리고 iPhone, iPad, Android의 Via Fidei 앱에서 즉시 로그아웃됩니다. 저장한 내용은 삭제되지 않습니다.",
    "account.logoutAll.confirmTitle": "모든 기기에서 로그아웃하시겠습니까?",
    "account.logoutAll.confirmBody":
      "이 브라우저에서도 로그아웃됩니다. 다시 로그인하려면 이메일 주소와 비밀번호가 필요합니다.",
    "account.logoutAll.busy": "모든 기기에서 로그아웃하는 중…",
    "account.logoutAll.noAnswer":
      "응답을 받지 못해 기기가 아직 로그인되어 있을 수 있습니다. 연결을 확인한 후 다시 시도하세요.",
    "account.logoutAll.failed":
      "저희 쪽 문제로 기기가 아직 로그인되어 있을 수 있습니다. 잠시 후 다시 시도하세요.",
    "account.logoutAll.done":
      "모든 기기에서 로그아웃되었습니다. 계정을 사용하려는 기기에서 다시 로그인하세요.",
    "account.logoutAll.loginEnded":
      "여기에서는 이미 로그아웃된 상태여서 다른 기기는 로그아웃되지 않았습니다. 로그인한 다음 ‘모든 기기에서 로그아웃’을 다시 선택하세요.",
    "account.delete.heading": "계정 삭제",
    "account.delete.body":
      "계정을 삭제하면 일기, 목표, 이정표, 연속 기도 기록, 저장한 콘텐츠, 저장한 독서, 설정, 고객 지원 대화가 즉시 지워지고 모든 곳에서 로그아웃됩니다. 되돌릴 수 없습니다.",
    "account.delete.password": "확인을 위해 비밀번호를 입력하세요",
    "account.delete.submit": "내 계정 삭제",
    "account.delete.confirmTitle": "계정을 삭제하시겠습니까?",
    "account.delete.confirmBody": "계정에 있는 모든 것이 즉시 지워집니다. 되돌릴 수 없습니다.",
    "account.delete.confirm": "계정 삭제",
    "account.delete.wrongPassword": "비밀번호가 올바르지 않습니다. 계정은 삭제되지 않았습니다.",
    "account.deletion.title": "Via Fidei 계정 삭제",
    "account.deletion.lede": "언제든지 Via Fidei 계정과 그 안의 모든 것을 삭제할 수 있습니다.",
    "account.deletion.howHeading": "삭제 방법",
    "account.deletion.appSteps":
      "iPhone, iPad 또는 Android의 Via Fidei 앱에서: ‘프로필’을 열고 ‘계정 관리’로 가서 ‘계정 삭제’를 선택하고, 확인한 다음 비밀번호를 입력하세요.",
    "account.deletion.webSteps":
      "이 웹사이트에서: 로그인한 뒤 프로필에서 ‘설정’을 열고, ‘계정 삭제’ 아래에 확인을 위해 비밀번호를 입력하세요.",
    "account.deletion.cantSignIn":
      "로그인할 수 없다면 먼저 로그인 페이지에서 비밀번호를 재설정한 다음 계정을 삭제하세요.",
    "account.deletion.signedInCta": "설정으로 이동",
    "account.deletion.signInCta": "로그인하여 계정 삭제",
    "account.deletion.whatHeading": "삭제되는 항목",
    "account.deletion.what":
      "이름과 이메일 주소가 담긴 계정, 일기 항목, 목표와 이정표, 연속 기도 기록, 저장한 콘텐츠, 저장한 독서, 설정과 프로필 사진, 로그인되어 있는 모든 기기, 그리고 Via Fidei 고객 지원과의 대화입니다.",
    "account.deletion.kept":
      "개인정보 처리방침(제37조)이 정한 기간 동안 보관하는 것만 남습니다. 이름이나 이메일 주소 없이 계정이 삭제되었다는 기록, 약관 동의 기록(5년), 후원 기록(7년), 보안 기록과 로그(기한이 지날 때까지), 백업 사본(90일 안에 교체될 때까지)입니다.",
    "account.deletion.when": "확인하는 즉시 모든 것이 삭제됩니다.",
    "account.deletion.done": "계정이 삭제되었습니다. Via Fidei와 함께 기도해 주셔서 감사합니다.",
  },
  zh: {
    "auth.error.accountLocked":
      "由于多次输入错误密码，此账户将被锁定最多 15 分钟。请稍后再试，或立即重置密码以登录。",
    "auth.error.accountHeld": "此账户已被暂停使用：如需帮助，请写信至 {address}。",
    "auth.error.networkHeld":
      "此网络输入的错误密码过多，因此从此网络登录已暂停 {duration}。您的账户并未被锁定。如需立即登录，请在此浏览器中重置密码，或改用其他网络（例如移动数据）重试。",
    "auth.error.networkHeld.duration.other": "{count} 分钟",
    "account.section": "账户",
    "account.password.heading": "更改密码",
    "account.password.current": "当前密码",
    "account.password.submit": "更改密码",
    "account.password.changed": "您的密码已更改。您在此处仍保持登录，其他所有设备均已退出登录。",
    "account.password.wrongCurrent": "当前密码不正确，请重新输入。",
    "account.notReady": "此页面尚未加载完成，因此未作任何更改。请重试。",
    "account.rateLimited": "尝试次数过多，请等待几分钟后再试。",
    "account.logoutAll.heading": "在所有设备上退出登录",
    "account.logoutAll.body":
      "立即结束您账户的所有登录：此浏览器、其他所有浏览器，以及 iPhone、iPad 和 Android 上的 Via Fidei 应用。您保存的内容不会被删除。",
    "account.logoutAll.confirmTitle": "要在所有设备上退出登录吗？",
    "account.logoutAll.confirmBody":
      "您在此浏览器中也会退出登录。再次登录时，您需要电子邮件地址和密码。",
    "account.logoutAll.busy": "正在所有设备上退出登录…",
    "account.logoutAll.noAnswer":
      "没有收到回应，您的设备可能仍处于登录状态。请检查网络连接，然后重试。",
    "account.logoutAll.failed":
      "我们这边出了问题，您的设备可能仍处于登录状态。请稍候片刻，然后重试。",
    "account.logoutAll.done": "您已在所有设备上退出登录。请在您想使用账户的设备上重新登录。",
    "account.logoutAll.loginEnded":
      "您在此处已不再处于登录状态，因此其他设备并未退出登录。请登录，然后再次选择“在所有设备上退出登录”。",
    "account.delete.heading": "删除账户",
    "account.delete.body":
      "删除账户后，您的日记、目标、里程碑、连续祈祷记录、已保存的内容、已保存的读经、设置以及与客服的对话将立即清除，并在所有地方退出登录。此操作无法撤销。",
    "account.delete.password": "请输入密码以确认",
    "account.delete.submit": "删除我的账户",
    "account.delete.confirmTitle": "要删除您的账户吗？",
    "account.delete.confirmBody": "您账户中的所有内容将立即清除。此操作无法撤销。",
    "account.delete.confirm": "删除账户",
    "account.delete.wrongPassword": "密码不正确，您的账户未被删除。",
    "account.deletion.title": "删除您的 Via Fidei 账户",
    "account.deletion.lede": "您可以随时删除您的 Via Fidei 账户及其中的全部内容。",
    "account.deletion.howHeading": "如何删除",
    "account.deletion.appSteps":
      "在 iPhone、iPad 或 Android 上的 Via Fidei 应用中：打开“个人资料”，进入“账户管理”，选择“删除账户”，确认后输入密码。",
    "account.deletion.webSteps":
      "在本网站上：登录后，从您的个人资料中打开“设置”，在“删除账户”下输入密码以确认。",
    "account.deletion.cantSignIn": "如果您无法登录，请先在登录页面重置密码，然后再删除账户。",
    "account.deletion.signedInCta": "前往设置",
    "account.deletion.signInCta": "登录以删除账户",
    "account.deletion.whatHeading": "将删除的内容",
    "account.deletion.what":
      "包含您姓名和电子邮件地址的账户、您的日记、目标和里程碑、连续祈祷记录、已保存的内容、已保存的读经、设置和头像、您登录的所有设备，以及您与 Via Fidei 客服的对话。",
    "account.deletion.kept":
      "只保留隐私政策（第 37 条）规定在一定期限内保存的内容：一条不含您姓名和电子邮件地址、记录某个账户已被删除的记录；您接受条款和条件的记录，保存 5 年；奉献记录，保存 7 年；安全记录和日志，保存至到期；以及备份副本，保存至被替换（90 天内）。",
    "account.deletion.when": "您一确认，所有内容就会立即删除。",
    "account.deletion.done": "您的账户已删除。感谢您与 Via Fidei 一同祈祷。",
  },
};
