import type { Locale } from "../locales";
import type { Dict } from "./types";

/**
 * The words of the Give page and its thank-you page, in all 12 languages, merged over
 * each language's dictionary in ./index. English is the source; "give.message" is the
 * owner's own message, word for word, and each language carries its meaning. "Via Fidei",
 * "Averentium LLC", "Stripe", "Apple Pay" and "Google Pay" are names and stay as they are.
 * tests/i18n/give-dictionaries.test.ts holds every key and {placeholder} to that.
 */

const en: Dict = {
  "give.title": "Give",
  "give.metaDescription": "Support Via Fidei, a free resource funded only by donations.",
  "give.heading": "Support our mission",
  "give.message":
    "We thank you for considering supporting our mission. Via Fidei is a free resource for people and thus only funded by donations.",
  "give.amount.legend": "Choose an amount in US dollars",
  "give.amount.other": "Other amount",
  "give.amount.otherLabel": "Other amount, in US dollars",
  "give.amount.hint": "Any amount from {min} to {max}.",
  "give.fee.label": "Add {fee} so Via Fidei receives your full {gift}",
  "give.fee.labelPending": "Add the card fee so Via Fidei receives your full gift",
  "give.fee.notice":
    "Card processing fees are automatically added to your gift so Via Fidei receives the full amount.",
  "give.fee.remove": "Remove",
  "give.total": "Total: {total}",
  "give.email.label": "Email for your receipt (optional)",
  "give.email.hint": "Stripe sends the receipt to this address. Via Fidei does not keep it.",
  "give.wallets.label": "Apple Pay or Google Pay",
  "give.card.heading": "Or pay by card",
  "give.submit": "Give {total}",
  "give.processing": "Processing your gift…",
  "give.loading": "Loading the secure payment form…",
  "give.recipient": "Via Fidei is provided by Averentium LLC. Gifts are not tax-deductible.",
  "give.secure":
    "Payments are processed securely by Stripe. Via Fidei never sees your card number.",
  "give.needsScript":
    "Giving needs JavaScript, which is turned off in this browser. Please turn it on, then reload this page.",
  "give.error.amount": "Please choose an amount from {min} to {max}.",
  "give.error.email": "Please type a valid email address, or leave the field empty.",
  "give.error.declined":
    "Your payment did not go through. Please check your details or use another card.",
  "give.error.retry": "Your gift was not started. Please try again.",
  "give.error.rate": "Too many gifts have been tried from here. Please try again later.",
  "give.error.paused": "Giving is paused for a short while. Please try again later.",
  "give.error.unavailable": "Giving is not available right now. Please try again later.",
  "give.error.offline": "Your gift could not be sent. Please check your connection and try again.",
  "give.error.form": "Please complete your payment details.",
  "give.thanks.title": "Thank you",
  "give.thanks.body":
    "Your gift of {amount} to Via Fidei has been received. Thank you for supporting our mission.",
  "give.thanks.receipt": "If you gave an email address, Stripe will send your receipt there.",
  "give.thanks.processing":
    "Your gift of {amount} is being processed. If you gave an email address, Stripe will send your receipt there once it is complete.",
  "give.thanks.unknown":
    "This gift could not be confirmed. If you were charged, your receipt will arrive by email; otherwise, please try again.",
  "give.thanks.again": "Back to the Give page",
  "give.thanks.home": "Go to the home page",
};

const es: Dict = {
  "give.title": "Donar",
  "give.metaDescription": "Apoya a Via Fidei, un recurso gratuito financiado solo con donativos.",
  "give.heading": "Apoya nuestra misión",
  "give.message":
    "Te agradecemos que consideres apoyar nuestra misión. Via Fidei es un recurso gratuito para todos y, por eso, se financia únicamente con donativos.",
  "give.amount.legend": "Elige una cantidad en dólares estadounidenses",
  "give.amount.other": "Otra cantidad",
  "give.amount.otherLabel": "Otra cantidad, en dólares estadounidenses",
  "give.amount.hint": "Cualquier cantidad de {min} a {max}.",
  "give.fee.label": "Añade {fee} para que Via Fidei reciba tus {gift} completos",
  "give.fee.labelPending":
    "Añade la comisión de la tarjeta para que Via Fidei reciba tu donativo completo",
  "give.fee.notice":
    "Las comisiones de procesamiento de la tarjeta se añaden automáticamente a tu donativo para que Via Fidei reciba el importe completo.",
  "give.fee.remove": "Quitar",
  "give.total": "Total: {total}",
  "give.email.label": "Correo electrónico para tu recibo (opcional)",
  "give.email.hint": "Stripe envía el recibo a esta dirección. Via Fidei no la guarda.",
  "give.wallets.label": "Apple Pay o Google Pay",
  "give.card.heading": "O paga con tarjeta",
  "give.submit": "Donar {total}",
  "give.processing": "Procesando tu donativo…",
  "give.loading": "Cargando el formulario de pago seguro…",
  "give.recipient":
    "Via Fidei es un servicio de Averentium LLC. Los donativos no son deducibles de impuestos.",
  "give.secure":
    "Stripe procesa los pagos de forma segura. Via Fidei nunca ve el número de tu tarjeta.",
  "give.needsScript":
    "Para donar se necesita JavaScript, que está desactivado en este navegador. Actívalo y vuelve a cargar esta página.",
  "give.error.amount": "Elige una cantidad de {min} a {max}.",
  "give.error.email": "Escribe un correo electrónico válido o deja el campo vacío.",
  "give.error.declined": "Tu pago no se completó. Revisa tus datos o usa otra tarjeta.",
  "give.error.retry": "Tu donativo no se inició. Inténtalo de nuevo.",
  "give.error.rate":
    "Se han intentado demasiados donativos desde aquí. Inténtalo de nuevo más tarde.",
  "give.error.paused": "Los donativos están en pausa por un rato. Inténtalo de nuevo más tarde.",
  "give.error.unavailable": "Ahora no se puede donar. Inténtalo de nuevo más tarde.",
  "give.error.offline": "No se pudo enviar tu donativo. Revisa tu conexión e inténtalo de nuevo.",
  "give.error.form": "Completa los datos del pago.",
  "give.thanks.title": "Gracias",
  "give.thanks.body":
    "Hemos recibido tu donativo de {amount} a Via Fidei. Gracias por apoyar nuestra misión.",
  "give.thanks.receipt": "Si diste un correo electrónico, Stripe te enviará allí el recibo.",
  "give.thanks.processing":
    "Tu donativo de {amount} se está procesando. Si diste un correo electrónico, Stripe te enviará allí el recibo cuando termine.",
  "give.thanks.unknown":
    "No se pudo confirmar este donativo. Si se te cobró, el recibo llegará por correo electrónico; si no, inténtalo de nuevo.",
  "give.thanks.again": "Volver a la página de donativos",
  "give.thanks.home": "Ir a la página de inicio",
};

const fr: Dict = {
  "give.title": "Faire un don",
  "give.metaDescription":
    "Soutenez Via Fidei, une ressource gratuite financée uniquement par des dons.",
  "give.heading": "Soutenez notre mission",
  "give.message":
    "Nous vous remercions d’envisager de soutenir notre mission. Via Fidei est une ressource gratuite pour tous et n’est donc financée que par des dons.",
  "give.amount.legend": "Choisissez un montant en dollars américains",
  "give.amount.other": "Autre montant",
  "give.amount.otherLabel": "Autre montant, en dollars américains",
  "give.amount.hint": "Tout montant de {min} à {max}.",
  "give.fee.label": "Ajouter {fee} pour que Via Fidei reçoive l’intégralité de vos {gift}",
  "give.fee.labelPending":
    "Ajouter les frais de carte pour que Via Fidei reçoive l’intégralité de votre don",
  "give.fee.notice":
    "Les frais de traitement de la carte sont ajoutés automatiquement à votre don pour que Via Fidei reçoive le montant intégral.",
  "give.fee.remove": "Retirer",
  "give.total": "Total : {total}",
  "give.email.label": "Adresse e-mail pour votre reçu (facultatif)",
  "give.email.hint": "Stripe envoie le reçu à cette adresse. Via Fidei ne la conserve pas.",
  "give.wallets.label": "Apple Pay ou Google Pay",
  "give.card.heading": "Ou payez par carte",
  "give.submit": "Donner {total}",
  "give.processing": "Traitement de votre don…",
  "give.loading": "Chargement du formulaire de paiement sécurisé…",
  "give.recipient":
    "Via Fidei est proposé par Averentium LLC. Les dons ne sont pas déductibles des impôts.",
  "give.secure":
    "Les paiements sont traités en toute sécurité par Stripe. Via Fidei ne voit jamais le numéro de votre carte.",
  "give.needsScript":
    "Faire un don nécessite JavaScript, qui est désactivé dans ce navigateur. Activez-le, puis rechargez cette page.",
  "give.error.amount": "Veuillez choisir un montant de {min} à {max}.",
  "give.error.email": "Veuillez saisir une adresse e-mail valide, ou laisser le champ vide.",
  "give.error.declined":
    "Votre paiement n’a pas abouti. Vérifiez vos informations ou utilisez une autre carte.",
  "give.error.retry": "Votre don n’a pas été lancé. Veuillez réessayer.",
  "give.error.rate":
    "Trop de dons ont été tentés depuis cet endroit. Veuillez réessayer plus tard.",
  "give.error.paused": "Les dons sont suspendus pour un moment. Veuillez réessayer plus tard.",
  "give.error.unavailable":
    "Il n’est pas possible de faire un don pour le moment. Veuillez réessayer plus tard.",
  "give.error.offline": "Votre don n’a pas pu être envoyé. Vérifiez votre connexion et réessayez.",
  "give.error.form": "Veuillez compléter vos informations de paiement.",
  "give.thanks.title": "Merci",
  "give.thanks.body":
    "Votre don de {amount} à Via Fidei a bien été reçu. Merci de soutenir notre mission.",
  "give.thanks.receipt":
    "Si vous avez indiqué une adresse e-mail, Stripe vous y enverra votre reçu.",
  "give.thanks.processing":
    "Votre don de {amount} est en cours de traitement. Si vous avez indiqué une adresse e-mail, Stripe vous y enverra votre reçu une fois terminé.",
  "give.thanks.unknown":
    "Ce don n’a pas pu être confirmé. Si vous avez été débité, votre reçu arrivera par e-mail ; sinon, veuillez réessayer.",
  "give.thanks.again": "Retour à la page des dons",
  "give.thanks.home": "Aller à la page d’accueil",
};

const it: Dict = {
  "give.title": "Fai una donazione",
  "give.metaDescription": "Sostieni Via Fidei, una risorsa gratuita finanziata solo da donazioni.",
  "give.heading": "Sostieni la nostra missione",
  "give.message":
    "Ti ringraziamo per aver pensato di sostenere la nostra missione. Via Fidei è una risorsa gratuita per tutti ed è quindi finanziata soltanto dalle donazioni.",
  "give.amount.legend": "Scegli un importo in dollari statunitensi",
  "give.amount.other": "Altro importo",
  "give.amount.otherLabel": "Altro importo, in dollari statunitensi",
  "give.amount.hint": "Qualsiasi importo da {min} a {max}.",
  "give.fee.label": "Aggiungi {fee} perché Via Fidei riceva tutti i tuoi {gift}",
  "give.fee.labelPending":
    "Aggiungi la commissione della carta perché Via Fidei riceva tutta la tua donazione",
  "give.fee.notice":
    "Le commissioni di elaborazione della carta vengono aggiunte automaticamente alla tua donazione perché Via Fidei riceva l’intero importo.",
  "give.fee.remove": "Rimuovi",
  "give.total": "Totale: {total}",
  "give.email.label": "Email per la ricevuta (facoltativa)",
  "give.email.hint": "Stripe invia la ricevuta a questo indirizzo. Via Fidei non lo conserva.",
  "give.wallets.label": "Apple Pay o Google Pay",
  "give.card.heading": "Oppure paga con carta",
  "give.submit": "Dona {total}",
  "give.processing": "Elaborazione della donazione…",
  "give.loading": "Caricamento del modulo di pagamento sicuro…",
  "give.recipient":
    "Via Fidei è offerto da Averentium LLC. Le donazioni non sono deducibili dalle tasse.",
  "give.secure":
    "I pagamenti sono elaborati in modo sicuro da Stripe. Via Fidei non vede mai il numero della tua carta.",
  "give.needsScript":
    "Per donare serve JavaScript, che in questo browser è disattivato. Attivalo, poi ricarica questa pagina.",
  "give.error.amount": "Scegli un importo da {min} a {max}.",
  "give.error.email": "Scrivi un indirizzo email valido, oppure lascia vuoto il campo.",
  "give.error.declined":
    "Il pagamento non è andato a buon fine. Controlla i dati o usa un’altra carta.",
  "give.error.retry": "La donazione non è stata avviata. Riprova.",
  "give.error.rate": "Da qui sono state tentate troppe donazioni. Riprova più tardi.",
  "give.error.paused": "Le donazioni sono sospese per un po’. Riprova più tardi.",
  "give.error.unavailable": "Al momento non è possibile donare. Riprova più tardi.",
  "give.error.offline":
    "Non è stato possibile inviare la donazione. Controlla la connessione e riprova.",
  "give.error.form": "Completa i dati del pagamento.",
  "give.thanks.title": "Grazie",
  "give.thanks.body":
    "Abbiamo ricevuto la tua donazione di {amount} a Via Fidei. Grazie per sostenere la nostra missione.",
  "give.thanks.receipt": "Se hai indicato un indirizzo email, Stripe ti invierà lì la ricevuta.",
  "give.thanks.processing":
    "La tua donazione di {amount} è in elaborazione. Se hai indicato un indirizzo email, Stripe ti invierà lì la ricevuta appena completata.",
  "give.thanks.unknown":
    "Non è stato possibile confermare questa donazione. Se ti è stato addebitato l’importo, la ricevuta arriverà per email; altrimenti riprova.",
  "give.thanks.again": "Torna alla pagina delle donazioni",
  "give.thanks.home": "Vai alla pagina iniziale",
};

const de: Dict = {
  "give.title": "Spenden",
  "give.metaDescription":
    "Unterstützen Sie Via Fidei, ein kostenloses Angebot, das allein durch Spenden finanziert wird.",
  "give.heading": "Unterstützen Sie unsere Mission",
  "give.message":
    "Wir danken Ihnen, dass Sie erwägen, unsere Mission zu unterstützen. Via Fidei ist ein kostenloses Angebot für alle Menschen und wird daher ausschließlich durch Spenden finanziert.",
  "give.amount.legend": "Wählen Sie einen Betrag in US-Dollar",
  "give.amount.other": "Anderer Betrag",
  "give.amount.otherLabel": "Anderer Betrag, in US-Dollar",
  "give.amount.hint": "Jeder Betrag von {min} bis {max}.",
  "give.fee.label": "{fee} hinzufügen, damit Via Fidei Ihre vollen {gift} erhält",
  "give.fee.labelPending": "Kartengebühr hinzufügen, damit Via Fidei Ihre volle Spende erhält",
  "give.fee.notice":
    "Die Kartengebühren werden Ihrer Spende automatisch hinzugefügt, damit Via Fidei den vollen Betrag erhält.",
  "give.fee.remove": "Entfernen",
  "give.total": "Gesamt: {total}",
  "give.email.label": "E-Mail-Adresse für Ihre Quittung (optional)",
  "give.email.hint": "Stripe sendet die Quittung an diese Adresse. Via Fidei speichert sie nicht.",
  "give.wallets.label": "Apple Pay oder Google Pay",
  "give.card.heading": "Oder mit Karte bezahlen",
  "give.submit": "{total} spenden",
  "give.processing": "Ihre Spende wird verarbeitet…",
  "give.loading": "Das sichere Zahlungsformular wird geladen…",
  "give.recipient":
    "Via Fidei wird von Averentium LLC bereitgestellt. Spenden sind nicht steuerlich absetzbar.",
  "give.secure":
    "Zahlungen werden von Stripe sicher abgewickelt. Via Fidei sieht Ihre Kartennummer nie.",
  "give.needsScript":
    "Zum Spenden wird JavaScript benötigt, das in diesem Browser ausgeschaltet ist. Bitte schalten Sie es ein und laden Sie diese Seite neu.",
  "give.error.amount": "Bitte wählen Sie einen Betrag von {min} bis {max}.",
  "give.error.email":
    "Bitte geben Sie eine gültige E-Mail-Adresse ein oder lassen Sie das Feld leer.",
  "give.error.declined":
    "Ihre Zahlung ist nicht durchgegangen. Bitte prüfen Sie Ihre Angaben oder verwenden Sie eine andere Karte.",
  "give.error.retry": "Ihre Spende wurde nicht gestartet. Bitte versuchen Sie es erneut.",
  "give.error.rate":
    "Von hier aus wurden zu viele Spenden versucht. Bitte versuchen Sie es später erneut.",
  "give.error.paused":
    "Spenden sind für kurze Zeit pausiert. Bitte versuchen Sie es später erneut.",
  "give.error.unavailable":
    "Spenden ist gerade nicht möglich. Bitte versuchen Sie es später erneut.",
  "give.error.offline":
    "Ihre Spende konnte nicht gesendet werden. Bitte prüfen Sie Ihre Verbindung und versuchen Sie es erneut.",
  "give.error.form": "Bitte vervollständigen Sie Ihre Zahlungsangaben.",
  "give.thanks.title": "Vielen Dank",
  "give.thanks.body":
    "Ihre Spende von {amount} an Via Fidei ist eingegangen. Vielen Dank, dass Sie unsere Mission unterstützen.",
  "give.thanks.receipt":
    "Wenn Sie eine E-Mail-Adresse angegeben haben, sendet Stripe Ihre Quittung dorthin.",
  "give.thanks.processing":
    "Ihre Spende von {amount} wird verarbeitet. Wenn Sie eine E-Mail-Adresse angegeben haben, sendet Stripe Ihre Quittung dorthin, sobald sie abgeschlossen ist.",
  "give.thanks.unknown":
    "Diese Spende konnte nicht bestätigt werden. Wenn Sie belastet wurden, kommt Ihre Quittung per E-Mail; andernfalls versuchen Sie es bitte erneut.",
  "give.thanks.again": "Zurück zur Spendenseite",
  "give.thanks.home": "Zur Startseite",
};

const pt: Dict = {
  "give.title": "Doar",
  "give.metaDescription": "Apoie a Via Fidei, um recurso gratuito mantido apenas por doações.",
  "give.heading": "Apoie a nossa missão",
  "give.message":
    "Agradecemos por você considerar apoiar a nossa missão. A Via Fidei é um recurso gratuito para todos e, por isso, é mantida apenas por doações.",
  "give.amount.legend": "Escolha um valor em dólares americanos",
  "give.amount.other": "Outro valor",
  "give.amount.otherLabel": "Outro valor, em dólares americanos",
  "give.amount.hint": "Qualquer valor de {min} a {max}.",
  "give.fee.label": "Adicionar {fee} para que a Via Fidei receba os seus {gift} completos",
  "give.fee.labelPending":
    "Adicionar a taxa do cartão para que a Via Fidei receba a sua doação completa",
  "give.fee.notice":
    "As taxas de processamento do cartão são adicionadas automaticamente à sua doação para que a Via Fidei receba o valor completo.",
  "give.fee.remove": "Remover",
  "give.total": "Total: {total}",
  "give.email.label": "E-mail para o seu recibo (opcional)",
  "give.email.hint": "A Stripe envia o recibo para este endereço. A Via Fidei não o guarda.",
  "give.wallets.label": "Apple Pay ou Google Pay",
  "give.card.heading": "Ou pague com cartão",
  "give.submit": "Doar {total}",
  "give.processing": "Processando a sua doação…",
  "give.loading": "Carregando o formulário de pagamento seguro…",
  "give.recipient":
    "A Via Fidei é oferecida pela Averentium LLC. As doações não são dedutíveis de impostos.",
  "give.secure":
    "Os pagamentos são processados com segurança pela Stripe. A Via Fidei nunca vê o número do seu cartão.",
  "give.needsScript":
    "Para doar é preciso JavaScript, que está desativado neste navegador. Ative-o e recarregue esta página.",
  "give.error.amount": "Escolha um valor de {min} a {max}.",
  "give.error.email": "Digite um e-mail válido ou deixe o campo vazio.",
  "give.error.declined":
    "O seu pagamento não foi concluído. Verifique os seus dados ou use outro cartão.",
  "give.error.retry": "A sua doação não foi iniciada. Tente novamente.",
  "give.error.rate": "Foram tentadas doações demais a partir daqui. Tente novamente mais tarde.",
  "give.error.paused": "As doações estão pausadas por um tempo. Tente novamente mais tarde.",
  "give.error.unavailable": "Não é possível doar agora. Tente novamente mais tarde.",
  "give.error.offline":
    "Não foi possível enviar a sua doação. Verifique a sua conexão e tente novamente.",
  "give.error.form": "Preencha os dados do pagamento.",
  "give.thanks.title": "Obrigado",
  "give.thanks.body":
    "Recebemos a sua doação de {amount} para a Via Fidei. Obrigado por apoiar a nossa missão.",
  "give.thanks.receipt": "Se você informou um e-mail, a Stripe enviará o recibo para ele.",
  "give.thanks.processing":
    "A sua doação de {amount} está sendo processada. Se você informou um e-mail, a Stripe enviará o recibo para ele quando terminar.",
  "give.thanks.unknown":
    "Não foi possível confirmar esta doação. Se você foi cobrado, o recibo chegará por e-mail; caso contrário, tente novamente.",
  "give.thanks.again": "Voltar à página de doações",
  "give.thanks.home": "Ir para a página inicial",
};

const pl: Dict = {
  "give.title": "Wesprzyj",
  "give.metaDescription": "Wesprzyj Via Fidei, bezpłatne źródło utrzymywane wyłącznie z darowizn.",
  "give.heading": "Wesprzyj naszą misję",
  "give.message":
    "Dziękujemy, że rozważasz wsparcie naszej misji. Via Fidei jest bezpłatnym źródłem dla wszystkich ludzi i dlatego utrzymuje się wyłącznie z darowizn.",
  "give.amount.legend": "Wybierz kwotę w dolarach amerykańskich",
  "give.amount.other": "Inna kwota",
  "give.amount.otherLabel": "Inna kwota, w dolarach amerykańskich",
  "give.amount.hint": "Dowolna kwota od {min} do {max}.",
  "give.fee.label": "Dodaj {fee}, aby Via Fidei otrzymało pełne {gift}",
  "give.fee.labelPending": "Dolicz opłatę za kartę, aby Via Fidei otrzymało pełną darowiznę",
  "give.fee.notice":
    "Opłaty za obsługę płatności kartą są automatycznie doliczane do darowizny, aby Via Fidei otrzymało pełną kwotę.",
  "give.fee.remove": "Usuń",
  "give.total": "Razem: {total}",
  "give.email.label": "E-mail do potwierdzenia wpłaty (opcjonalnie)",
  "give.email.hint": "Stripe wyśle potwierdzenie na ten adres. Via Fidei go nie przechowuje.",
  "give.wallets.label": "Apple Pay lub Google Pay",
  "give.card.heading": "Albo zapłać kartą",
  "give.submit": "Przekaż {total}",
  "give.processing": "Przetwarzanie darowizny…",
  "give.loading": "Wczytywanie bezpiecznego formularza płatności…",
  "give.recipient": "Via Fidei udostępnia Averentium LLC. Darowizn nie można odliczyć od podatku.",
  "give.secure":
    "Płatności bezpiecznie obsługuje Stripe. Via Fidei nigdy nie widzi numeru Twojej karty.",
  "give.needsScript":
    "Przekazanie darowizny wymaga JavaScriptu, który jest wyłączony w tej przeglądarce. Włącz go, a potem odśwież tę stronę.",
  "give.error.amount": "Wybierz kwotę od {min} do {max}.",
  "give.error.email": "Wpisz poprawny adres e-mail albo zostaw to pole puste.",
  "give.error.declined": "Płatność nie została zrealizowana. Sprawdź dane albo użyj innej karty.",
  "give.error.retry": "Darowizna nie została rozpoczęta. Spróbuj ponownie.",
  "give.error.rate": "Z tego miejsca próbowano zbyt wielu darowizn. Spróbuj ponownie później.",
  "give.error.paused": "Darowizny są na chwilę wstrzymane. Spróbuj ponownie później.",
  "give.error.unavailable": "Teraz nie można przekazać darowizny. Spróbuj ponownie później.",
  "give.error.offline": "Nie udało się wysłać darowizny. Sprawdź połączenie i spróbuj ponownie.",
  "give.error.form": "Uzupełnij dane płatności.",
  "give.thanks.title": "Dziękujemy",
  "give.thanks.body":
    "Otrzymaliśmy Twoją darowiznę w wysokości {amount} dla Via Fidei. Dziękujemy za wsparcie naszej misji.",
  "give.thanks.receipt": "Jeśli podano adres e-mail, Stripe wyśle na niego potwierdzenie.",
  "give.thanks.processing":
    "Twoja darowizna w wysokości {amount} jest przetwarzana. Jeśli podano adres e-mail, Stripe wyśle na niego potwierdzenie po zakończeniu.",
  "give.thanks.unknown":
    "Nie udało się potwierdzić tej darowizny. Jeśli pobrano opłatę, potwierdzenie przyjdzie e-mailem; w przeciwnym razie spróbuj ponownie.",
  "give.thanks.again": "Wróć do strony darowizn",
  "give.thanks.home": "Przejdź do strony głównej",
};

const la: Dict = {
  "give.title": "Dona",
  "give.metaDescription": "Adiuva Via Fidei, opus gratuitum solis donis sustentatum.",
  "give.heading": "Missionem nostram adiuva",
  "give.message":
    "Gratias tibi agimus quod missionem nostram adiuvare cogitas. Via Fidei omnibus hominibus gratis praebetur, ideoque solis donis sustentatur.",
  "give.amount.legend": "Summam in dollaris Americanis elige",
  "give.amount.other": "Alia summa",
  "give.amount.otherLabel": "Alia summa, in dollaris Americanis",
  "give.amount.hint": "Quaelibet summa a {min} ad {max}.",
  "give.fee.label": "Adde {fee}, ut Via Fidei totos {gift} tuos accipiat",
  "give.fee.labelPending": "Adde pretium chartae, ut Via Fidei donum tuum integrum accipiat",
  "give.fee.notice":
    "Pretia chartae tractandae dono tuo sponte adduntur, ut Via Fidei summam integram accipiat.",
  "give.fee.remove": "Aufer",
  "give.total": "Summa tota: {total}",
  "give.email.label": "Inscriptio electronica pro apocha (ad libitum)",
  "give.email.hint": "Stripe apocham ad hanc inscriptionem mittit. Via Fidei eam non servat.",
  "give.wallets.label": "Apple Pay vel Google Pay",
  "give.card.heading": "Vel charta solve",
  "give.submit": "Dona {total}",
  "give.processing": "Donum tuum tractatur…",
  "give.loading": "Forma solutionis tuta oneratur…",
  "give.recipient": "Via Fidei ab Averentium LLC praebetur. Dona a tributis deduci non possunt.",
  "give.secure":
    "Solutiones a Stripe tuto tractantur. Via Fidei numerum chartae tuae numquam videt.",
  "give.needsScript":
    "Ad donandum JavaScript requiritur, quod in hoc navigatro exstinctum est. Accende id, deinde hanc paginam renova.",
  "give.error.amount": "Summam a {min} ad {max} elige.",
  "give.error.email": "Inscriptionem electronicam validam scribe, vel campum vacuum relinque.",
  "give.error.declined": "Solutio tua perfecta non est. Data tua inspice vel alia charta utere.",
  "give.error.retry": "Donum tuum inceptum non est. Iterum conare.",
  "give.error.rate": "Nimis multa dona hinc temptata sunt. Postea iterum conare.",
  "give.error.paused": "Dona paulisper suspensa sunt. Postea iterum conare.",
  "give.error.unavailable": "Nunc donare non licet. Postea iterum conare.",
  "give.error.offline": "Donum tuum mitti non potuit. Conexionem inspice et iterum conare.",
  "give.error.form": "Data solutionis comple.",
  "give.thanks.title": "Gratias tibi",
  "give.thanks.body":
    "Donum tuum {amount} pro Via Fidei acceptum est. Gratias tibi quod missionem nostram adiuvas.",
  "give.thanks.receipt": "Si inscriptionem electronicam dedisti, Stripe apocham tuam illuc mittet.",
  "give.thanks.processing":
    "Donum tuum {amount} tractatur. Si inscriptionem electronicam dedisti, Stripe apocham illuc mittet cum perfectum erit.",
  "give.thanks.unknown":
    "Hoc donum confirmari non potuit. Si pecunia exacta est, apocha per epistulam electronicam veniet; sin minus, iterum conare.",
  "give.thanks.again": "Ad paginam donorum redi",
  "give.thanks.home": "Ad paginam primam i",
};

const tl: Dict = {
  "give.title": "Magbigay",
  "give.metaDescription":
    "Suportahan ang Via Fidei, isang libreng mapagkukunan na pinopondohan lamang ng mga donasyon.",
  "give.heading": "Suportahan ang aming misyon",
  "give.message":
    "Nagpapasalamat kami sa iyong pagnanais na suportahan ang aming misyon. Ang Via Fidei ay isang libreng mapagkukunan para sa lahat, kaya pinopondohan lamang ito ng mga donasyon.",
  "give.amount.legend": "Pumili ng halaga sa dolyar ng US",
  "give.amount.other": "Ibang halaga",
  "give.amount.otherLabel": "Ibang halaga, sa dolyar ng US",
  "give.amount.hint": "Anumang halaga mula {min} hanggang {max}.",
  "give.fee.label": "Magdagdag ng {fee} para matanggap ng Via Fidei ang buo mong {gift}",
  "give.fee.labelPending":
    "Idagdag ang bayad sa card para matanggap ng Via Fidei ang buo mong donasyon",
  "give.fee.notice":
    "Awtomatikong idinaragdag sa iyong donasyon ang bayad sa pagproseso ng card para matanggap ng Via Fidei ang buong halaga.",
  "give.fee.remove": "Alisin",
  "give.total": "Kabuuan: {total}",
  "give.email.label": "Email para sa iyong resibo (opsyonal)",
  "give.email.hint":
    "Ipinapadala ng Stripe ang resibo sa address na ito. Hindi ito itinatago ng Via Fidei.",
  "give.wallets.label": "Apple Pay o Google Pay",
  "give.card.heading": "O magbayad gamit ang card",
  "give.submit": "Magbigay ng {total}",
  "give.processing": "Pinoproseso ang iyong donasyon…",
  "give.loading": "Nilo-load ang ligtas na form ng pagbabayad…",
  "give.recipient":
    "Ang Via Fidei ay ibinibigay ng Averentium LLC. Hindi maibabawas sa buwis ang mga donasyon.",
  "give.secure":
    "Ligtas na pinoproseso ng Stripe ang mga bayad. Hindi kailanman nakikita ng Via Fidei ang numero ng iyong card.",
  "give.needsScript":
    "Kailangan ng JavaScript para makapagbigay, at naka-off ito sa browser na ito. Paki-on ito, saka i-reload ang pahinang ito.",
  "give.error.amount": "Pumili ng halaga mula {min} hanggang {max}.",
  "give.error.email": "Mag-type ng wastong email address, o iwanang walang laman ang field.",
  "give.error.declined":
    "Hindi natuloy ang iyong bayad. Pakisuri ang iyong detalye o gumamit ng ibang card.",
  "give.error.retry": "Hindi nasimulan ang iyong donasyon. Pakisubukang muli.",
  "give.error.rate":
    "Masyadong maraming donasyon na ang sinubukan mula rito. Pakisubukang muli mamaya.",
  "give.error.paused": "Pansamantalang nakahinto ang pagbibigay. Pakisubukang muli mamaya.",
  "give.error.unavailable": "Hindi pa maaaring magbigay ngayon. Pakisubukang muli mamaya.",
  "give.error.offline":
    "Hindi naipadala ang iyong donasyon. Pakisuri ang iyong koneksyon at subukang muli.",
  "give.error.form": "Pakikumpleto ang detalye ng pagbabayad.",
  "give.thanks.title": "Salamat",
  "give.thanks.body":
    "Natanggap na ang iyong donasyong {amount} para sa Via Fidei. Salamat sa pagsuporta sa aming misyon.",
  "give.thanks.receipt":
    "Kung nagbigay ka ng email address, doon ipapadala ng Stripe ang iyong resibo.",
  "give.thanks.processing":
    "Pinoproseso pa ang iyong donasyong {amount}. Kung nagbigay ka ng email address, doon ipapadala ng Stripe ang resibo kapag tapos na.",
  "give.thanks.unknown":
    "Hindi makumpirma ang donasyong ito. Kung nasingil ka, darating ang resibo sa email; kung hindi, pakisubukang muli.",
  "give.thanks.again": "Bumalik sa pahina ng pagbibigay",
  "give.thanks.home": "Pumunta sa home page",
};

const vi: Dict = {
  "give.title": "Dâng cúng",
  "give.metaDescription":
    "Ủng hộ Via Fidei, một nguồn tài liệu miễn phí chỉ được duy trì nhờ tiền dâng cúng.",
  "give.heading": "Ủng hộ sứ mạng của chúng tôi",
  "give.message":
    "Chúng tôi cảm ơn bạn đã nghĩ đến việc ủng hộ sứ mạng của chúng tôi. Via Fidei là nguồn tài liệu miễn phí cho mọi người, vì thế chỉ được duy trì nhờ tiền dâng cúng.",
  "give.amount.legend": "Chọn số tiền bằng đô la Mỹ",
  "give.amount.other": "Số tiền khác",
  "give.amount.otherLabel": "Số tiền khác, bằng đô la Mỹ",
  "give.amount.hint": "Bất kỳ số tiền nào từ {min} đến {max}.",
  "give.fee.label": "Thêm {fee} để Via Fidei nhận đủ {gift} của bạn",
  "give.fee.labelPending": "Thêm phí thẻ để Via Fidei nhận đủ khoản dâng cúng của bạn",
  "give.fee.notice":
    "Phí xử lý thẻ được tự động cộng vào khoản dâng cúng của bạn để Via Fidei nhận đủ số tiền.",
  "give.fee.remove": "Bỏ",
  "give.total": "Tổng cộng: {total}",
  "give.email.label": "Email để nhận biên nhận (không bắt buộc)",
  "give.email.hint": "Stripe gửi biên nhận đến địa chỉ này. Via Fidei không lưu giữ địa chỉ.",
  "give.wallets.label": "Apple Pay hoặc Google Pay",
  "give.card.heading": "Hoặc thanh toán bằng thẻ",
  "give.submit": "Dâng {total}",
  "give.processing": "Đang xử lý khoản dâng cúng của bạn…",
  "give.loading": "Đang tải biểu mẫu thanh toán an toàn…",
  "give.recipient":
    "Via Fidei do Averentium LLC cung cấp. Tiền dâng cúng không được khấu trừ thuế.",
  "give.secure":
    "Các khoản thanh toán được Stripe xử lý an toàn. Via Fidei không bao giờ thấy số thẻ của bạn.",
  "give.needsScript":
    "Để dâng cúng cần có JavaScript, nhưng JavaScript đang tắt trong trình duyệt này. Vui lòng bật lên rồi tải lại trang này.",
  "give.error.amount": "Vui lòng chọn số tiền từ {min} đến {max}.",
  "give.error.email": "Vui lòng nhập email hợp lệ, hoặc để trống ô này.",
  "give.error.declined":
    "Khoản thanh toán của bạn chưa thành công. Vui lòng kiểm tra lại thông tin hoặc dùng thẻ khác.",
  "give.error.retry": "Khoản dâng cúng của bạn chưa được bắt đầu. Vui lòng thử lại.",
  "give.error.rate": "Đã có quá nhiều lần dâng cúng được thử từ đây. Vui lòng thử lại sau.",
  "give.error.paused": "Việc dâng cúng tạm dừng trong ít phút. Vui lòng thử lại sau.",
  "give.error.unavailable": "Hiện chưa thể dâng cúng. Vui lòng thử lại sau.",
  "give.error.offline":
    "Không gửi được khoản dâng cúng của bạn. Vui lòng kiểm tra kết nối và thử lại.",
  "give.error.form": "Vui lòng điền đầy đủ thông tin thanh toán.",
  "give.thanks.title": "Xin cảm ơn",
  "give.thanks.body":
    "Chúng tôi đã nhận khoản dâng cúng {amount} của bạn cho Via Fidei. Cảm ơn bạn đã ủng hộ sứ mạng của chúng tôi.",
  "give.thanks.receipt": "Nếu bạn đã cho địa chỉ email, Stripe sẽ gửi biên nhận đến đó.",
  "give.thanks.processing":
    "Khoản dâng cúng {amount} của bạn đang được xử lý. Nếu bạn đã cho địa chỉ email, Stripe sẽ gửi biên nhận đến đó khi hoàn tất.",
  "give.thanks.unknown":
    "Không xác nhận được khoản dâng cúng này. Nếu bạn đã bị trừ tiền, biên nhận sẽ đến qua email; nếu không, vui lòng thử lại.",
  "give.thanks.again": "Quay lại trang dâng cúng",
  "give.thanks.home": "Về trang chủ",
};

const ko: Dict = {
  "give.title": "후원하기",
  "give.metaDescription": "후원금만으로 운영되는 무료 자료 Via Fidei를 후원해 주세요.",
  "give.heading": "저희 사명을 후원해 주세요",
  "give.message":
    "저희 사명을 후원하는 것을 생각해 주셔서 감사합니다. Via Fidei는 모든 사람을 위한 무료 자료이며, 그래서 오직 후원금으로만 운영됩니다.",
  "give.amount.legend": "미국 달러로 금액을 선택하세요",
  "give.amount.other": "다른 금액",
  "give.amount.otherLabel": "다른 금액(미국 달러)",
  "give.amount.hint": "{min}부터 {max}까지 어떤 금액이든 가능합니다.",
  "give.fee.label": "{fee}을(를) 더해 Via Fidei가 {gift} 전액을 받도록 하기",
  "give.fee.labelPending": "카드 수수료를 더해 Via Fidei가 후원금 전액을 받도록 하기",
  "give.fee.notice": "카드 결제 수수료가 후원금에 자동으로 더해져 Via Fidei가 전액을 받습니다.",
  "give.fee.remove": "빼기",
  "give.total": "합계: {total}",
  "give.email.label": "영수증 받을 이메일(선택)",
  "give.email.hint":
    "Stripe가 이 주소로 영수증을 보냅니다. Via Fidei는 이 주소를 보관하지 않습니다.",
  "give.wallets.label": "Apple Pay 또는 Google Pay",
  "give.card.heading": "또는 카드로 결제",
  "give.submit": "{total} 후원하기",
  "give.processing": "후원을 처리하는 중입니다…",
  "give.loading": "안전한 결제 양식을 불러오는 중입니다…",
  "give.recipient": "Via Fidei는 Averentium LLC가 제공합니다. 후원금은 세금 공제 대상이 아닙니다.",
  "give.secure": "결제는 Stripe가 안전하게 처리합니다. Via Fidei는 카드 번호를 절대 보지 않습니다.",
  "give.needsScript":
    "후원하려면 JavaScript가 필요한데 이 브라우저에서 꺼져 있습니다. JavaScript를 켠 다음 이 페이지를 새로 고치세요.",
  "give.error.amount": "{min}부터 {max}까지의 금액을 선택하세요.",
  "give.error.email": "올바른 이메일 주소를 입력하거나 칸을 비워 두세요.",
  "give.error.declined":
    "결제가 완료되지 않았습니다. 입력한 정보를 확인하거나 다른 카드를 사용하세요.",
  "give.error.retry": "후원이 시작되지 않았습니다. 다시 시도하세요.",
  "give.error.rate": "이곳에서 너무 많은 후원이 시도되었습니다. 나중에 다시 시도하세요.",
  "give.error.paused": "후원이 잠시 중단되었습니다. 나중에 다시 시도하세요.",
  "give.error.unavailable": "지금은 후원할 수 없습니다. 나중에 다시 시도하세요.",
  "give.error.offline": "후원을 보내지 못했습니다. 연결을 확인하고 다시 시도하세요.",
  "give.error.form": "결제 정보를 모두 입력하세요.",
  "give.thanks.title": "감사합니다",
  "give.thanks.body":
    "Via Fidei에 보내 주신 {amount} 후원금을 받았습니다. 저희 사명을 후원해 주셔서 감사합니다.",
  "give.thanks.receipt": "이메일 주소를 입력하셨다면 Stripe가 그 주소로 영수증을 보냅니다.",
  "give.thanks.processing":
    "{amount} 후원을 처리하고 있습니다. 이메일 주소를 입력하셨다면 처리가 끝나는 대로 Stripe가 그 주소로 영수증을 보냅니다.",
  "give.thanks.unknown":
    "이 후원을 확인하지 못했습니다. 결제되었다면 영수증이 이메일로 도착하고, 그렇지 않다면 다시 시도하세요.",
  "give.thanks.again": "후원 페이지로 돌아가기",
  "give.thanks.home": "홈페이지로 가기",
};

const zh: Dict = {
  "give.title": "奉献",
  "give.metaDescription": "支持 Via Fidei：一个仅靠捐款维持的免费资源。",
  "give.heading": "支持我们的使命",
  "give.message":
    "感谢您考虑支持我们的使命。Via Fidei 是为所有人提供的免费资源，因此仅靠捐款维持。",
  "give.amount.legend": "选择金额（美元）",
  "give.amount.other": "其他金额",
  "give.amount.otherLabel": "其他金额（美元）",
  "give.amount.hint": "{min} 至 {max} 之间的任意金额。",
  "give.fee.label": "加付 {fee}，让 Via Fidei 收到您全部的 {gift}",
  "give.fee.labelPending": "加付银行卡手续费，让 Via Fidei 收到您全部的奉献",
  "give.fee.notice": "银行卡手续费会自动加到您的奉献中，让 Via Fidei 收到全部金额。",
  "give.fee.remove": "移除",
  "give.total": "合计：{total}",
  "give.email.label": "用于接收收据的电子邮件（可选）",
  "give.email.hint": "Stripe 会把收据发送到此地址。Via Fidei 不会保存它。",
  "give.wallets.label": "Apple Pay 或 Google Pay",
  "give.card.heading": "或使用银行卡支付",
  "give.submit": "奉献 {total}",
  "give.processing": "正在处理您的奉献…",
  "give.loading": "正在加载安全支付表单…",
  "give.recipient": "Via Fidei 由 Averentium LLC 提供。捐款不可抵税。",
  "give.secure": "付款由 Stripe 安全处理。Via Fidei 从不会看到您的卡号。",
  "give.needsScript":
    "奉献需要 JavaScript，而此浏览器已将其关闭。请开启 JavaScript，然后重新加载此页面。",
  "give.error.amount": "请选择 {min} 至 {max} 之间的金额。",
  "give.error.email": "请输入有效的电子邮件地址，或将此栏留空。",
  "give.error.declined": "您的付款未能完成。请检查您的信息，或改用其他银行卡。",
  "give.error.retry": "您的奉献未能开始。请重试。",
  "give.error.rate": "此处尝试的奉献次数过多。请稍后再试。",
  "give.error.paused": "奉献暂时暂停。请稍后再试。",
  "give.error.unavailable": "目前无法奉献。请稍后再试。",
  "give.error.offline": "您的奉献未能发送。请检查网络连接后重试。",
  "give.error.form": "请填写完整的付款信息。",
  "give.thanks.title": "谢谢您",
  "give.thanks.body": "我们已收到您给 Via Fidei 的 {amount} 奉献。感谢您支持我们的使命。",
  "give.thanks.receipt": "如果您填写了电子邮件地址，Stripe 会把收据发送到那里。",
  "give.thanks.processing":
    "您的 {amount} 奉献正在处理中。如果您填写了电子邮件地址，处理完成后 Stripe 会把收据发送到那里。",
  "give.thanks.unknown": "无法确认这笔奉献。如果您已被扣款，收据会通过电子邮件寄达；否则请重试。",
  "give.thanks.again": "返回奉献页面",
  "give.thanks.home": "前往首页",
};

export const GIVE_DICTIONARIES: Record<Locale, Dict> = {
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
