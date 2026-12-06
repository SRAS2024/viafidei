import type { Locale } from "../locales";
import type { Dict } from "./types";

/**
 * The words of the Sources pages (/sources, /sources/for/<id>), the credit line at the
 * foot of an item whose text was adapted from another (sources.notice.adapted), the
 * OpenStreetMap notice on parish pages and the footer's copyright line while some text is
 * still credited elsewhere. All 12 languages; merged over each language's dictionary in
 * ./index. Items no longer link to their own sources (1.3); "sources.link" and
 * "sources.linkLabel" stay while the apps' copy of these words still carries them.
 *
 * Titles of sources, licence names (CC BY-SA 4.0, ODbL) and the credit lines providers
 * ask for are shown as written, in their own language, and are not translated here.
 */

const en: Dict = {
  "sources.title": "Sources",
  "sources.metaDescription":
    "Every book, Church document collection, website and dataset Via Fidei draws on.",
  "sources.lede":
    "Every book, Church document collection, website and dataset Via Fidei draws on, in alphabetical order.",
  "sources.pages": "Pages",
  "sources.previous": "Previous page",
  "sources.next": "Next page",
  "sources.empty": "No sources begin with this letter.",
  "sources.licence": "Licence: {licence}",
  "sources.licence.public-domain": "Public domain",
  "sources.licence.cc0": "CC0 1.0, no rights reserved",
  "sources.licence.cc-by-sa-4": "CC BY-SA 4.0",
  "sources.licence.odbl": "Open Database License (ODbL) 1.0",
  "sources.licence.copyright-quoted":
    "Copyright of its publisher; short passages quoted with credit",
  "sources.licence.copyright-linked": "Copyright of its publisher; linked, not reproduced",
  "sources.licence.facts": "Facts and references only",
  "sources.for.title": "Sources for {title}",
  "sources.for.lede": "The sources this page draws on. Each name opens its entry in the full list.",
  "sources.for.back": "Back to {title}",
  "sources.role.quoted": "Text quoted from this source.",
  "sources.role.adapted": "Text adapted from this source, reworded by Via Fidei's editors.",
  "sources.role.facts": "Facts and references.",
  "sources.role.location": "Location and address data.",
  "sources.article": "Article: {title}",
  "sources.authors": "Article history and authors",
  "sources.pagesUsed": "Pages read",
  "sources.allSources": "All sources",
  "sources.link": "Sources",
  "sources.linkLabel": "Sources for {title}",
  "sources.osmData": "Church data",
  "sources.notice.adapted": "Adapted from {source}",
};

const es: Dict = {
  "sources.title": "Fuentes",
  "sources.metaDescription":
    "Todos los libros, colecciones de documentos de la Iglesia, sitios web y conjuntos de datos en que se basa Via Fidei.",
  "sources.lede":
    "Todos los libros, colecciones de documentos de la Iglesia, sitios web y conjuntos de datos en que se basa Via Fidei, en orden alfabético.",
  "sources.pages": "Páginas",
  "sources.previous": "Página anterior",
  "sources.next": "Página siguiente",
  "sources.empty": "Ninguna fuente empieza por esta letra.",
  "sources.licence": "Licencia: {licence}",
  "sources.licence.public-domain": "Dominio público",
  "sources.licence.cc0": "CC0 1.0, sin derechos reservados",
  "sources.licence.cc-by-sa-4": "CC BY-SA 4.0",
  "sources.licence.odbl": "Open Database License (ODbL) 1.0",
  "sources.licence.copyright-quoted":
    "Derechos de su editor; se citan pasajes breves con su crédito",
  "sources.licence.copyright-linked": "Derechos de su editor; se enlaza, no se reproduce",
  "sources.licence.facts": "Solo datos y referencias",
  "sources.for.title": "Fuentes de {title}",
  "sources.for.lede":
    "Las fuentes en que se basa esta página. Cada nombre abre su entrada en la lista completa.",
  "sources.for.back": "Volver a {title}",
  "sources.role.quoted": "Texto citado de esta fuente.",
  "sources.role.adapted":
    "Texto adaptado de esta fuente, redactado de nuevo por los editores de Via Fidei.",
  "sources.role.facts": "Datos y referencias.",
  "sources.role.location": "Datos de ubicación y dirección.",
  "sources.article": "Artículo: {title}",
  "sources.authors": "Historial y autores del artículo",
  "sources.pagesUsed": "Páginas consultadas",
  "sources.allSources": "Todas las fuentes",
  "sources.link": "Fuentes",
  "sources.linkLabel": "Fuentes de {title}",
  "sources.osmData": "Datos de las iglesias",
  "sources.notice.adapted": "Adaptado de {source}",
};

const fr: Dict = {
  "sources.title": "Sources",
  "sources.metaDescription":
    "Tous les livres, recueils de documents de l'Église, sites web et jeux de données sur lesquels s'appuie Via Fidei.",
  "sources.lede":
    "Tous les livres, recueils de documents de l'Église, sites web et jeux de données sur lesquels s'appuie Via Fidei, par ordre alphabétique.",
  "sources.pages": "Pages",
  "sources.previous": "Page précédente",
  "sources.next": "Page suivante",
  "sources.empty": "Aucune source ne commence par cette lettre.",
  "sources.licence": "Licence : {licence}",
  "sources.licence.public-domain": "Domaine public",
  "sources.licence.cc0": "CC0 1.0, aucun droit réservé",
  "sources.licence.cc-by-sa-4": "CC BY-SA 4.0",
  "sources.licence.odbl": "Open Database License (ODbL) 1.0",
  "sources.licence.copyright-quoted": "Droits de son éditeur ; courts passages cités avec mention",
  "sources.licence.copyright-linked": "Droits de son éditeur ; lien seulement, pas de reproduction",
  "sources.licence.facts": "Faits et références seulement",
  "sources.for.title": "Sources de {title}",
  "sources.for.lede":
    "Les sources sur lesquelles s'appuie cette page. Chaque nom ouvre sa fiche dans la liste complète.",
  "sources.for.back": "Retour à {title}",
  "sources.role.quoted": "Texte cité de cette source.",
  "sources.role.adapted":
    "Texte adapté de cette source, reformulé par les rédacteurs de Via Fidei.",
  "sources.role.facts": "Faits et références.",
  "sources.role.location": "Données de lieu et d'adresse.",
  "sources.article": "Article : {title}",
  "sources.authors": "Historique et auteurs de l'article",
  "sources.pagesUsed": "Pages consultées",
  "sources.allSources": "Toutes les sources",
  "sources.link": "Sources",
  "sources.linkLabel": "Sources de {title}",
  "sources.osmData": "Données des églises",
  "sources.notice.adapted": "Adapté de {source}",
};

const it: Dict = {
  "sources.title": "Fonti",
  "sources.metaDescription":
    "Tutti i libri, le raccolte di documenti della Chiesa, i siti web e i dati su cui si basa Via Fidei.",
  "sources.lede":
    "Tutti i libri, le raccolte di documenti della Chiesa, i siti web e i dati su cui si basa Via Fidei, in ordine alfabetico.",
  "sources.pages": "Pagine",
  "sources.previous": "Pagina precedente",
  "sources.next": "Pagina successiva",
  "sources.empty": "Nessuna fonte comincia con questa lettera.",
  "sources.licence": "Licenza: {licence}",
  "sources.licence.public-domain": "Pubblico dominio",
  "sources.licence.cc0": "CC0 1.0, nessun diritto riservato",
  "sources.licence.cc-by-sa-4": "CC BY-SA 4.0",
  "sources.licence.odbl": "Open Database License (ODbL) 1.0",
  "sources.licence.copyright-quoted":
    "Diritti del suo editore; brevi passi citati con attribuzione",
  "sources.licence.copyright-linked": "Diritti del suo editore; solo collegamento, non riprodotto",
  "sources.licence.facts": "Solo dati e riferimenti",
  "sources.for.title": "Fonti di {title}",
  "sources.for.lede":
    "Le fonti su cui si basa questa pagina. Ogni nome apre la sua voce nell'elenco completo.",
  "sources.for.back": "Torna a {title}",
  "sources.role.quoted": "Testo citato da questa fonte.",
  "sources.role.adapted": "Testo adattato da questa fonte, riscritto dai redattori di Via Fidei.",
  "sources.role.facts": "Dati e riferimenti.",
  "sources.role.location": "Dati di luogo e indirizzo.",
  "sources.article": "Voce: {title}",
  "sources.authors": "Cronologia e autori della voce",
  "sources.pagesUsed": "Pagine consultate",
  "sources.allSources": "Tutte le fonti",
  "sources.link": "Fonti",
  "sources.linkLabel": "Fonti di {title}",
  "sources.osmData": "Dati delle chiese",
  "sources.notice.adapted": "Adattato da {source}",
};

const de: Dict = {
  "sources.title": "Quellen",
  "sources.metaDescription":
    "Alle Bücher, Sammlungen kirchlicher Dokumente, Websites und Datensätze, auf die sich Via Fidei stützt.",
  "sources.lede":
    "Alle Bücher, Sammlungen kirchlicher Dokumente, Websites und Datensätze, auf die sich Via Fidei stützt, in alphabetischer Reihenfolge.",
  "sources.pages": "Seiten",
  "sources.previous": "Vorherige Seite",
  "sources.next": "Nächste Seite",
  "sources.empty": "Keine Quelle beginnt mit diesem Buchstaben.",
  "sources.licence": "Lizenz: {licence}",
  "sources.licence.public-domain": "Gemeinfrei",
  "sources.licence.cc0": "CC0 1.0, keine Rechte vorbehalten",
  "sources.licence.cc-by-sa-4": "CC BY-SA 4.0",
  "sources.licence.odbl": "Open Database License (ODbL) 1.0",
  "sources.licence.copyright-quoted": "Rechte beim Herausgeber; kurze Stellen mit Nachweis zitiert",
  "sources.licence.copyright-linked": "Rechte beim Herausgeber; verlinkt, nicht wiedergegeben",
  "sources.licence.facts": "Nur Fakten und Belege",
  "sources.for.title": "Quellen zu {title}",
  "sources.for.lede":
    "Die Quellen, auf die sich diese Seite stützt. Jeder Name öffnet seinen Eintrag in der vollständigen Liste.",
  "sources.for.back": "Zurück zu {title}",
  "sources.role.quoted": "Text aus dieser Quelle zitiert.",
  "sources.role.adapted":
    "Text aus dieser Quelle bearbeitet, von der Redaktion von Via Fidei neu formuliert.",
  "sources.role.facts": "Fakten und Belege.",
  "sources.role.location": "Orts- und Adressdaten.",
  "sources.article": "Artikel: {title}",
  "sources.authors": "Versionsgeschichte und Autoren des Artikels",
  "sources.pagesUsed": "Gelesene Seiten",
  "sources.allSources": "Alle Quellen",
  "sources.link": "Quellen",
  "sources.linkLabel": "Quellen zu {title}",
  "sources.osmData": "Kirchendaten",
  "sources.notice.adapted": "Bearbeitet nach {source}",
};

const pt: Dict = {
  "sources.title": "Fontes",
  "sources.metaDescription":
    "Todos os livros, coleções de documentos da Igreja, sites e conjuntos de dados em que o Via Fidei se baseia.",
  "sources.lede":
    "Todos os livros, coleções de documentos da Igreja, sites e conjuntos de dados em que o Via Fidei se baseia, em ordem alfabética.",
  "sources.pages": "Páginas",
  "sources.previous": "Página anterior",
  "sources.next": "Próxima página",
  "sources.empty": "Nenhuma fonte começa com esta letra.",
  "sources.licence": "Licença: {licence}",
  "sources.licence.public-domain": "Domínio público",
  "sources.licence.cc0": "CC0 1.0, sem direitos reservados",
  "sources.licence.cc-by-sa-4": "CC BY-SA 4.0",
  "sources.licence.odbl": "Open Database License (ODbL) 1.0",
  "sources.licence.copyright-quoted": "Direitos do seu editor; trechos breves citados com crédito",
  "sources.licence.copyright-linked": "Direitos do seu editor; apenas link, não reproduzido",
  "sources.licence.facts": "Apenas dados e referências",
  "sources.for.title": "Fontes de {title}",
  "sources.for.lede":
    "As fontes em que esta página se baseia. Cada nome abre sua entrada na lista completa.",
  "sources.for.back": "Voltar para {title}",
  "sources.role.quoted": "Texto citado desta fonte.",
  "sources.role.adapted": "Texto adaptado desta fonte, reescrito pelos editores do Via Fidei.",
  "sources.role.facts": "Dados e referências.",
  "sources.role.location": "Dados de local e endereço.",
  "sources.article": "Artigo: {title}",
  "sources.authors": "Histórico e autores do artigo",
  "sources.pagesUsed": "Páginas consultadas",
  "sources.allSources": "Todas as fontes",
  "sources.link": "Fontes",
  "sources.linkLabel": "Fontes de {title}",
  "sources.osmData": "Dados das igrejas",
  "sources.notice.adapted": "Adaptado de {source}",
};

const pl: Dict = {
  "sources.title": "Źródła",
  "sources.metaDescription":
    "Wszystkie książki, zbiory dokumentów Kościoła, strony internetowe i zbiory danych, z których korzysta Via Fidei.",
  "sources.lede":
    "Wszystkie książki, zbiory dokumentów Kościoła, strony internetowe i zbiory danych, z których korzysta Via Fidei, w porządku alfabetycznym.",
  "sources.pages": "Strony",
  "sources.previous": "Poprzednia strona",
  "sources.next": "Następna strona",
  "sources.empty": "Żadne źródło nie zaczyna się na tę literę.",
  "sources.licence": "Licencja: {licence}",
  "sources.licence.public-domain": "Domena publiczna",
  "sources.licence.cc0": "CC0 1.0, bez zastrzeżonych praw",
  "sources.licence.cc-by-sa-4": "CC BY-SA 4.0",
  "sources.licence.odbl": "Open Database License (ODbL) 1.0",
  "sources.licence.copyright-quoted": "Prawa wydawcy; krótkie fragmenty cytowane z podaniem źródła",
  "sources.licence.copyright-linked": "Prawa wydawcy; tylko odnośnik, bez przedruku",
  "sources.licence.facts": "Tylko fakty i odniesienia",
  "sources.for.title": "Źródła: {title}",
  "sources.for.lede":
    "Źródła, z których korzysta ta strona. Każda nazwa otwiera swój wpis na pełnej liście.",
  "sources.for.back": "Wróć do: {title}",
  "sources.role.quoted": "Tekst zacytowany z tego źródła.",
  "sources.role.adapted":
    "Tekst opracowany na podstawie tego źródła, przeredagowany przez redakcję Via Fidei.",
  "sources.role.facts": "Fakty i odniesienia.",
  "sources.role.location": "Dane o miejscu i adresie.",
  "sources.article": "Artykuł: {title}",
  "sources.authors": "Historia i autorzy artykułu",
  "sources.pagesUsed": "Wykorzystane strony",
  "sources.allSources": "Wszystkie źródła",
  "sources.link": "Źródła",
  "sources.linkLabel": "Źródła: {title}",
  "sources.osmData": "Dane kościołów",
  "sources.notice.adapted": "Opracowano na podstawie: {source}",
};

const la: Dict = {
  "sources.title": "Fontes",
  "sources.metaDescription":
    "Omnes libri, collectiones documentorum Ecclesiae, situs et data quibus Via Fidei utitur.",
  "sources.lede":
    "Omnes libri, collectiones documentorum Ecclesiae, situs et data quibus Via Fidei utitur, ordine litterarum.",
  "sources.pages": "Paginae",
  "sources.previous": "Pagina prior",
  "sources.next": "Pagina sequens",
  "sources.empty": "Nullus fons ab hac littera incipit.",
  "sources.licence": "Licentia: {licence}",
  "sources.licence.public-domain": "Publici iuris",
  "sources.licence.cc0": "CC0 1.0, nullo iure reservato",
  "sources.licence.cc-by-sa-4": "CC BY-SA 4.0",
  "sources.licence.odbl": "Open Database License (ODbL) 1.0",
  "sources.licence.copyright-quoted": "Iura editoris; breves loci cum nomine citantur",
  "sources.licence.copyright-linked": "Iura editoris; nexus tantum, non exscribitur",
  "sources.licence.facts": "Res et indicia tantum",
  "sources.for.title": "Fontes: {title}",
  "sources.for.lede":
    "Fontes quibus haec pagina utitur. Quodque nomen locum suum in indice pleno aperit.",
  "sources.for.back": "Redi ad: {title}",
  "sources.role.quoted": "Textus ex hoc fonte citatus.",
  "sources.role.adapted":
    "Textus ex hoc fonte aptatus, a redactoribus Viae Fidei aliis verbis scriptus.",
  "sources.role.facts": "Res et indicia.",
  "sources.role.location": "Data loci et inscriptionis.",
  "sources.article": "Articulus: {title}",
  "sources.authors": "Historia et auctores articuli",
  "sources.pagesUsed": "Paginae lectae",
  "sources.allSources": "Omnes fontes",
  "sources.link": "Fontes",
  "sources.linkLabel": "Fontes: {title}",
  "sources.osmData": "Data ecclesiarum",
  "sources.notice.adapted": "Textus ex {source} aptatus",
};

const tl: Dict = {
  "sources.title": "Mga Pinagkunan",
  "sources.metaDescription":
    "Lahat ng aklat, koleksiyon ng mga dokumento ng Simbahan, website at datos na pinagbabatayan ng Via Fidei.",
  "sources.lede":
    "Lahat ng aklat, koleksiyon ng mga dokumento ng Simbahan, website at datos na pinagbabatayan ng Via Fidei, ayon sa alpabeto.",
  "sources.pages": "Mga pahina",
  "sources.previous": "Nakaraang pahina",
  "sources.next": "Susunod na pahina",
  "sources.empty": "Walang pinagkunang nagsisimula sa titik na ito.",
  "sources.licence": "Lisensiya: {licence}",
  "sources.licence.public-domain": "Pampublikong domain",
  "sources.licence.cc0": "CC0 1.0, walang nakareserbang karapatan",
  "sources.licence.cc-by-sa-4": "CC BY-SA 4.0",
  "sources.licence.odbl": "Open Database License (ODbL) 1.0",
  "sources.licence.copyright-quoted":
    "Karapatan ng tagapaglathala; maiikling bahagi ang sinisipi nang may pagkilala",
  "sources.licence.copyright-linked":
    "Karapatan ng tagapaglathala; naka-link lamang, hindi kinokopya",
  "sources.licence.facts": "Mga datos at sanggunian lamang",
  "sources.for.title": "Mga pinagkunan ng {title}",
  "sources.for.lede":
    "Ang mga pinagkunan ng pahinang ito. Binubuksan ng bawat pangalan ang tala nito sa buong listahan.",
  "sources.for.back": "Bumalik sa {title}",
  "sources.role.quoted": "Tekstong sinipi mula sa pinagkunang ito.",
  "sources.role.adapted":
    "Tekstong hinango mula sa pinagkunang ito, isinulat muli ng mga editor ng Via Fidei.",
  "sources.role.facts": "Mga datos at sanggunian.",
  "sources.role.location": "Datos ng lugar at address.",
  "sources.article": "Artikulo: {title}",
  "sources.authors": "Kasaysayan at mga may-akda ng artikulo",
  "sources.pagesUsed": "Mga pahinang binasa",
  "sources.allSources": "Lahat ng pinagkunan",
  "sources.link": "Mga Pinagkunan",
  "sources.linkLabel": "Mga pinagkunan ng {title}",
  "sources.osmData": "Datos ng mga simbahan",
  "sources.notice.adapted": "Hinango mula sa {source}",
};

const vi: Dict = {
  "sources.title": "Nguồn tài liệu",
  "sources.metaDescription":
    "Mọi sách, tuyển tập văn kiện của Giáo Hội, trang web và bộ dữ liệu mà Via Fidei dựa vào.",
  "sources.lede":
    "Mọi sách, tuyển tập văn kiện của Giáo Hội, trang web và bộ dữ liệu mà Via Fidei dựa vào, theo thứ tự chữ cái.",
  "sources.pages": "Các trang",
  "sources.previous": "Trang trước",
  "sources.next": "Trang sau",
  "sources.empty": "Không có nguồn nào bắt đầu bằng chữ này.",
  "sources.licence": "Giấy phép: {licence}",
  "sources.licence.public-domain": "Phạm vi công cộng",
  "sources.licence.cc0": "CC0 1.0, không giữ bản quyền",
  "sources.licence.cc-by-sa-4": "CC BY-SA 4.0",
  "sources.licence.odbl": "Open Database License (ODbL) 1.0",
  "sources.licence.copyright-quoted":
    "Bản quyền của nhà xuất bản; trích những đoạn ngắn có ghi nguồn",
  "sources.licence.copyright-linked":
    "Bản quyền của nhà xuất bản; chỉ dẫn liên kết, không sao chép",
  "sources.licence.facts": "Chỉ dữ kiện và tham chiếu",
  "sources.for.title": "Nguồn của {title}",
  "sources.for.lede":
    "Các nguồn mà trang này dựa vào. Mỗi tên mở mục của nó trong danh sách đầy đủ.",
  "sources.for.back": "Trở về {title}",
  "sources.role.quoted": "Văn bản trích từ nguồn này.",
  "sources.role.adapted": "Văn bản phỏng theo nguồn này, được ban biên tập Via Fidei viết lại.",
  "sources.role.facts": "Dữ kiện và tham chiếu.",
  "sources.role.location": "Dữ liệu địa điểm và địa chỉ.",
  "sources.article": "Bài viết: {title}",
  "sources.authors": "Lịch sử và tác giả của bài viết",
  "sources.pagesUsed": "Các trang đã đọc",
  "sources.allSources": "Tất cả các nguồn",
  "sources.link": "Nguồn",
  "sources.linkLabel": "Nguồn của {title}",
  "sources.osmData": "Dữ liệu nhà thờ",
  "sources.notice.adapted": "Phỏng theo {source}",
};

const ko: Dict = {
  "sources.title": "출처",
  "sources.metaDescription": "Via Fidei가 근거로 삼는 모든 책, 교회 문헌 모음, 웹사이트와 데이터.",
  "sources.lede":
    "Via Fidei가 근거로 삼는 모든 책, 교회 문헌 모음, 웹사이트와 데이터를 가나다·알파벳 순으로 보여 드립니다.",
  "sources.pages": "쪽",
  "sources.previous": "이전 쪽",
  "sources.next": "다음 쪽",
  "sources.empty": "이 글자로 시작하는 출처가 없습니다.",
  "sources.licence": "이용 조건: {licence}",
  "sources.licence.public-domain": "퍼블릭 도메인",
  "sources.licence.cc0": "CC0 1.0, 권리 유보 없음",
  "sources.licence.cc-by-sa-4": "CC BY-SA 4.0",
  "sources.licence.odbl": "Open Database License (ODbL) 1.0",
  "sources.licence.copyright-quoted": "발행처 저작권; 짧은 구절을 출처와 함께 인용",
  "sources.licence.copyright-linked": "발행처 저작권; 링크만 제공하며 옮겨 싣지 않음",
  "sources.licence.facts": "사실과 참고 자료만",
  "sources.for.title": "{title}의 출처",
  "sources.for.lede":
    "이 페이지가 근거로 삼는 출처입니다. 각 이름을 누르면 전체 목록의 해당 항목이 열립니다.",
  "sources.for.back": "{title}(으)로 돌아가기",
  "sources.role.quoted": "이 출처에서 인용한 글.",
  "sources.role.adapted": "이 출처를 바탕으로 Via Fidei 편집진이 다시 쓴 글.",
  "sources.role.facts": "사실과 참고 자료.",
  "sources.role.location": "위치와 주소 정보.",
  "sources.article": "문서: {title}",
  "sources.authors": "문서 역사와 저자",
  "sources.pagesUsed": "읽은 페이지",
  "sources.allSources": "모든 출처",
  "sources.link": "출처",
  "sources.linkLabel": "{title}의 출처",
  "sources.osmData": "성당 정보",
  "sources.notice.adapted": "{source}의 글을 바탕으로 다시 씀",
};

const zh: Dict = {
  "sources.title": "资料来源",
  "sources.metaDescription": "Via Fidei 所依据的全部书籍、教会文献汇编、网站和数据。",
  "sources.lede": "Via Fidei 所依据的全部书籍、教会文献汇编、网站和数据，按字母顺序排列。",
  "sources.pages": "页码",
  "sources.previous": "上一页",
  "sources.next": "下一页",
  "sources.empty": "没有以此字母开头的来源。",
  "sources.licence": "许可：{licence}",
  "sources.licence.public-domain": "公有领域",
  "sources.licence.cc0": "CC0 1.0，不保留任何权利",
  "sources.licence.cc-by-sa-4": "CC BY-SA 4.0",
  "sources.licence.odbl": "Open Database License (ODbL) 1.0",
  "sources.licence.copyright-quoted": "版权归出版者所有；简短引用并注明出处",
  "sources.licence.copyright-linked": "版权归出版者所有；仅提供链接，不转载",
  "sources.licence.facts": "仅限事实与参考",
  "sources.for.title": "{title}的资料来源",
  "sources.for.lede": "本页所依据的来源。点击名称可打开完整列表中的相应条目。",
  "sources.for.back": "返回{title}",
  "sources.role.quoted": "引自此来源的文字。",
  "sources.role.adapted": "依据此来源改写的文字，由 Via Fidei 编辑重新撰写。",
  "sources.role.facts": "事实与参考。",
  "sources.role.location": "地点和地址资料。",
  "sources.article": "条目：{title}",
  "sources.authors": "条目历史与作者",
  "sources.pagesUsed": "所读页面",
  "sources.allSources": "全部来源",
  "sources.link": "资料来源",
  "sources.linkLabel": "{title}的资料来源",
  "sources.osmData": "教堂资料",
  "sources.notice.adapted": "依据{source}改写",
};

export const SOURCES_DICTIONARIES: Record<Locale, Dict> = {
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
