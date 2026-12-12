import type { Locale } from "../locales";
import type { Dict } from "./types";

/**
 * The words around the day's Mass readings, on their own page and in the liturgical calendar,
 * and the calendar's date field. The names of the days and of the Masses, the citations and
 * the Scripture text itself (the Douay-Rheims) are English for every reader, and marked so.
 *
 * "readings.creditVerses" follows "readings.credit" on the readings' own page.
 */
export const READINGS_STRINGS: Record<Locale, Dict> = {
  en: {
    "calendar.dateField": "Choose a date",
    "readings.daily": "Daily Readings",
    "readings.massReadings": "Mass Readings",
    "readings.colour": "Liturgical color:",
    "readings.lectionary": "Lectionary {number}",
    "readings.noText":
      "The verified text of these readings is not yet available in the public-domain translation used here. The citations are shown below; the full text is available from the source.",
    "readings.credit":
      "Scripture text: the Douay-Rheims (Challoner) translation, in the public domain.",
    "readings.creditVerses":
      "The Lectionary's verse numbering is mapped onto the Douay-Rheims (Vulgate) numbering; where the Lectionary reads only part of a verse, the whole verse is shown.",
    "readings.forTheDay": "Readings for the day:",
    "readings.ownPage": "Open these readings on their own page",
    "readings.failed": "The readings could not be loaded just now.",
  },
  es: {
    "calendar.dateField": "Elegir una fecha",
    "readings.daily": "Lecturas del día",
    "readings.massReadings": "Lecturas de la misa",
    "readings.colour": "Color litúrgico:",
    "readings.lectionary": "Leccionario {number}",
    "readings.noText":
      "El texto verificado de estas lecturas aún no está disponible en la traducción de dominio público que se usa aquí. Abajo se muestran las citas; el texto completo está en la fuente.",
    "readings.credit": "Texto bíblico: la traducción Douay-Rheims (Challoner), de dominio público.",
    "readings.creditVerses":
      "La numeración de versículos del Leccionario se adapta a la de la Douay-Rheims (Vulgata); donde el Leccionario lee solo parte de un versículo, se muestra el versículo entero.",
    "readings.forTheDay": "Lecturas del día:",
    "readings.ownPage": "Abrir estas lecturas en su propia página",
    "readings.failed": "Las lecturas no se han podido cargar en este momento.",
  },
  fr: {
    "calendar.dateField": "Choisir une date",
    "readings.daily": "Lectures du jour",
    "readings.massReadings": "Lectures de la messe",
    "readings.colour": "Couleur liturgique :",
    "readings.lectionary": "Lectionnaire {number}",
    "readings.noText":
      "Le texte vérifié de ces lectures n’est pas encore disponible dans la traduction du domaine public utilisée ici. Les références figurent ci-dessous ; le texte intégral est disponible à la source.",
    "readings.credit":
      "Texte biblique : la traduction Douay-Rheims (Challoner), du domaine public.",
    "readings.creditVerses":
      "La numérotation des versets du Lectionnaire est rapportée à celle de la Douay-Rheims (Vulgate) ; quand le Lectionnaire ne lit qu’une partie d’un verset, le verset entier est affiché.",
    "readings.forTheDay": "Lectures du jour :",
    "readings.ownPage": "Ouvrir ces lectures sur leur propre page",
    "readings.failed": "Les lectures n’ont pas pu être chargées pour le moment.",
  },
  it: {
    "calendar.dateField": "Scegli una data",
    "readings.daily": "Letture del giorno",
    "readings.massReadings": "Letture della Messa",
    "readings.colour": "Colore liturgico:",
    "readings.lectionary": "Lezionario {number}",
    "readings.noText":
      "Il testo verificato di queste letture non è ancora disponibile nella traduzione di pubblico dominio usata qui. Sotto sono indicate le citazioni; il testo completo si trova presso la fonte.",
    "readings.credit":
      "Testo biblico: la traduzione Douay-Rheims (Challoner), di pubblico dominio.",
    "readings.creditVerses":
      "La numerazione dei versetti del Lezionario è riportata a quella della Douay-Rheims (Vulgata); dove il Lezionario legge solo una parte di un versetto, è mostrato il versetto intero.",
    "readings.forTheDay": "Letture del giorno:",
    "readings.ownPage": "Apri queste letture nella loro pagina",
    "readings.failed": "Al momento non è stato possibile caricare le letture.",
  },
  de: {
    "calendar.dateField": "Datum wählen",
    "readings.daily": "Lesungen des Tages",
    "readings.massReadings": "Messlesungen",
    "readings.colour": "Liturgische Farbe:",
    "readings.lectionary": "Lektionar {number}",
    "readings.noText":
      "Der geprüfte Text dieser Lesungen liegt in der hier verwendeten gemeinfreien Übersetzung noch nicht vor. Die Stellenangaben stehen unten; den vollständigen Text finden Sie bei der Quelle.",
    "readings.credit": "Bibeltext: die Douay-Rheims-Übersetzung (Challoner), gemeinfrei.",
    "readings.creditVerses":
      "Die Verszählung des Lektionars ist auf die der Douay-Rheims (Vulgata) übertragen; wo das Lektionar nur einen Teil eines Verses liest, wird der ganze Vers gezeigt.",
    "readings.forTheDay": "Lesungen des Tages:",
    "readings.ownPage": "Diese Lesungen auf ihrer eigenen Seite öffnen",
    "readings.failed": "Die Lesungen konnten gerade nicht geladen werden.",
  },
  pt: {
    "calendar.dateField": "Escolher uma data",
    "readings.daily": "Leituras do dia",
    "readings.massReadings": "Leituras da Missa",
    "readings.colour": "Cor litúrgica:",
    "readings.lectionary": "Lecionário {number}",
    "readings.noText":
      "O texto verificado destas leituras ainda não está disponível na tradução de domínio público usada aqui. As citações aparecem abaixo; o texto completo está disponível na fonte.",
    "readings.credit": "Texto bíblico: a tradução Douay-Rheims (Challoner), de domínio público.",
    "readings.creditVerses":
      "A numeração dos versículos do Lecionário é adaptada à da Douay-Rheims (Vulgata); onde o Lecionário lê apenas parte de um versículo, é mostrado o versículo inteiro.",
    "readings.forTheDay": "Leituras do dia:",
    "readings.ownPage": "Abrir estas leituras em sua própria página",
    "readings.failed": "Não foi possível carregar as leituras agora.",
  },
  pl: {
    "calendar.dateField": "Wybierz datę",
    "readings.daily": "Czytania dnia",
    "readings.massReadings": "Czytania mszalne",
    "readings.colour": "Kolor liturgiczny:",
    "readings.lectionary": "Lekcjonarz {number}",
    "readings.noText":
      "Zweryfikowany tekst tych czytań nie jest jeszcze dostępny w używanym tu przekładzie z domeny publicznej. Poniżej podano sygnatury; pełny tekst jest dostępny u źródła.",
    "readings.credit": "Tekst Pisma: przekład Douay-Rheims (Challoner), w domenie publicznej.",
    "readings.creditVerses":
      "Numeracja wersetów Lekcjonarza jest dopasowana do numeracji Douay-Rheims (Wulgaty); gdy Lekcjonarz podaje tylko część wersetu, pokazany jest cały werset.",
    "readings.forTheDay": "Czytania dnia:",
    "readings.ownPage": "Otwórz te czytania na ich własnej stronie",
    "readings.failed": "Nie udało się teraz wczytać czytań.",
  },
  la: {
    "calendar.dateField": "Diem elige",
    "readings.daily": "Lectiones diei",
    "readings.massReadings": "Lectiones Missae",
    "readings.colour": "Color liturgicus:",
    "readings.lectionary": "Lectionarium {number}",
    "readings.noText":
      "Textus probatus harum lectionum nondum praesto est in versione publici iuris hic adhibita. Loci infra ostenduntur; textus integer apud fontem legi potest.",
    "readings.credit": "Textus Scripturae: versio Douay-Rheims (Challoner), publici iuris.",
    "readings.creditVerses":
      "Numeri versuum Lectionarii ad numeros Douay-Rheims (Vulgatae) accommodantur; ubi Lectionarium partem tantum versus legit, totus versus ostenditur.",
    "readings.forTheDay": "Lectiones diei:",
    "readings.ownPage": "Has lectiones in pagina sua aperi",
    "readings.failed": "Lectiones nunc onerari non potuerunt.",
  },
  tl: {
    "calendar.dateField": "Pumili ng petsa",
    "readings.daily": "Mga pagbasa sa araw na ito",
    "readings.massReadings": "Mga pagbasa sa Misa",
    "readings.colour": "Kulay ng liturhiya:",
    "readings.lectionary": "Leksiyonaryo {number}",
    "readings.noText":
      "Hindi pa makukuha ang napatunayang teksto ng mga pagbasang ito sa salin na nasa pampublikong domain na ginagamit dito. Nasa ibaba ang mga sanggunian; mababasa ang buong teksto sa pinagmulan.",
    "readings.credit":
      "Teksto ng Banal na Kasulatan: ang saling Douay-Rheims (Challoner), nasa pampublikong domain.",
    "readings.creditVerses":
      "Itinugma ang bilang ng mga talata ng Leksiyonaryo sa bilang ng Douay-Rheims (Vulgata); kung bahagi lang ng talata ang binabasa sa Leksiyonaryo, ipinapakita ang buong talata.",
    "readings.forTheDay": "Mga pagbasa sa araw na ito:",
    "readings.ownPage": "Buksan ang mga pagbasang ito sa sarili nilang pahina",
    "readings.failed": "Hindi ma-load ang mga pagbasa sa ngayon.",
  },
  vi: {
    "calendar.dateField": "Chọn ngày",
    "readings.daily": "Bài đọc trong ngày",
    "readings.massReadings": "Bài đọc Thánh lễ",
    "readings.colour": "Màu phụng vụ:",
    "readings.lectionary": "Sách Bài Đọc {number}",
    "readings.noText":
      "Bản văn đã kiểm chứng của các bài đọc này chưa có trong bản dịch thuộc phạm vi công cộng dùng ở đây. Các trích dẫn được ghi bên dưới; toàn văn có tại nguồn.",
    "readings.credit":
      "Bản văn Kinh Thánh: bản dịch Douay-Rheims (Challoner), thuộc phạm vi công cộng.",
    "readings.creditVerses":
      "Số câu của Sách Bài Đọc được đối chiếu với cách đánh số Douay-Rheims (Vulgata); khi Sách Bài Đọc chỉ đọc một phần của câu, toàn bộ câu được hiển thị.",
    "readings.forTheDay": "Bài đọc trong ngày:",
    "readings.ownPage": "Mở các bài đọc này trên trang riêng",
    "readings.failed": "Hiện không tải được các bài đọc.",
  },
  ko: {
    "calendar.dateField": "날짜 선택",
    "readings.daily": "그날의 독서",
    "readings.massReadings": "미사 독서",
    "readings.colour": "전례 색:",
    "readings.lectionary": "독서집 {number}",
    "readings.noText":
      "이 독서들의 검증된 본문은 여기서 사용하는 공유 저작물 번역본에 아직 없습니다. 아래에 성경 구절 위치를 표시합니다. 전문은 출처에서 볼 수 있습니다.",
    "readings.credit": "성경 본문: 공유 저작물인 두에-랭스(챌로너) 번역본.",
    "readings.creditVerses":
      "독서집의 절 번호는 두에-랭스(불가타) 번호에 맞추었으며, 독서집이 한 절의 일부만 읽는 곳에는 그 절 전체를 보여 줍니다.",
    "readings.forTheDay": "그날의 독서:",
    "readings.ownPage": "이 독서들을 별도 페이지에서 열기",
    "readings.failed": "지금은 독서를 불러올 수 없습니다.",
  },
  zh: {
    "calendar.dateField": "选择日期",
    "readings.daily": "当日读经",
    "readings.massReadings": "弥撒读经",
    "readings.colour": "礼仪颜色：",
    "readings.lectionary": "读经集 {number}",
    "readings.noText":
      "这些读经的核实文本尚未在此处使用的公有领域译本中提供。经文出处列于下方；全文可在来源处阅读。",
    "readings.credit": "经文：杜埃-兰斯（查洛纳）译本，属公有领域。",
    "readings.creditVerses":
      "读经集的节号已对应到杜埃-兰斯（武加大）的编号；读经集只读某节的一部分时，此处显示整节经文。",
    "readings.forTheDay": "当日读经：",
    "readings.ownPage": "在单独的页面打开这些读经",
    "readings.failed": "目前无法加载读经。",
  },
};
