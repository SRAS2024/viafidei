/**
 * Translations written by the editors (not the machine) for the sentences the
 * 2026-11-28 corrections changed: the seven sacraments' "Preparation", the optional
 * closing words of the Confession guide's step 5, and Blessed Franciszka Siedliska's
 * new biography and subtitle. Each key is one English unit exactly as the planner cuts
 * it (src/lib/translation/segments.ts); migration 0193 stores each as a finished
 * ContentTranslation row, so no reader is shown the old sentence's translation (its
 * rows are keyed by the old English and are simply no longer asked for) and no new
 * sentence waits for the machine. tests/db/editor-translations-migration.test.ts keeps
 * this file, the knowledge files and the migration in step.
 *
 * A protected span (a saint's own name) is kept exactly as written.
 */

import type { MtLocale } from "../languages";

export type EditorTranslations = Readonly<Record<string, Readonly<Record<MtLocale, string>>>>;

export const EDITOR_TRANSLATIONS_2026_11_28: EditorTranslations = {
  // ---------------------------------------------------------------- Baptism
  "For an infant, the parents contact their parish, before the birth or soon after it: the parish prepares the parents and godparents and sets the date, and the Church asks that a baby be baptized within the first weeks of life.":
    {
      es: "Para un bebé, los padres se ponen en contacto con su parroquia antes del nacimiento o poco después: la parroquia prepara a los padres y a los padrinos y fija la fecha, y la Iglesia pide que el niño sea bautizado en las primeras semanas de vida.",
      fr: "Pour un nourrisson, les parents s'adressent à leur paroisse, avant la naissance ou peu après : la paroisse prépare les parents, le parrain et la marraine et fixe la date, et l'Église demande que l'enfant soit baptisé dans les premières semaines de sa vie.",
      it: "Per un neonato, i genitori si rivolgono alla loro parrocchia, prima della nascita o poco dopo: la parrocchia prepara i genitori e i padrini e fissa la data, e la Chiesa chiede che il bambino sia battezzato entro le prime settimane di vita.",
      de: "Für ein Kind wenden sich die Eltern vor der Geburt oder bald danach an ihre Pfarrei: Die Pfarrei bereitet Eltern und Paten vor und legt den Termin fest, und die Kirche bittet darum, ein Kind in den ersten Wochen nach der Geburt zu taufen.",
      pt: "Para um bebé, os pais contactam a sua paróquia, antes do nascimento ou pouco depois: a paróquia prepara os pais e os padrinhos e marca a data, e a Igreja pede que a criança seja batizada nas primeiras semanas de vida.",
      pl: "W przypadku niemowlęcia rodzice zgłaszają się do swojej parafii przed narodzinami lub wkrótce po nich: parafia przygotowuje rodziców i rodziców chrzestnych oraz wyznacza termin, a Kościół prosi, aby dziecko zostało ochrzczone w pierwszych tygodniach życia.",
      tl: "Para sa isang sanggol, makipag-ugnayan ang mga magulang sa kanilang parokya bago ang pagsilang o di-nagtagal pagkatapos nito: inihahanda ng parokya ang mga magulang at ninong at ninang at itinatakda ang petsa, at hinihiling ng Simbahan na mabinyagan ang sanggol sa mga unang linggo ng kanyang buhay.",
      vi: "Với trẻ sơ sinh, cha mẹ liên hệ với giáo xứ của mình trước khi em bé chào đời hoặc ngay sau đó: giáo xứ chuẩn bị cho cha mẹ và người đỡ đầu và ấn định ngày, và Giáo Hội yêu cầu em bé được rửa tội trong những tuần đầu tiên sau khi sinh.",
      ko: "유아의 경우 부모는 출산 전이나 출산 직후에 본당에 연락합니다. 본당은 부모와 대부모를 준비시키고 날짜를 정하며, 교회는 아기가 태어난 뒤 첫 몇 주 안에 세례를 받도록 요청합니다.",
      zh: "婴儿领洗，父母应在孩子出生前或出生后不久联系所属堂区：堂区会为父母和代父母作准备并定下日期；教会要求婴儿在出生后的最初几周内领受洗礼。",
    },
  "An adult, or a child old enough to be taught, who wishes to be baptized should contact the local parish about the Order of Christian Initiation of Adults (OCIA).":
    {
      es: "Un adulto, o un niño con edad suficiente para recibir catequesis, que desee ser bautizado debe ponerse en contacto con su parroquia local para informarse sobre el Orden de Iniciación Cristiana de Adultos (OICA).",
      fr: "Un adulte, ou un enfant en âge d'être catéchisé, qui souhaite être baptisé s'adresse à sa paroisse au sujet du catéchuménat, selon le Rituel de l'initiation chrétienne des adultes.",
      it: "Un adulto, o un ragazzo in età di catechismo, che desidera essere battezzato si rivolga alla parrocchia del luogo per il percorso del Rito dell'iniziazione cristiana degli adulti (RICA).",
      de: "Ein Erwachsener oder ein Kind im katechesefähigen Alter, das getauft werden möchte, wendet sich an die Pfarrei vor Ort und fragt nach dem Erwachsenenkatechumenat.",
      pt: "Um adulto, ou uma criança já em idade de catequese, que deseje ser batizado deve contactar a paróquia local para se informar sobre o Ritual da Iniciação Cristã de Adultos (RICA).",
      pl: "Dorosły albo dziecko w wieku katechetycznym, które pragnie przyjąć chrzest, powinno zgłosić się do miejscowej parafii i zapytać o katechumenat dorosłych (Obrzędy chrześcijańskiego wtajemniczenia dorosłych).",
      tl: "Ang isang may sapat na gulang, o batang nasa edad na para turuan, na nagnanais magpabinyag ay dapat makipag-ugnayan sa lokal na parokya tungkol sa Order of Christian Initiation of Adults (OCIA).",
      vi: "Người lớn, hoặc trẻ em đã đủ tuổi học giáo lý, muốn được rửa tội nên liên hệ với giáo xứ địa phương về chương trình Khai tâm Kitô giáo cho Người lớn (OCIA).",
      ko: "세례를 받고자 하는 성인이나 교리를 배울 수 있는 나이의 어린이는 가까운 본당에 연락하여 예비 신자 교리(성인 입교 예식)에 대해 문의하십시오.",
      zh: "成年人或已到能接受教导年龄的儿童，如愿领洗，应联系当地堂区，询问成人入门圣事礼典（慕道班）的安排。",
    },
  "In the Eastern Catholic Churches, infants as well are given Chrismation together with Baptism, and Holy Communion with them or as soon as each Church's own law provides.":
    {
      es: "En las Iglesias católicas orientales, también a los niños pequeños se les da la Crismación junto con el Bautismo, y la Sagrada Comunión con ellos o en cuanto lo disponga el derecho propio de cada Iglesia.",
      fr: "Dans les Églises catholiques orientales, les nourrissons aussi reçoivent la chrismation avec le baptême, et la sainte communion en même temps ou dès que le prévoit le droit propre de chaque Église.",
      it: "Nelle Chiese cattoliche orientali anche i bambini ricevono la Crismazione insieme al Battesimo, e la Santa Comunione con essi o non appena lo prevede il diritto proprio di ciascuna Chiesa.",
      de: "In den katholischen Ostkirchen empfangen auch Kinder die Myronsalbung zusammen mit der Taufe und die heilige Kommunion zugleich oder sobald es das eigene Recht der jeweiligen Kirche vorsieht.",
      pt: "Nas Igrejas católicas orientais, também as crianças recebem a Crismação juntamente com o Batismo, e a Sagrada Comunhão com eles ou logo que o direito próprio de cada Igreja o preveja.",
      pl: "W katolickich Kościołach wschodnich także niemowlęta otrzymują chryzmację (bierzmowanie) razem z chrztem, a Komunię Świętą wraz z nimi albo tak szybko, jak przewiduje to prawo własne każdego Kościoła.",
      tl: "Sa mga Simbahang Katoliko sa Silangan, pati ang mga sanggol ay binibigyan ng Krismasyon kasabay ng Binyag, at ng Banal na Komunyon kasabay nito o sa lalong madaling panahong itinatakda ng sariling batas ng bawat Simbahan.",
      vi: "Trong các Giáo Hội Công giáo Đông phương, cả trẻ sơ sinh cũng được lãnh nhận phép Thêm Sức (xức dầu Thánh) cùng với phép Rửa, và được Rước Lễ cùng lúc hoặc sớm nhất theo luật riêng của mỗi Giáo Hội.",
      ko: "동방 가톨릭 교회에서는 유아도 세례와 함께 견진(성유 도유)을 받으며, 성체는 세례와 함께 또는 각 교회의 고유법이 정하는 대로 되도록 빨리 받습니다.",
      zh: "在东方天主教会中，婴儿也在领洗的同时领受傅油礼（坚振），并同时或按各自治教会本身法律的规定尽早领受圣体。",
    },
  // ---------------------------------------------------------------- Confirmation
  "Catholics baptized as infants are prepared for Confirmation by their parish, at the age their diocese sets: ask at your parish.":
    {
      es: "Los católicos bautizados de niños se preparan para la Confirmación en su parroquia, a la edad que fija su diócesis: pregunte en su parroquia.",
      fr: "Les catholiques baptisés petits enfants sont préparés à la confirmation par leur paroisse, à l'âge fixé par leur diocèse : renseignez-vous auprès de votre paroisse.",
      it: "I cattolici battezzati da bambini vengono preparati alla Cresima dalla loro parrocchia, all'età stabilita dalla diocesi: chiedete nella vostra parrocchia.",
      de: "Katholiken, die als Kinder getauft wurden, bereitet ihre Pfarrei in dem Alter, das ihr Bistum festlegt, auf die Firmung vor: Fragen Sie in Ihrer Pfarrei nach.",
      pt: "Os católicos batizados em criança são preparados para o Crisma pela sua paróquia, na idade que a sua diocese estabelece: pergunte na sua paróquia.",
      pl: "Katolików ochrzczonych jako niemowlęta przygotowuje do bierzmowania ich parafia, w wieku ustalonym przez diecezję: proszę zapytać w swojej parafii.",
      tl: "Ang mga Katolikong nabinyagan noong sanggol ay inihahanda ng kanilang parokya para sa Kumpil, sa edad na itinakda ng kanilang diyosesis: magtanong sa inyong parokya.",
      vi: "Người Công giáo đã được rửa tội từ khi còn nhỏ được giáo xứ chuẩn bị lãnh nhận phép Thêm Sức ở độ tuổi do giáo phận ấn định: hãy hỏi tại giáo xứ của bạn.",
      ko: "유아 때 세례를 받은 가톨릭 신자는 교구가 정한 나이에 본당에서 견진을 준비합니다. 본당에 문의하십시오.",
      zh: "婴儿时领洗的天主教徒，由所属堂区在教区规定的年龄为他们准备坚振圣事：请向您的堂区询问。",
    },
  "A baptized adult who was never confirmed also asks at the parish, which prepares adults for it.":
    {
      es: "Un adulto bautizado que nunca recibió la Confirmación también pregunta en la parroquia, que prepara a los adultos para recibirla.",
      fr: "Un adulte baptisé qui n'a jamais été confirmé s'adresse lui aussi à la paroisse, qui prépare les adultes à ce sacrement.",
      it: "Anche un adulto battezzato che non ha mai ricevuto la Cresima chiede in parrocchia, che prepara gli adulti a riceverla.",
      de: "Auch ein getaufter Erwachsener, der nie gefirmt wurde, fragt in der Pfarrei nach; sie bereitet Erwachsene darauf vor.",
      pt: "Um adulto batizado que nunca foi crismado pergunta também na paróquia, que prepara os adultos para o receber.",
      pl: "Ochrzczony dorosły, który nigdy nie przyjął bierzmowania, także zgłasza się do parafii, która przygotowuje do niego dorosłych.",
      tl: "Ang isang binyagang may sapat na gulang na hindi pa nakukumpilan ay nagtatanong din sa parokya, na naghahanda sa mga may sapat na gulang para rito.",
      vi: "Người lớn đã được rửa tội nhưng chưa bao giờ lãnh nhận phép Thêm Sức cũng hỏi tại giáo xứ, nơi chuẩn bị cho người lớn lãnh nhận bí tích này.",
      ko: "세례는 받았으나 견진을 받지 않은 성인도 본당에 문의하면, 본당이 성인을 위한 견진 준비를 마련해 줍니다.",
      zh: "已领洗却从未领受坚振的成年人，也可向堂区询问，堂区会为成年人作准备。",
    },
  "An adult who is not yet baptized is baptized and confirmed at the end of the Order of Christian Initiation of Adults (OCIA): contact your local parish.":
    {
      es: "Un adulto que aún no está bautizado recibe el Bautismo y la Confirmación al final del Orden de Iniciación Cristiana de Adultos (OICA): póngase en contacto con su parroquia local.",
      fr: "Un adulte qui n'est pas encore baptisé reçoit le baptême et la confirmation au terme du catéchuménat, selon le Rituel de l'initiation chrétienne des adultes : adressez-vous à votre paroisse.",
      it: "Un adulto non ancora battezzato riceve il Battesimo e la Cresima al termine del percorso del Rito dell'iniziazione cristiana degli adulti (RICA): rivolgetevi alla parrocchia del luogo.",
      de: "Ein Erwachsener, der noch nicht getauft ist, wird am Ende des Erwachsenenkatechumenats getauft und gefirmt: Wenden Sie sich an Ihre Pfarrei vor Ort.",
      pt: "Um adulto ainda não batizado recebe o Batismo e o Crisma no final do Ritual da Iniciação Cristã de Adultos (RICA): contacte a sua paróquia local.",
      pl: "Dorosły, który nie jest jeszcze ochrzczony, przyjmuje chrzest i bierzmowanie na zakończenie katechumenatu dorosłych: proszę zgłosić się do miejscowej parafii.",
      tl: "Ang isang may sapat na gulang na hindi pa nabibinyagan ay binibinyagan at kinukumpilan sa pagtatapos ng Order of Christian Initiation of Adults (OCIA): makipag-ugnayan sa inyong lokal na parokya.",
      vi: "Người lớn chưa được rửa tội sẽ lãnh nhận phép Rửa và phép Thêm Sức khi kết thúc chương trình Khai tâm Kitô giáo cho Người lớn (OCIA): hãy liên hệ với giáo xứ địa phương.",
      ko: "아직 세례를 받지 않은 성인은 예비 신자 교리(성인 입교 예식)를 마치면서 세례와 견진을 받습니다. 가까운 본당에 연락하십시오.",
      zh: "尚未领洗的成年人，在完成成人入门圣事礼典（慕道班）时领受洗礼和坚振：请联系当地堂区。",
    },
  "In the Eastern Catholic Churches, Chrismation (Confirmation) is given together with Baptism, so there is no separate preparation.":
    {
      es: "En las Iglesias católicas orientales, la Crismación (Confirmación) se da junto con el Bautismo, por lo que no hay una preparación aparte.",
      fr: "Dans les Églises catholiques orientales, la chrismation (confirmation) est donnée avec le baptême ; il n'y a donc pas de préparation distincte.",
      it: "Nelle Chiese cattoliche orientali la Crismazione (Cresima) viene data insieme al Battesimo, perciò non c'è una preparazione a parte.",
      de: "In den katholischen Ostkirchen wird die Myronsalbung (Firmung) zusammen mit der Taufe gespendet; eine eigene Vorbereitung gibt es daher nicht.",
      pt: "Nas Igrejas católicas orientais, a Crismação (Confirmação) é dada juntamente com o Batismo, pelo que não há uma preparação à parte.",
      pl: "W katolickich Kościołach wschodnich chryzmacja (bierzmowanie) udzielana jest razem z chrztem, dlatego nie ma osobnego przygotowania.",
      tl: "Sa mga Simbahang Katoliko sa Silangan, ang Krismasyon (Kumpil) ay ibinibigay kasabay ng Binyag, kaya walang hiwalay na paghahanda.",
      vi: "Trong các Giáo Hội Công giáo Đông phương, phép Thêm Sức (xức dầu Thánh) được ban cùng với phép Rửa, nên không có chương trình chuẩn bị riêng.",
      ko: "동방 가톨릭 교회에서는 견진(성유 도유)을 세례와 함께 주므로 따로 준비하는 과정이 없습니다.",
      zh: "在东方天主教会中，傅油礼（坚振）与洗礼一同施行，因此没有单独的准备。",
    },
  // ---------------------------------------------------------------- Eucharist
  "Children who have reached the age of reason are prepared by their parish for First Holy Communion, and make their first Confession before it: parents ask at the parish.":
    {
      es: "Los niños que han llegado al uso de razón se preparan en su parroquia para la Primera Comunión y hacen antes su primera Confesión: los padres preguntan en la parroquia.",
      fr: "Les enfants parvenus à l'âge de raison sont préparés par leur paroisse à la première communion et font auparavant leur première confession : les parents se renseignent auprès de la paroisse.",
      it: "I bambini giunti all'età della ragione vengono preparati dalla parrocchia alla Prima Comunione e prima di essa fanno la prima Confessione: i genitori chiedono in parrocchia.",
      de: "Kinder, die das Vernunftalter erreicht haben, bereitet ihre Pfarrei auf die Erstkommunion vor; zuvor empfangen sie die Erstbeichte. Die Eltern fragen in der Pfarrei nach.",
      pt: "As crianças que chegaram ao uso da razão são preparadas pela sua paróquia para a Primeira Comunhão e fazem antes a sua primeira Confissão: os pais perguntam na paróquia.",
      pl: "Dzieci, które osiągnęły wiek używania rozumu, przygotowuje do Pierwszej Komunii Świętej ich parafia, a przed nią przystępują do pierwszej spowiedzi: rodzice pytają w parafii.",
      tl: "Ang mga batang nasa edad na ng pag-unawa ay inihahanda ng kanilang parokya para sa Unang Komunyon, at nagkukumpisal muna sila sa unang pagkakataon bago ito: magtanong ang mga magulang sa parokya.",
      vi: "Trẻ em đã đến tuổi khôn được giáo xứ chuẩn bị Rước Lễ Lần Đầu và xưng tội lần đầu trước đó: cha mẹ hãy hỏi tại giáo xứ.",
      ko: "분별력을 갖출 나이가 된 어린이는 본당에서 첫영성체를 준비하며, 그에 앞서 첫고해를 합니다. 부모는 본당에 문의하십시오.",
      zh: "已达明辨年龄的儿童，由所属堂区准备首次领圣体，并在此之前首次办告解：父母可向堂区询问。",
    },
  "An adult who is not yet Catholic receives First Communion at the end of the Order of Christian Initiation of Adults (OCIA): contact your local parish.":
    {
      es: "Un adulto que aún no es católico recibe la Primera Comunión al final del Orden de Iniciación Cristiana de Adultos (OICA): póngase en contacto con su parroquia local.",
      fr: "Un adulte qui n'est pas encore catholique reçoit la première communion au terme du catéchuménat, selon le Rituel de l'initiation chrétienne des adultes : adressez-vous à votre paroisse.",
      it: "Un adulto che non è ancora cattolico riceve la Prima Comunione al termine del percorso del Rito dell'iniziazione cristiana degli adulti (RICA): rivolgetevi alla parrocchia del luogo.",
      de: "Ein Erwachsener, der noch nicht katholisch ist, empfängt die Erstkommunion am Ende des Erwachsenenkatechumenats: Wenden Sie sich an Ihre Pfarrei vor Ort.",
      pt: "Um adulto que ainda não é católico recebe a Primeira Comunhão no final do Ritual da Iniciação Cristã de Adultos (RICA): contacte a sua paróquia local.",
      pl: "Dorosły, który nie jest jeszcze katolikiem, przyjmuje Pierwszą Komunię Świętą na zakończenie katechumenatu dorosłych: proszę zgłosić się do miejscowej parafii.",
      tl: "Ang isang may sapat na gulang na hindi pa Katoliko ay tumatanggap ng Unang Komunyon sa pagtatapos ng Order of Christian Initiation of Adults (OCIA): makipag-ugnayan sa inyong lokal na parokya.",
      vi: "Người lớn chưa phải là người Công giáo sẽ Rước Lễ Lần Đầu khi kết thúc chương trình Khai tâm Kitô giáo cho Người lớn (OCIA): hãy liên hệ với giáo xứ địa phương.",
      ko: "아직 가톨릭 신자가 아닌 성인은 예비 신자 교리(성인 입교 예식)를 마치면서 첫영성체를 합니다. 가까운 본당에 연락하십시오.",
      zh: "尚未成为天主教徒的成年人，在完成成人入门圣事礼典（慕道班）时首次领圣体：请联系当地堂区。",
    },
  "In the Eastern Catholic Churches, Holy Communion is given with Baptism and Chrismation, as each Church's own law provides.":
    {
      es: "En las Iglesias católicas orientales, la Sagrada Comunión se da con el Bautismo y la Crismación, según lo dispone el derecho propio de cada Iglesia.",
      fr: "Dans les Églises catholiques orientales, la sainte communion est donnée avec le baptême et la chrismation, selon ce que prévoit le droit propre de chaque Église.",
      it: "Nelle Chiese cattoliche orientali la Santa Comunione viene data con il Battesimo e la Crismazione, secondo quanto prevede il diritto proprio di ciascuna Chiesa.",
      de: "In den katholischen Ostkirchen wird die heilige Kommunion mit der Taufe und der Myronsalbung gespendet, wie es das eigene Recht der jeweiligen Kirche vorsieht.",
      pt: "Nas Igrejas católicas orientais, a Sagrada Comunhão é dada com o Batismo e a Crismação, conforme o direito próprio de cada Igreja.",
      pl: "W katolickich Kościołach wschodnich Komunii Świętej udziela się wraz z chrztem i chryzmacją, zgodnie z prawem własnym każdego Kościoła.",
      tl: "Sa mga Simbahang Katoliko sa Silangan, ang Banal na Komunyon ay ibinibigay kasabay ng Binyag at Krismasyon, ayon sa itinatakda ng sariling batas ng bawat Simbahan.",
      vi: "Trong các Giáo Hội Công giáo Đông phương, Mình Thánh Chúa được trao cùng với phép Rửa và phép Thêm Sức, theo luật riêng của mỗi Giáo Hội.",
      ko: "동방 가톨릭 교회에서는 각 교회의 고유법에 따라 세례와 견진(성유 도유)과 함께 성체를 줍니다.",
      zh: "在东方天主教会中，圣体按各自治教会本身法律的规定，与洗礼和傅油礼一同施予。",
    },
  // ---------------------------------------------------------------- Reconciliation
  "No appointment or course is needed.": {
    es: "No hace falta cita ni curso.",
    fr: "Il n'y a ni rendez-vous ni préparation à suivre.",
    it: "Non servono appuntamenti né corsi.",
    de: "Weder ein Termin noch ein Kurs ist nötig.",
    pt: "Não é preciso marcação nem curso.",
    pl: "Nie trzeba się umawiać ani uczestniczyć w kursie.",
    tl: "Hindi kailangan ng appointment o kurso.",
    vi: "Không cần hẹn trước hay theo khóa học nào.",
    ko: "따로 예약하거나 교육을 받을 필요는 없습니다.",
    zh: "无需预约，也无需参加课程。",
  },
  "Examine your conscience and go to confession at the times your parish lists, or ask a priest to hear your confession; you are free to confess to any priest who has the faculty to hear confessions, even one of another rite.":
    {
      es: "Haga examen de conciencia y acuda a confesarse en los horarios que indica su parroquia, o pida a un sacerdote que le escuche en confesión; usted es libre de confesarse con cualquier sacerdote que tenga la facultad de oír confesiones, incluso de otro rito.",
      fr: "Examinez votre conscience et allez vous confesser aux heures indiquées par votre paroisse, ou demandez à un prêtre de vous entendre en confession ; vous êtes libre de vous confesser à tout prêtre qui a la faculté d'entendre les confessions, même d'un autre rite.",
      it: "Fate l'esame di coscienza e andate a confessarvi negli orari indicati dalla parrocchia, oppure chiedete a un sacerdote di ascoltare la vostra confessione; siete liberi di confessarvi da qualunque sacerdote che abbia la facoltà di ascoltare le confessioni, anche di un altro rito.",
      de: "Erforschen Sie Ihr Gewissen und gehen Sie zu den Zeiten zur Beichte, die Ihre Pfarrei angibt, oder bitten Sie einen Priester, Ihnen die Beichte abzunehmen; Sie dürfen bei jedem Priester beichten, der die Befugnis zum Beichthören hat, auch bei einem eines anderen Ritus.",
      pt: "Faça o exame de consciência e vá confessar-se nos horários que a sua paróquia indica, ou peça a um sacerdote que ouça a sua confissão; é livre de se confessar a qualquer sacerdote que tenha a faculdade de ouvir confissões, mesmo de outro rito.",
      pl: "Zrób rachunek sumienia i przystąp do spowiedzi w godzinach podanych przez parafię albo poproś kapłana o wysłuchanie spowiedzi; możesz się wyspowiadać u każdego kapłana, który ma upoważnienie do słuchania spowiedzi, także obrządku innego niż twój.",
      tl: "Suriin ang inyong budhi at magkumpisal sa mga oras na nakalista ng inyong parokya, o hilingin sa isang pari na pakinggan ang inyong kumpisal; malaya kayong magkumpisal sa sinumang paring may pahintulot na makinig ng kumpisal, kahit mula sa ibang rito.",
      vi: "Hãy xét mình và đi xưng tội vào những giờ giáo xứ đã thông báo, hoặc xin một linh mục giải tội cho bạn; bạn được tự do xưng tội với bất cứ linh mục nào có năng quyền giải tội, kể cả linh mục thuộc nghi lễ khác.",
      ko: "양심 성찰을 한 뒤 본당이 알린 시간에 고해성사를 보거나 사제에게 고해성사를 청하십시오. 고해성사를 집전할 권한이 있는 사제라면, 다른 예법의 사제에게도 자유롭게 고해할 수 있습니다.",
      zh: "请省察良心，在堂区公布的时间去办告解，或请一位神父听您的告解；您可以自由地向任何有听告解权的神父告解，即使他属于另一礼仪。",
    },
  "Children make their first Confession before First Holy Communion, prepared by their parish.": {
    es: "Los niños hacen su primera Confesión antes de la Primera Comunión, preparados por su parroquia.",
    fr: "Les enfants font leur première confession avant leur première communion, préparés par leur paroisse.",
    it: "I bambini fanno la prima Confessione prima della Prima Comunione, preparati dalla loro parrocchia.",
    de: "Kinder empfangen die Erstbeichte vor der Erstkommunion; ihre Pfarrei bereitet sie darauf vor.",
    pt: "As crianças fazem a primeira Confissão antes da Primeira Comunhão, preparadas pela sua paróquia.",
    pl: "Dzieci przystępują do pierwszej spowiedzi przed Pierwszą Komunią Świętą, przygotowane przez swoją parafię.",
    tl: "Nagkukumpisal ang mga bata sa unang pagkakataon bago ang Unang Komunyon, na inihahanda ng kanilang parokya.",
    vi: "Trẻ em xưng tội lần đầu trước khi Rước Lễ Lần Đầu, được giáo xứ chuẩn bị.",
    ko: "어린이는 본당의 준비를 받아 첫영성체 전에 첫고해를 합니다.",
    zh: "儿童在首次领圣体之前首次办告解，由所属堂区为他们作准备。",
  },
  // ---------------------------------------------------------------- Anointing of the Sick
  "Ask a parish priest: call your parish, or in a hospital or care home ask for the Catholic chaplain.":
    {
      es: "Pida a un sacerdote de la parroquia: llame a su parroquia o, en un hospital o una residencia, pregunte por el capellán católico.",
      fr: "Demandez un prêtre de la paroisse : appelez votre paroisse ou, à l'hôpital ou en maison de retraite, demandez l'aumônier catholique.",
      it: "Chiedete a un sacerdote della parrocchia: telefonate alla vostra parrocchia oppure, in ospedale o in una casa di riposo, chiedete del cappellano cattolico.",
      de: "Bitten Sie einen Priester der Pfarrei: Rufen Sie in Ihrer Pfarrei an, oder fragen Sie im Krankenhaus oder Pflegeheim nach dem katholischen Seelsorger.",
      pt: "Peça a um sacerdote da paróquia: telefone para a sua paróquia ou, num hospital ou lar, peça o capelão católico.",
      pl: "Poproś kapłana z parafii: zadzwoń do swojej parafii, a w szpitalu lub domu opieki poproś o kapelana katolickiego.",
      tl: "Humingi sa isang pari ng parokya: tawagan ang inyong parokya, o sa ospital o tahanan ng matatanda ay hanapin ang Katolikong kapelyan.",
      vi: "Hãy xin một linh mục của giáo xứ: gọi điện cho giáo xứ của bạn, hoặc ở bệnh viện hay viện dưỡng lão thì xin gặp cha tuyên úy Công giáo.",
      ko: "본당 사제에게 청하십시오. 본당에 전화하거나, 병원이나 요양원에서는 가톨릭 원목 사제를 찾으십시오.",
      zh: "请找堂区神父：致电您的堂区；如在医院或护理院，可请求天主教神职人员（院牧）前来。",
    },
  "Ask in good time: when a serious illness begins, before a serious operation, or when the frailty of old age grows; the sacrament may be received again if the illness worsens.":
    {
      es: "Pídalo a tiempo: cuando comienza una enfermedad grave, antes de una operación importante o cuando aumenta la debilidad de la vejez; el sacramento puede recibirse de nuevo si la enfermedad se agrava.",
      fr: "Demandez-le à temps : au début d'une maladie grave, avant une opération importante ou quand la faiblesse de l'âge s'accentue ; le sacrement peut être reçu à nouveau si la maladie s'aggrave.",
      it: "Chiedetelo per tempo: quando inizia una malattia grave, prima di un intervento chirurgico importante o quando cresce la debolezza della vecchiaia; il sacramento può essere ricevuto di nuovo se la malattia si aggrava.",
      de: "Bitten Sie rechtzeitig darum: wenn eine schwere Krankheit beginnt, vor einer schweren Operation oder wenn die Altersschwäche zunimmt; verschlimmert sich die Krankheit, kann das Sakrament erneut empfangen werden.",
      pt: "Peça-o a tempo: quando começa uma doença grave, antes de uma operação séria ou quando a fragilidade da velhice aumenta; o sacramento pode ser recebido de novo se a doença se agravar.",
      pl: "Poproś o nie w porę: gdy zaczyna się ciężka choroba, przed poważną operacją albo gdy narasta starcza słabość; sakrament można przyjąć ponownie, jeśli choroba się pogłębi.",
      tl: "Humingi nang maaga: kapag nagsisimula ang malubhang sakit, bago ang malaking operasyon, o kapag lumalala ang kahinaan ng katandaan; maaaring tanggapin muli ang sakramento kung lumala ang sakit.",
      vi: "Hãy xin kịp thời: khi bắt đầu bệnh nặng, trước một cuộc phẫu thuật quan trọng, hoặc khi tuổi già ngày càng yếu sức; bí tích có thể được lãnh nhận lại nếu bệnh trở nặng hơn.",
      ko: "때를 놓치지 말고 청하십시오. 중병이 시작될 때, 큰 수술을 앞두었을 때, 노쇠가 심해질 때 청할 수 있으며, 병이 더 깊어지면 다시 받을 수 있습니다.",
      zh: "请及时请求：在重病开始时、在重大手术之前，或年老体衰加重时；如病情加重，可以再次领受这件圣事。",
    },
  "In danger of death, call any Catholic priest at once: every priest can anoint.": {
    es: "En peligro de muerte, llame enseguida a cualquier sacerdote católico: todo sacerdote puede administrar la unción.",
    fr: "En danger de mort, appelez aussitôt n'importe quel prêtre catholique : tout prêtre peut donner l'onction.",
    it: "In pericolo di morte, chiamate subito qualsiasi sacerdote cattolico: ogni sacerdote può amministrare l'unzione.",
    de: "In Todesgefahr rufen Sie sofort irgendeinen katholischen Priester: Jeder Priester kann die Krankensalbung spenden.",
    pt: "Em perigo de morte, chame imediatamente qualquer sacerdote católico: todo o sacerdote pode administrar a unção.",
    pl: "W niebezpieczeństwie śmierci natychmiast wezwij jakiegokolwiek kapłana katolickiego: każdy kapłan może udzielić namaszczenia.",
    tl: "Kapag nasa panganib ng kamatayan, tumawag agad ng sinumang paring Katoliko: bawat pari ay maaaring magpahid ng langis.",
    vi: "Khi có nguy cơ tử vong, hãy gọi ngay bất cứ linh mục Công giáo nào: mọi linh mục đều có thể ban bí tích Xức Dầu.",
    ko: "죽을 위험에 처했을 때에는 곧바로 어느 가톨릭 사제든 부르십시오. 모든 사제가 병자성사를 줄 수 있습니다.",
    zh: "在死亡危险中，请立即请任何一位天主教神父前来：每一位神父都可以施行傅油圣事。",
  },
  // ---------------------------------------------------------------- Holy Orders
  "A man who thinks he may be called to the priesthood or the permanent diaconate speaks with his pastor and contacts the diocesan vocation director (for the permanent diaconate, the diocese's diaconate office).":
    {
      es: "Un hombre que piensa que puede estar llamado al sacerdocio o al diaconado permanente habla con su párroco y se pone en contacto con el director diocesano de vocaciones (para el diaconado permanente, con la oficina diocesana del diaconado).",
      fr: "Un homme qui pense être appelé au sacerdoce ou au diaconat permanent en parle à son curé et prend contact avec le responsable diocésain des vocations (pour le diaconat permanent, avec le service diocésain du diaconat).",
      it: "Un uomo che pensa di essere chiamato al sacerdozio o al diaconato permanente ne parla con il suo parroco e contatta il responsabile diocesano delle vocazioni (per il diaconato permanente, l'ufficio diocesano per il diaconato).",
      de: "Ein Mann, der meint, zum Priestertum oder zum Ständigen Diakonat berufen zu sein, spricht mit seinem Pfarrer und wendet sich an den Verantwortlichen für Berufungen in seinem Bistum (für den Ständigen Diakonat an die diözesane Stelle für den Diakonat).",
      pt: "Um homem que pensa poder ser chamado ao sacerdócio ou ao diaconado permanente fala com o seu pároco e contacta o responsável diocesano pelas vocações (para o diaconado permanente, o serviço diocesano do diaconado).",
      pl: "Mężczyzna, który myśli, że może być powołany do kapłaństwa lub do diakonatu stałego, rozmawia ze swoim proboszczem i kontaktuje się z diecezjalnym duszpasterzem powołań (w sprawie diakonatu stałego z diecezjalnym ośrodkiem formacji diakonów).",
      tl: "Ang lalaking nag-iisip na maaaring tinatawag siya sa pagkapari o sa permanenteng diyakonado ay nakikipag-usap sa kanyang kura paroko at nakikipag-ugnayan sa direktor ng bokasyon ng diyosesis (para sa permanenteng diyakonado, sa tanggapan ng diyakonado ng diyosesis).",
      vi: "Người nam nghĩ rằng mình có thể được gọi làm linh mục hoặc phó tế vĩnh viễn hãy nói chuyện với cha xứ và liên hệ với cha phụ trách ơn gọi của giáo phận (với phó tế vĩnh viễn, liên hệ văn phòng phó tế của giáo phận).",
      ko: "사제직이나 종신 부제직으로 부르심을 받았다고 생각하는 남성은 본당 신부와 상의하고 교구 성소 담당 신부에게 연락합니다(종신 부제직은 교구 종신 부제 담당 부서에 연락합니다).",
      zh: "认为自己可能蒙召做神父或终身执事的男子，应与本堂神父交谈，并联系教区圣召负责人（终身执事则联系教区终身执事办公室）。",
    },
  "A man drawn to a religious order or institute speaks with that community's vocation director.": {
    es: "Un hombre que se siente atraído por una orden o instituto religioso habla con el director de vocaciones de esa comunidad.",
    fr: "Un homme attiré par un ordre ou un institut religieux s'adresse au responsable des vocations de cette communauté.",
    it: "Un uomo attratto da un ordine o da un istituto religioso parla con il responsabile delle vocazioni di quella comunità.",
    de: "Ein Mann, den ein Orden oder ein Institut des geweihten Lebens anzieht, spricht mit dem Berufungsbeauftragten dieser Gemeinschaft.",
    pt: "Um homem atraído por uma ordem ou instituto religioso fala com o responsável pelas vocações dessa comunidade.",
    pl: "Mężczyzna, którego pociąga zakon lub instytut zakonny, rozmawia z odpowiedzialnym za powołania w tej wspólnocie.",
    tl: "Ang lalaking naaakit sa isang relihiyosong orden o instituto ay nakikipag-usap sa direktor ng bokasyon ng komunidad na iyon.",
    vi: "Người nam cảm thấy được thu hút đến một dòng tu hay tu hội hãy nói chuyện với người phụ trách ơn gọi của cộng đoàn đó.",
    ko: "수도회나 봉헌 생활회에 마음이 끌리는 남성은 그 공동체의 성소 담당자와 상의합니다.",
    zh: "被某个修会或修道团体吸引的男子，应与该团体的圣召负责人交谈。",
  },
  "Discernment and formation take several years and are guided by the bishop or the religious superior.":
    {
      es: "El discernimiento y la formación duran varios años y los guía el obispo o el superior religioso.",
      fr: "Le discernement et la formation durent plusieurs années et sont conduits par l'évêque ou le supérieur religieux.",
      it: "Il discernimento e la formazione durano diversi anni e sono guidati dal vescovo o dal superiore religioso.",
      de: "Unterscheidung und Ausbildung dauern mehrere Jahre und werden vom Bischof oder vom Ordensoberen geleitet.",
      pt: "O discernimento e a formação duram vários anos e são orientados pelo bispo ou pelo superior religioso.",
      pl: "Rozeznawanie i formacja trwają kilka lat i kieruje nimi biskup albo przełożony zakonny.",
      tl: "Ang pagkilatis at paghubog ay tumatagal nang ilang taon at ginagabayan ng obispo o ng relihiyosong superyor.",
      vi: "Việc phân định và đào tạo kéo dài nhiều năm, dưới sự hướng dẫn của giám mục hoặc bề trên dòng.",
      ko: "식별과 양성은 여러 해가 걸리며, 주교나 수도회 장상이 이끌어 줍니다.",
      zh: "分辨和培育需要数年时间，由主教或修会长上指导。",
    },
  // ---------------------------------------------------------------- Matrimony
  "Contact the parish's marriage preparation staff, or the priest or deacon who prepares couples, well in advance and before you set a date: many dioceses ask for at least six months.":
    {
      es: "Póngase en contacto con el equipo de preparación matrimonial de la parroquia, o con el sacerdote o diácono que prepara a las parejas, con mucha antelación y antes de fijar una fecha: muchas diócesis piden al menos seis meses.",
      fr: "Prenez contact avec l'équipe de préparation au mariage de la paroisse, ou avec le prêtre ou le diacre qui prépare les couples, longtemps à l'avance et avant de fixer une date : de nombreux diocèses demandent au moins six mois.",
      it: "Contattate l'équipe parrocchiale di preparazione al matrimonio, o il sacerdote o diacono che prepara le coppie, con molto anticipo e prima di fissare una data: molte diocesi chiedono almeno sei mesi.",
      de: "Wenden Sie sich frühzeitig und bevor Sie einen Termin festlegen an das Ehevorbereitungsteam der Pfarrei oder an den Priester oder Diakon, der Paare vorbereitet: Viele Bistümer verlangen mindestens sechs Monate.",
      pt: "Contacte a equipa de preparação para o matrimónio da paróquia, ou o sacerdote ou diácono que prepara os casais, com bastante antecedência e antes de marcar uma data: muitas dioceses pedem pelo menos seis meses.",
      pl: "Skontaktuj się z zespołem parafialnym przygotowującym do małżeństwa albo z kapłanem lub diakonem, który przygotowuje narzeczonych, z dużym wyprzedzeniem i zanim ustalicie datę: wiele diecezji wymaga co najmniej sześciu miesięcy.",
      tl: "Makipag-ugnayan sa mga tagapaghanda sa kasal ng parokya, o sa pari o diyakonong naghahanda sa mga magkasintahan, nang matagal bago ang kasal at bago kayo magtakda ng petsa: maraming diyosesis ang humihingi ng hindi bababa sa anim na buwan.",
      vi: "Hãy liên hệ với ban chuẩn bị hôn nhân của giáo xứ, hoặc linh mục hay phó tế phụ trách chuẩn bị cho các đôi, thật sớm và trước khi chọn ngày: nhiều giáo phận yêu cầu ít nhất sáu tháng.",
      ko: "날짜를 정하기 전에 충분한 여유를 두고 본당의 혼인 준비 담당자나 혼인을 준비시키는 사제 또는 부제에게 연락하십시오. 많은 교구가 적어도 여섯 달 전에 연락하도록 요청합니다.",
      zh: "请提早并在定下日期之前联系堂区的婚前准备人员，或负责为新人作准备的神父或执事：许多教区要求至少提前六个月。",
    },
  "The parish explains the preparation and the documents the diocese requires, such as a recent baptismal certificate.":
    {
      es: "La parroquia explica la preparación y los documentos que pide la diócesis, como una partida de bautismo reciente.",
      fr: "La paroisse explique la préparation et les documents que demande le diocèse, comme un extrait d'acte de baptême récent.",
      it: "La parrocchia spiega la preparazione e i documenti richiesti dalla diocesi, come un certificato di battesimo recente.",
      de: "Die Pfarrei erklärt die Vorbereitung und die Unterlagen, die das Bistum verlangt, etwa einen aktuellen Taufschein.",
      pt: "A paróquia explica a preparação e os documentos que a diocese exige, como uma certidão de batismo recente.",
      pl: "Parafia wyjaśnia, jak wygląda przygotowanie i jakich dokumentów wymaga diecezja, na przykład aktualnego świadectwa chrztu.",
      tl: "Ipinaliliwanag ng parokya ang paghahanda at ang mga dokumentong hinihingi ng diyosesis, gaya ng bagong kopya ng sertipiko ng binyag.",
      vi: "Giáo xứ sẽ giải thích việc chuẩn bị và các giấy tờ giáo phận yêu cầu, chẳng hạn chứng chỉ rửa tội mới cấp.",
      ko: "본당은 교구가 요구하는 준비 과정과 최근에 발급받은 세례 증명서 같은 서류를 안내해 줍니다.",
      zh: "堂区会说明教区要求的准备以及所需文件，例如近期开具的领洗证明。",
    },
  "A Catholic marries before a priest or deacon, though for a marriage with a non-Catholic the bishop can dispense from this for a serious reason; in the Eastern Catholic Churches, and whenever one party is Eastern, a priest must assist and bless the marriage.":
    {
      es: "Un católico se casa ante un sacerdote o un diácono, aunque, en un matrimonio con una persona no católica, el obispo puede dispensar de ello por una causa grave; en las Iglesias católicas orientales, y siempre que una de las partes sea oriental, un sacerdote debe asistir al matrimonio y bendecirlo.",
      fr: "Un catholique se marie devant un prêtre ou un diacre, mais, pour un mariage avec une personne non catholique, l'évêque peut en dispenser pour une raison grave ; dans les Églises catholiques orientales, et chaque fois que l'un des époux est oriental, un prêtre doit assister au mariage et le bénir.",
      it: "Un cattolico si sposa davanti a un sacerdote o a un diacono, anche se, per un matrimonio con una persona non cattolica, il vescovo può dispensarne per un motivo grave; nelle Chiese cattoliche orientali, e ogni volta che una delle parti è orientale, un sacerdote deve assistere al matrimonio e benedirlo.",
      de: "Ein Katholik heiratet vor einem Priester oder Diakon, wobei der Bischof bei einer Ehe mit einem nichtkatholischen Partner aus schwerwiegendem Grund davon dispensieren kann; in den katholischen Ostkirchen und immer dann, wenn ein Partner einer Ostkirche angehört, muss ein Priester der Trauung assistieren und sie segnen.",
      pt: "Um católico casa-se perante um sacerdote ou diácono, embora, num matrimónio com uma pessoa não católica, o bispo possa dispensar disso por uma causa grave; nas Igrejas católicas orientais, e sempre que uma das partes seja oriental, um sacerdote deve assistir ao matrimónio e abençoá-lo.",
      pl: "Katolik zawiera małżeństwo wobec kapłana lub diakona, choć przy małżeństwie z osobą niekatolicką biskup może z poważnej przyczyny udzielić od tego dyspensy; w katolickich Kościołach wschodnich, a także zawsze, gdy jedna ze stron należy do Kościoła wschodniego, małżeństwu musi asystować i pobłogosławić je kapłan.",
      tl: "Ang Katoliko ay ikinakasal sa harap ng pari o diyakono, bagaman sa kasal sa isang hindi Katoliko ay maaaring magbigay ang obispo ng dispensa mula rito dahil sa mabigat na dahilan; sa mga Simbahang Katoliko sa Silangan, at tuwing ang isa sa ikakasal ay mula sa Silangan, kailangang dumalo at magbasbas ng kasal ang isang pari.",
      vi: "Người Công giáo kết hôn trước mặt một linh mục hoặc phó tế, dù vậy, khi kết hôn với người không Công giáo, giám mục có thể miễn chuẩn điều này vì lý do nghiêm trọng; trong các Giáo Hội Công giáo Đông phương, và bất cứ khi nào một bên thuộc Giáo Hội Đông phương, phải có linh mục chứng hôn và ban phép lành cho hôn phối.",
      ko: "가톨릭 신자는 사제나 부제 앞에서 혼인합니다. 다만 가톨릭 신자가 아닌 사람과 혼인할 때에는 주교가 중대한 이유로 이를 관면할 수 있습니다. 동방 가톨릭 교회에서, 그리고 당사자 중 한 사람이 동방 교회 신자일 때에는 언제나 사제가 혼인을 주례하고 축복해야 합니다.",
      zh: "天主教徒应在神父或执事面前结婚，但与非天主教徒结婚时，主教可因重大理由予以豁免；在东方天主教会中，以及只要一方属于东方教会，必须由神父证婚并为婚姻祝福。",
    },
  // ---------------------------------------------------------------- Confession guide, step 5
  "When you are finished, let the priest know; you may close with: 'For these sins and all the sins of my life, I am truly sorry.'":
    {
      es: "Cuando haya terminado, hágaselo saber al sacerdote; puede concluir diciendo: «Por estos pecados y por todos los pecados de mi vida, estoy verdaderamente arrepentido».",
      fr: "Quand vous avez terminé, dites-le au prêtre ; vous pouvez conclure par : « Pour ces péchés et pour tous les péchés de ma vie, je suis vraiment désolé. »",
      it: "Quando avete finito, ditelo al sacerdote; potete concludere con: «Per questi peccati e per tutti i peccati della mia vita, sono veramente pentito».",
      de: "Wenn Sie fertig sind, sagen Sie es dem Priester; Sie können schließen mit: „Diese Sünden und alle Sünden meines Lebens bereue ich aufrichtig.“",
      pt: "Quando terminar, diga-o ao sacerdote; pode concluir com: «Por estes pecados e por todos os pecados da minha vida, estou verdadeiramente arrependido.»",
      pl: "Gdy skończysz, daj znać kapłanowi; możesz zakończyć słowami: „Za te grzechy i za wszystkie grzechy mojego życia szczerze żałuję”.",
      tl: "Kapag tapos na kayo, ipaalam sa pari; maaari kayong magtapos sa: 'Sa mga kasalanang ito at sa lahat ng kasalanan ng aking buhay, tunay akong nagsisisi.'",
      vi: "Khi đã xưng xong, hãy cho linh mục biết; bạn có thể kết thúc bằng: 'Vì những tội này và mọi tội trong đời con, con thật lòng ăn năn.'",
      ko: "고백을 마치면 사제에게 알리십시오. 이렇게 마칠 수 있습니다. '이 죄들과 제 평생의 모든 죄를 진심으로 뉘우칩니다.'",
      zh: "告明完毕后，请让神父知道；您可以这样结束：“为这些罪和我一生的一切罪过，我真心痛悔。”",
    },
  // ---------------------------------------------------------------- Blessed Franciszka Siedliska
  "Blessed · Religious founder · Feast November 21": {
    es: "Beata · Fundadora religiosa · Fiesta el 21 de noviembre",
    fr: "Bienheureuse · Fondatrice religieuse · Fête le 21 novembre",
    it: "Beata · Fondatrice religiosa · Festa il 21 novembre",
    de: "Selige · Ordensgründerin · Gedenktag am 21. November",
    pt: "Beata · Fundadora religiosa · Festa a 21 de novembro",
    pl: "Błogosławiona · Założycielka zgromadzenia zakonnego · Wspomnienie 21 listopada",
    tl: "Beata · Tagapagtatag ng kongregasyong relihiyoso · Kapistahan sa Nobyembre 21",
    vi: "Chân phước · Đấng sáng lập dòng tu · Lễ kính ngày 21 tháng 11",
    ko: "복자 · 수도회 설립자 · 축일 11월 21일",
    zh: "真福 · 修会创办人 · 纪念日 11月21日",
  },
  "Franciszka Siedliska was born on 12 November 1842 at Roszkowa Wola, near Warsaw, into a wealthy Polish noble family.":
    {
      es: "Franciszka Siedliska nació el 12 de noviembre de 1842 en Roszkowa Wola, cerca de Varsovia, en una acaudalada familia de la nobleza polaca.",
      fr: "Franciszka Siedliska naquit le 12 novembre 1842 à Roszkowa Wola, près de Varsovie, dans une riche famille de la noblesse polonaise.",
      it: "Franciszka Siedliska nacque il 12 novembre 1842 a Roszkowa Wola, vicino a Varsavia, in una ricca famiglia della nobiltà polacca.",
      de: "Franciszka Siedliska wurde am 12. November 1842 in Roszkowa Wola bei Warschau in einer wohlhabenden polnischen Adelsfamilie geboren.",
      pt: "Franciszka Siedliska nasceu a 12 de novembro de 1842 em Roszkowa Wola, perto de Varsóvia, numa abastada família da nobreza polaca.",
      pl: "Franciszka Siedliska urodziła się 12 listopada 1842 roku w Roszkowej Woli pod Warszawą, w zamożnej polskiej rodzinie szlacheckiej.",
      tl: "Isinilang si Franciszka Siedliska noong 12 Nobyembre 1842 sa Roszkowa Wola, malapit sa Warsaw, sa isang mayamang maharlikang pamilyang Polako.",
      vi: "Franciszka Siedliska sinh ngày 12 tháng 11 năm 1842 tại Roszkowa Wola, gần Warszawa, trong một gia đình quý tộc Ba Lan giàu có.",
      ko: "Franciszka Siedliska는 1842년 11월 12일 바르샤바 근처 로슈코바 볼라에서 부유한 폴란드 귀족 가문에서 태어났습니다.",
      zh: "Franciszka Siedliska于1842年11月12日生于华沙附近的罗什科瓦沃拉，出身富裕的波兰贵族家庭。",
    },
  "In 1873 she travelled to Rome to ask the blessing of Pope Pius IX, and there, in 1875, she founded the Congregation of the Sisters of the Holy Family of Nazareth; her name in religion is Mary of Jesus the Good Shepherd.":
    {
      es: "En 1873 viajó a Roma para pedir la bendición del papa Pío IX, y allí, en 1875, fundó la Congregación de las Hermanas de la Sagrada Familia de Nazaret; su nombre en religión es María de Jesús Buen Pastor.",
      fr: "En 1873, elle se rendit à Rome pour demander la bénédiction du pape Pie IX, et c'est là qu'en 1875 elle fonda la Congrégation des Sœurs de la Sainte-Famille de Nazareth ; son nom en religion est Marie de Jésus Bon Pasteur.",
      it: "Nel 1873 si recò a Roma per chiedere la benedizione di papa Pio IX e lì, nel 1875, fondò la Congregazione delle Suore della Sacra Famiglia di Nazareth; il suo nome di religione è Maria di Gesù Buon Pastore.",
      de: "1873 reiste sie nach Rom, um den Segen Papst Pius' IX. zu erbitten, und gründete dort 1875 die Kongregation der Schwestern von der Heiligen Familie von Nazareth; ihr Ordensname ist Maria von Jesus dem Guten Hirten.",
      pt: "Em 1873 viajou até Roma para pedir a bênção do papa Pio IX e ali, em 1875, fundou a Congregação das Irmãs da Sagrada Família de Nazaré; o seu nome religioso é Maria de Jesus Bom Pastor.",
      pl: "W 1873 roku udała się do Rzymu, by prosić o błogosławieństwo papieża Piusa IX, i tam w 1875 roku założyła Zgromadzenie Sióstr Najświętszej Rodziny z Nazaretu; jej imię zakonne to Maria od Pana Jezusa Dobrego Pasterza.",
      tl: "Noong 1873 naglakbay siya sa Roma upang hingin ang basbas ni Papa Pio IX, at doon, noong 1875, itinatag niya ang Kongregasyon ng mga Madre ng Banal na Mag-anak ng Nazaret; ang kanyang pangalan sa buhay-relihiyoso ay Maria ni Hesus na Mabuting Pastol.",
      vi: "Năm 1873, bà đến Rôma để xin Đức Giáo Hoàng Piô IX ban phép lành, và tại đó, năm 1875, bà thành lập Dòng Nữ tu Thánh Gia Nazareth; tên dòng của bà là Maria của Chúa Giêsu Mục Tử Nhân Lành.",
      ko: "1873년 그는 비오 9세 교황의 축복을 청하러 로마로 갔고, 1875년 그곳에서 나자렛 성가족 수녀회를 설립했습니다. 그의 수도명은 착한 목자 예수의 마리아입니다.",
      zh: "1873年，她前往罗马求教宗庇护九世降福，并于1875年在那里创立了纳匝肋圣家修女会；她的会名是“善牧耶稣的玛利亚”。",
    },
  'She gave her sisters the hidden life of the Holy Family at Nazareth as their model and "Thy will be done" as their motto, and sent them to serve families, children without religious upbringing, the poor, the sick and the elderly.':
    {
      es: "Dio a sus hermanas como modelo la vida oculta de la Sagrada Familia en Nazaret y como lema «Hágase tu voluntad», y las envió a servir a las familias, a los niños sin educación religiosa, a los pobres, a los enfermos y a los ancianos.",
      fr: "Elle donna à ses sœurs pour modèle la vie cachée de la Sainte Famille à Nazareth et pour devise « Que ta volonté soit faite », et les envoya servir les familles, les enfants privés d'éducation religieuse, les pauvres, les malades et les personnes âgées.",
      it: "Diede alle sue suore come modello la vita nascosta della Santa Famiglia a Nazareth e come motto «Sia fatta la tua volontà», e le mandò a servire le famiglie, i bambini privi di educazione religiosa, i poveri, i malati e gli anziani.",
      de: "Sie gab ihren Schwestern das verborgene Leben der Heiligen Familie in Nazareth zum Vorbild und „Dein Wille geschehe“ zum Leitwort und sandte sie zum Dienst an den Familien, an Kindern ohne religiöse Erziehung, an den Armen, den Kranken und den Alten.",
      pt: "Deu às suas irmãs como modelo a vida oculta da Sagrada Família em Nazaré e como lema «Seja feita a vossa vontade», e enviou-as a servir as famílias, as crianças sem educação religiosa, os pobres, os doentes e os idosos.",
      pl: "Swoim siostrom dała za wzór ukryte życie Świętej Rodziny w Nazarecie, a za dewizę słowa „Bądź wola Twoja”, i posłała je do służby rodzinom, dzieciom pozbawionym wychowania religijnego, ubogim, chorym i starszym.",
      tl: 'Ibinigay niya sa kanyang mga madre ang tagong buhay ng Banal na Mag-anak sa Nazaret bilang huwaran at ang "Sundin ang loob mo" bilang kanilang sawikain, at isinugo niya sila upang maglingkod sa mga pamilya, sa mga batang walang edukasyong panrelihiyon, sa mga dukha, sa mga maysakit at sa matatanda.',
      vi: 'Bà trao cho các nữ tu đời sống ẩn dật của Thánh Gia tại Nazareth làm mẫu mực và lời "Xin vâng ý Cha" làm châm ngôn, rồi sai các chị đi phục vụ các gia đình, trẻ em không được giáo dục đức tin, người nghèo, người bệnh và người già.',
      ko: '그는 수녀들에게 나자렛 성가족의 숨은 생활을 본보기로, "뜻이 이루어지소서"를 표어로 주었고, 그들을 가정과 신앙 교육을 받지 못한 어린이, 가난한 이와 병자와 노인을 섬기도록 파견했습니다.',
      zh: "她以圣家在纳匝肋的隐居生活作为修女们的典范，以“愿祢的旨意承行”作为她们的格言，并派遣她们为家庭、缺乏宗教教育的儿童、穷人、病人和老人服务。",
    },
  "In 1885 she and a group of her sisters went to Chicago to serve Polish immigrant children and families.":
    {
      es: "En 1885 ella y un grupo de sus hermanas fueron a Chicago para servir a los niños y las familias de inmigrantes polacos.",
      fr: "En 1885, elle partit avec un groupe de ses sœurs pour Chicago afin de servir les enfants et les familles d'immigrés polonais.",
      it: "Nel 1885 andò con un gruppo delle sue suore a Chicago per servire i bambini e le famiglie degli immigrati polacchi.",
      de: "1885 ging sie mit einer Gruppe ihrer Schwestern nach Chicago, um den Kindern und Familien polnischer Einwanderer zu dienen.",
      pt: "Em 1885, ela e um grupo das suas irmãs foram para Chicago servir as crianças e as famílias de imigrantes polacos.",
      pl: "W 1885 roku wraz z grupą swoich sióstr wyjechała do Chicago, by służyć dzieciom i rodzinom polskich imigrantów.",
      tl: "Noong 1885, siya at ang isang pangkat ng kanyang mga madre ay nagtungo sa Chicago upang maglingkod sa mga bata at pamilya ng mga imigranteng Polako.",
      vi: "Năm 1885, bà cùng một nhóm nữ tu của mình đến Chicago để phục vụ trẻ em và các gia đình di dân Ba Lan.",
      ko: "1885년 그는 수녀회 수녀들 몇 명과 함께 시카고로 가서 폴란드 이민자 어린이와 가정을 섬겼습니다.",
      zh: "1885年，她与会中的一批修女前往芝加哥，为波兰移民的儿童和家庭服务。",
    },
  "She died in Rome on 21 November 1902, the feast of the Presentation of Mary.": {
    es: "Murió en Roma el 21 de noviembre de 1902, fiesta de la Presentación de la Virgen María.",
    fr: "Elle mourut à Rome le 21 novembre 1902, en la fête de la Présentation de Marie.",
    it: "Morì a Roma il 21 novembre 1902, festa della Presentazione della Beata Vergine Maria.",
    de: "Sie starb am 21. November 1902 in Rom, am Gedenktag Unserer Lieben Frau in Jerusalem (Mariä Opferung).",
    pt: "Morreu em Roma a 21 de novembro de 1902, festa da Apresentação de Nossa Senhora.",
    pl: "Zmarła w Rzymie 21 listopada 1902 roku, w święto Ofiarowania Najświętszej Maryi Panny.",
    tl: "Namatay siya sa Roma noong 21 Nobyembre 1902, sa kapistahan ng Paghahandog kay Maria sa Templo.",
    vi: "Bà qua đời tại Rôma ngày 21 tháng 11 năm 1902, lễ Đức Mẹ Dâng Mình trong Đền Thờ.",
    ko: "그는 1902년 11월 21일, 복되신 동정 마리아의 자헌 기념일에 로마에서 세상을 떠났습니다.",
    zh: "她于1902年11月21日，即圣母奉献日，在罗马去世。",
  },
  "Pope John Paul II beatified her in Rome on 23 April 1989.": {
    es: "El papa Juan Pablo II la beatificó en Roma el 23 de abril de 1989.",
    fr: "Le pape Jean-Paul II la béatifia à Rome le 23 avril 1989.",
    it: "Papa Giovanni Paolo II la beatificò a Roma il 23 aprile 1989.",
    de: "Papst Johannes Paul II. sprach sie am 23. April 1989 in Rom selig.",
    pt: "O papa João Paulo II beatificou-a em Roma a 23 de abril de 1989.",
    pl: "Papież Jan Paweł II beatyfikował ją w Rzymie 23 kwietnia 1989 roku.",
    tl: "Itinanghal siyang Beata ni Papa Juan Pablo II sa Roma noong 23 Abril 1989.",
    vi: "Đức Giáo Hoàng Gioan Phaolô II đã phong chân phước cho bà tại Rôma ngày 23 tháng 4 năm 1989.",
    ko: "요한 바오로 2세 교황은 1989년 4월 23일 로마에서 그를 시복했습니다.",
    zh: "教宗若望保禄二世于1989年4月23日在罗马为她行宣福礼。",
  },
};
