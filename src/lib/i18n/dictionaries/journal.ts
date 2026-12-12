import type { Locale } from "../locales";
import type { Dict } from "./types";

/**
 * The journal's and the favorites' later words, in all twelve site languages: the writing
 * form's formatting marks, what is said once an entry has been deleted or could not be, or was
 * changed elsewhere while its form was open, and the favorites' introduction, count and empty
 * lists. The older words are in each language's own file. Kept in one file and merged over
 * each locale in ./index.ts, as ./goals is.
 *
 * The marks in `profile.journal.placeholder` (** _ ## > -) are what the journal's formatting
 * reads, so they are the same everywhere. `{name}` is an entry's title.
 */
export const JOURNAL_STRINGS: Record<Locale, Dict> = {
  en: {
    "profile.journal.placeholder":
      "Write freely. To format: **bold**, _italic_, ## heading, > quotation, - list.",
    "profile.journal.format.group": "Formatting",
    "profile.journal.format.bold": "Bold",
    "profile.journal.format.italic": "Italic",
    "profile.journal.format.heading": "Heading",
    "profile.journal.format.quote": "Quotation",
    "profile.journal.format.bullets": "Bulleted list",
    "profile.journal.format.numbers": "Numbered list",
    "profile.journal.deleted": "“{name}” has been deleted.",
    "profile.journal.deleteFailed": "Could not delete this entry. Please try again.",
    "profile.journal.changedElsewhere":
      "This entry was changed elsewhere too. What you wrote is still here, and the newer version has not been replaced.",
    "profile.journal.goneElsewhere":
      "This entry is no longer in your journal. What you wrote is still here, and you can save it as a new entry.",
    "profile.journal.saveAsNew": "Save mine as a new entry",
    "profile.journal.savedAsNew": "Saved as a new entry.",
    "profile.favorites.intro": "Everything you have favorited, which you can filter by type.",
    "profile.favorites.count.one": "{count} favorite",
    "profile.favorites.count.other": "{count} favorites",
    "profile.favorites.empty":
      "You have not favorited anything yet. Press “Favorite” on any prayer, saint, devotion, apparition, novena or parish to keep it here.",
    "profile.favorites.emptyFilter": "No favorites of this type.",
  },
  es: {
    "profile.journal.placeholder":
      "Escribe con libertad. Para dar formato: **negrita**, _cursiva_, ## encabezado, > cita, - lista.",
    "profile.journal.format.group": "Formato",
    "profile.journal.format.bold": "Negrita",
    "profile.journal.format.italic": "Cursiva",
    "profile.journal.format.heading": "Encabezado",
    "profile.journal.format.quote": "Cita",
    "profile.journal.format.bullets": "Lista con viñetas",
    "profile.journal.format.numbers": "Lista numerada",
    "profile.journal.deleted": "La entrada «{name}» se ha eliminado.",
    "profile.journal.deleteFailed": "No se pudo eliminar esta entrada. Inténtalo de nuevo.",
    "profile.journal.changedElsewhere":
      "Esta entrada también se ha cambiado en otro lugar. Lo que escribiste sigue aquí y la versión más reciente no se ha reemplazado.",
    "profile.journal.goneElsewhere":
      "Esta entrada ya no está en tu diario. Lo que escribiste sigue aquí y puedes guardarlo como una entrada nueva.",
    "profile.journal.saveAsNew": "Guardar mi versión como una entrada nueva",
    "profile.journal.savedAsNew": "Se ha guardado como una entrada nueva.",
    "profile.favorites.intro":
      "Todo lo que has añadido a tus favoritos, que puedes filtrar por tipo.",
    "profile.favorites.count.one": "{count} favorito",
    "profile.favorites.count.other": "{count} favoritos",
    "profile.favorites.empty":
      "Todavía no tienes favoritos. Pulsa «Favorito» en cualquier oración, santo, devoción, aparición, novena o parroquia para guardarlos aquí.",
    "profile.favorites.emptyFilter": "No tienes favoritos de este tipo.",
  },
  fr: {
    "profile.journal.placeholder":
      "Écrivez librement. Pour la mise en forme : **gras**, _italique_, ## intertitre, > citation, - liste.",
    "profile.journal.format.group": "Mise en forme",
    "profile.journal.format.bold": "Gras",
    "profile.journal.format.italic": "Italique",
    "profile.journal.format.heading": "Intertitre",
    "profile.journal.format.quote": "Citation",
    "profile.journal.format.bullets": "Liste à puces",
    "profile.journal.format.numbers": "Liste numérotée",
    "profile.journal.deleted": "L’entrée « {name} » a été supprimée.",
    "profile.journal.deleteFailed": "Impossible de supprimer cette entrée. Veuillez réessayer.",
    "profile.journal.changedElsewhere":
      "Cette entrée a aussi été modifiée ailleurs. Votre texte est toujours ici, et la version plus récente n’a pas été remplacée.",
    "profile.journal.goneElsewhere":
      "Cette entrée n’est plus dans votre journal. Votre texte est toujours ici, et vous pouvez l’enregistrer comme nouvelle entrée.",
    "profile.journal.saveAsNew": "Enregistrer ma version comme nouvelle entrée",
    "profile.journal.savedAsNew": "Enregistrée comme nouvelle entrée.",
    "profile.favorites.intro":
      "Tout ce que vous avez ajouté à vos favoris, que vous pouvez filtrer par type.",
    "profile.favorites.count.one": "{count} favori",
    "profile.favorites.count.other": "{count} favoris",
    "profile.favorites.empty":
      "Vous n’avez pas encore de favoris. Appuyez sur « Favori » pour une prière, un saint, une dévotion, une apparition, une neuvaine ou une paroisse afin de les retrouver ici.",
    "profile.favorites.emptyFilter": "Vous n’avez pas de favoris de ce type.",
  },
  it: {
    "profile.journal.placeholder":
      "Scrivi liberamente. Per formattare: **grassetto**, _corsivo_, ## intestazione, > citazione, - elenco.",
    "profile.journal.format.group": "Formattazione",
    "profile.journal.format.bold": "Grassetto",
    "profile.journal.format.italic": "Corsivo",
    "profile.journal.format.heading": "Intestazione",
    "profile.journal.format.quote": "Citazione",
    "profile.journal.format.bullets": "Elenco puntato",
    "profile.journal.format.numbers": "Elenco numerato",
    "profile.journal.deleted": "La voce «{name}» è stata eliminata.",
    "profile.journal.deleteFailed": "Impossibile eliminare questa voce. Riprova.",
    "profile.journal.changedElsewhere":
      "Questa voce è stata modificata anche altrove. Ciò che hai scritto è ancora qui, e la versione più recente non è stata sostituita.",
    "profile.journal.goneElsewhere":
      "Questa voce non è più nel tuo diario. Ciò che hai scritto è ancora qui, e puoi salvarlo come nuova voce.",
    "profile.journal.saveAsNew": "Salva la mia versione come nuova voce",
    "profile.journal.savedAsNew": "Salvata come nuova voce.",
    "profile.favorites.intro":
      "Tutto ciò che hai aggiunto ai preferiti, che puoi filtrare per tipo.",
    "profile.favorites.count.one": "{count} preferito",
    "profile.favorites.count.other": "{count} preferiti",
    "profile.favorites.empty":
      "Non hai ancora preferiti. Premi «Preferito» su una preghiera, un santo, una devozione, un’apparizione, una novena o una parrocchia per ritrovarli qui.",
    "profile.favorites.emptyFilter": "Non hai preferiti di questo tipo.",
  },
  de: {
    "profile.journal.placeholder":
      "Schreiben Sie, was Sie bewegt. Zum Formatieren: **fett**, _kursiv_, ## Überschrift, > Zitat, - Liste.",
    "profile.journal.format.group": "Formatierung",
    "profile.journal.format.bold": "Fett",
    "profile.journal.format.italic": "Kursiv",
    "profile.journal.format.heading": "Überschrift",
    "profile.journal.format.quote": "Zitat",
    "profile.journal.format.bullets": "Aufzählung",
    "profile.journal.format.numbers": "Nummerierte Liste",
    "profile.journal.deleted": "Der Eintrag „{name}“ wurde gelöscht.",
    "profile.journal.deleteFailed":
      "Dieser Eintrag konnte nicht gelöscht werden. Bitte versuchen Sie es erneut.",
    "profile.journal.changedElsewhere":
      "Dieser Eintrag wurde auch anderswo geändert. Ihr Text ist noch hier, und die neuere Fassung wurde nicht ersetzt.",
    "profile.journal.goneElsewhere":
      "Dieser Eintrag ist nicht mehr in Ihrem Tagebuch. Ihr Text ist noch hier, und Sie können ihn als neuen Eintrag speichern.",
    "profile.journal.saveAsNew": "Meine Fassung als neuen Eintrag speichern",
    "profile.journal.savedAsNew": "Als neuer Eintrag gespeichert.",
    "profile.favorites.intro":
      "Alles, was Sie zu Ihren Favoriten hinzugefügt haben; Sie können es nach Art filtern.",
    "profile.favorites.count.one": "{count} Favorit",
    "profile.favorites.count.other": "{count} Favoriten",
    "profile.favorites.empty":
      "Sie haben noch keine Favoriten. Drücken Sie bei einem Gebet, einem Heiligen, einer Andacht, einer Erscheinung, einer Novene oder einer Pfarrei auf „Favorit“, um sie hier wiederzufinden.",
    "profile.favorites.emptyFilter": "Sie haben keine Favoriten dieser Art.",
  },
  pt: {
    "profile.journal.placeholder":
      "Escreva livremente. Para formatar: **negrito**, _itálico_, ## subtítulo, > citação, - lista.",
    "profile.journal.format.group": "Formatação",
    "profile.journal.format.bold": "Negrito",
    "profile.journal.format.italic": "Itálico",
    "profile.journal.format.heading": "Subtítulo",
    "profile.journal.format.quote": "Citação",
    "profile.journal.format.bullets": "Lista com marcadores",
    "profile.journal.format.numbers": "Lista numerada",
    "profile.journal.deleted": "A anotação “{name}” foi excluída.",
    "profile.journal.deleteFailed": "Não foi possível excluir esta anotação. Tente novamente.",
    "profile.journal.changedElsewhere":
      "Esta anotação também foi alterada em outro lugar. O que você escreveu continua aqui, e a versão mais recente não foi substituída.",
    "profile.journal.goneElsewhere":
      "Esta anotação não está mais no seu diário. O que você escreveu continua aqui, e você pode salvá-lo como uma nova anotação.",
    "profile.journal.saveAsNew": "Salvar a minha versão como uma nova anotação",
    "profile.journal.savedAsNew": "Salva como uma nova anotação.",
    "profile.favorites.intro":
      "Tudo o que você adicionou aos favoritos, que pode ser filtrado por tipo.",
    "profile.favorites.count.one": "{count} favorito",
    "profile.favorites.count.other": "{count} favoritos",
    "profile.favorites.empty":
      "Você ainda não tem favoritos. Pressione “Favorito” em qualquer oração, santo, devoção, aparição, novena ou paróquia para guardá-los aqui.",
    "profile.favorites.emptyFilter": "Você não tem favoritos deste tipo.",
  },
  pl: {
    "profile.journal.placeholder":
      "Pisz swobodnie. Formatowanie: **pogrubienie**, _kursywa_, ## nagłówek, > cytat, - lista.",
    "profile.journal.format.group": "Formatowanie",
    "profile.journal.format.bold": "Pogrubienie",
    "profile.journal.format.italic": "Kursywa",
    "profile.journal.format.heading": "Nagłówek",
    "profile.journal.format.quote": "Cytat",
    "profile.journal.format.bullets": "Lista punktowana",
    "profile.journal.format.numbers": "Lista numerowana",
    "profile.journal.deleted": "Wpis „{name}” został usunięty.",
    "profile.journal.deleteFailed": "Nie udało się usunąć tego wpisu. Spróbuj ponownie.",
    "profile.journal.changedElsewhere":
      "Ten wpis zmieniono także gdzie indziej. Twój tekst nadal tu jest, a nowsza wersja nie została zastąpiona.",
    "profile.journal.goneElsewhere":
      "Tego wpisu nie ma już w Twoim dzienniku. Twój tekst nadal tu jest i możesz go zapisać jako nowy wpis.",
    "profile.journal.saveAsNew": "Zapisz moją wersję jako nowy wpis",
    "profile.journal.savedAsNew": "Zapisano jako nowy wpis.",
    "profile.favorites.intro":
      "Wszystko, co jest w Twoich ulubionych; możesz to filtrować według rodzaju.",
    "profile.favorites.count.one": "{count} ulubiona pozycja",
    "profile.favorites.count.few": "{count} ulubione pozycje",
    "profile.favorites.count.many": "{count} ulubionych pozycji",
    "profile.favorites.count.other": "{count} ulubionej pozycji",
    "profile.favorites.empty":
      "Nie masz jeszcze nic w ulubionych. Naciśnij „Do ulubionych” przy dowolnej modlitwie, świętym, nabożeństwie, objawieniu, nowennie lub parafii, aby znaleźć je tutaj.",
    "profile.favorites.emptyFilter": "W ulubionych nie ma pozycji tego rodzaju.",
  },
  la: {
    "profile.journal.placeholder":
      "Libere scribe. Ad textum formandum: **litterae crassae**, _litterae cursivae_, ## caput, > locus laudatus, - index.",
    "profile.journal.format.group": "Forma textus",
    "profile.journal.format.bold": "Litterae crassae",
    "profile.journal.format.italic": "Litterae cursivae",
    "profile.journal.format.heading": "Caput",
    "profile.journal.format.quote": "Locus laudatus",
    "profile.journal.format.bullets": "Index punctis notatus",
    "profile.journal.format.numbers": "Index numeris notatus",
    "profile.journal.deleted": "Scriptum «{name}» deletum est.",
    "profile.journal.deleteFailed": "Hoc scriptum deleri non potuit. Iterum conare.",
    "profile.journal.changedElsewhere":
      "Hoc scriptum alibi quoque mutatum est. Quod scripsisti adhuc hic manet, neque textus recentior mutatus est.",
    "profile.journal.goneElsewhere":
      "Hoc scriptum non iam in commentariis tuis est. Quod scripsisti adhuc hic manet, et ut novum scriptum servare potes.",
    "profile.journal.saveAsNew": "Serva textum meum ut novum scriptum",
    "profile.journal.savedAsNew": "Servatum est ut novum scriptum.",
    "profile.favorites.intro": "Omnia quae inter dilecta posuisti, quae per genus eligere potes.",
    "profile.favorites.count.one": "{count} dilectum",
    "profile.favorites.count.other": "{count} dilecta",
    "profile.favorites.empty":
      "Nondum quidquam inter dilecta posuisti. Preme «Ad dilecta» in pagina orationis, sancti, devotionis, apparitionis, novendialis vel paroeciae, ut eam hic invenias.",
    "profile.favorites.emptyFilter": "Nulla dilecta huius generis habes.",
  },
  tl: {
    "profile.journal.placeholder":
      "Malayang sumulat. Para sa ayos ng teksto: **bold**, _italic_, ## pamagat ng bahagi, > sipi, - listahan.",
    "profile.journal.format.group": "Ayos ng teksto",
    "profile.journal.format.bold": "Bold",
    "profile.journal.format.italic": "Italic",
    "profile.journal.format.heading": "Pamagat ng bahagi",
    "profile.journal.format.quote": "Sipi",
    "profile.journal.format.bullets": "Listahang may bullet",
    "profile.journal.format.numbers": "Listahang may numero",
    "profile.journal.deleted": "Nabura na ang talang “{name}”.",
    "profile.journal.deleteFailed": "Hindi nabura ang talang ito. Pakisubukang muli.",
    "profile.journal.changedElsewhere":
      "Binago rin sa ibang lugar ang talang ito. Narito pa rin ang isinulat mo, at hindi napalitan ang mas bagong bersiyon.",
    "profile.journal.goneElsewhere":
      "Wala na sa iyong talaarawan ang talang ito. Narito pa rin ang isinulat mo, at maaari mo itong i-save bilang bagong tala.",
    "profile.journal.saveAsNew": "I-save ang bersiyon ko bilang bagong tala",
    "profile.journal.savedAsNew": "Na-save bilang bagong tala.",
    "profile.favorites.intro":
      "Lahat ng idinagdag mo sa iyong mga paborito, na masasala mo ayon sa uri.",
    "profile.favorites.count.one": "{count} paborito",
    "profile.favorites.count.other": "{count} na paborito",
    "profile.favorites.empty":
      "Wala ka pang paborito. Pindutin ang “Paborito” sa anumang panalangin, santo, debosyon, aparisyon, nobena, o parokya para mapunta ito rito.",
    "profile.favorites.emptyFilter": "Wala kang paborito na ganitong uri.",
  },
  vi: {
    "profile.journal.placeholder":
      "Hãy viết tự do. Để định dạng: **chữ đậm**, _chữ nghiêng_, ## tiêu đề mục, > trích dẫn, - danh sách.",
    "profile.journal.format.group": "Định dạng",
    "profile.journal.format.bold": "Chữ đậm",
    "profile.journal.format.italic": "Chữ nghiêng",
    "profile.journal.format.heading": "Tiêu đề mục",
    "profile.journal.format.quote": "Trích dẫn",
    "profile.journal.format.bullets": "Danh sách gạch đầu dòng",
    "profile.journal.format.numbers": "Danh sách đánh số",
    "profile.journal.deleted": "Đã xóa bài viết “{name}”.",
    "profile.journal.deleteFailed": "Không thể xóa bài viết này. Vui lòng thử lại.",
    "profile.journal.changedElsewhere":
      "Bài viết này cũng đã được thay đổi ở nơi khác. Những gì bạn viết vẫn còn ở đây, và phiên bản mới hơn không bị thay thế.",
    "profile.journal.goneElsewhere":
      "Bài viết này không còn trong nhật ký của bạn. Những gì bạn viết vẫn còn ở đây, và bạn có thể lưu thành bài viết mới.",
    "profile.journal.saveAsNew": "Lưu phiên bản của tôi thành bài viết mới",
    "profile.journal.savedAsNew": "Đã lưu thành bài viết mới.",
    "profile.favorites.intro": "Tất cả những gì bạn đã yêu thích, có thể lọc theo loại.",
    "profile.favorites.count.other": "{count} mục yêu thích",
    "profile.favorites.empty":
      "Bạn chưa có mục yêu thích nào. Hãy nhấn “Yêu thích” ở bất kỳ kinh nguyện, vị thánh, lòng sùng kính, cuộc hiện ra, tuần cửu nhật hoặc giáo xứ nào để lưu vào đây.",
    "profile.favorites.emptyFilter": "Bạn chưa có mục yêu thích nào thuộc loại này.",
  },
  ko: {
    "profile.journal.placeholder":
      "자유롭게 써 보세요. 서식: **굵게**, _기울임꼴_, ## 소제목, > 인용문, - 목록",
    "profile.journal.format.group": "서식",
    "profile.journal.format.bold": "굵게",
    "profile.journal.format.italic": "기울임꼴",
    "profile.journal.format.heading": "소제목",
    "profile.journal.format.quote": "인용문",
    "profile.journal.format.bullets": "글머리 기호 목록",
    "profile.journal.format.numbers": "번호 매기기 목록",
    "profile.journal.deleted": "“{name}” 글을 삭제했습니다.",
    "profile.journal.deleteFailed": "이 글을 삭제하지 못했습니다. 다시 시도해 주세요.",
    "profile.journal.changedElsewhere":
      "이 글은 다른 곳에서도 변경되었습니다. 작성한 내용은 그대로 있으며, 더 최근 버전도 바뀌지 않았습니다.",
    "profile.journal.goneElsewhere":
      "이 글은 더 이상 일기에 없습니다. 작성한 내용은 그대로 있으며, 새 글로 저장할 수 있습니다.",
    "profile.journal.saveAsNew": "내 버전을 새 글로 저장",
    "profile.journal.savedAsNew": "새 글로 저장했습니다.",
    "profile.favorites.intro": "즐겨찾기에 추가한 모든 항목입니다. 종류별로 거를 수 있습니다.",
    "profile.favorites.count.other": "즐겨찾기 {count}개",
    "profile.favorites.empty":
      "아직 즐겨찾기가 없습니다. 기도문, 성인, 신심, 발현, 9일 기도, 본당에서 ‘즐겨찾기’를 누르면 여기에 모입니다.",
    "profile.favorites.emptyFilter": "이 종류의 즐겨찾기가 없습니다.",
  },
  zh: {
    "profile.journal.placeholder":
      "请自由书写。格式标记：**粗体**、_斜体_、## 小标题、> 引文、- 列表。",
    "profile.journal.format.group": "格式",
    "profile.journal.format.bold": "粗体",
    "profile.journal.format.italic": "斜体",
    "profile.journal.format.heading": "小标题",
    "profile.journal.format.quote": "引文",
    "profile.journal.format.bullets": "项目符号列表",
    "profile.journal.format.numbers": "编号列表",
    "profile.journal.deleted": "记录“{name}”已删除。",
    "profile.journal.deleteFailed": "无法删除此记录，请重试。",
    "profile.journal.changedElsewhere":
      "这条记录在别处也被更改过。您写的内容仍在此处，较新的版本没有被替换。",
    "profile.journal.goneElsewhere":
      "这条记录已不在您的日记中。您写的内容仍在此处，您可以将其保存为新记录。",
    "profile.journal.saveAsNew": "将我的版本保存为新记录",
    "profile.journal.savedAsNew": "已保存为新记录。",
    "profile.favorites.intro": "您收藏的所有内容，可按类型筛选。",
    "profile.favorites.count.other": "{count} 项收藏",
    "profile.favorites.empty":
      "您还没有收藏任何内容。在任意祈祷文、圣人、敬礼、显现、九日敬礼或堂区页面按“收藏”，即可在此找到。",
    "profile.favorites.emptyFilter": "您没有此类收藏。",
  },
};
