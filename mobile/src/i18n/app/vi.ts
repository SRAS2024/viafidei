import type { AppDict, BaseDict } from "./en";
import { s1vi } from "./parts/s1/vi";
import { s2vi } from "./parts/s2/vi";
import { s3vi } from "./parts/s3/vi";
import { v12avi } from "./parts/v12a/vi";
import { v12bvi } from "./parts/v12b/vi";
import { v12cvi } from "./parts/v12c/vi";
import { v12dvi } from "./parts/v12d/vi";
import { v12evi } from "./parts/v12e/vi";
import { v13avi } from "./parts/v13a/vi";
import { v13bvi } from "./parts/v13b/vi";
import { v13cvi } from "./parts/v13c/vi";
import { v13dvi } from "./parts/v13d/vi";
import { v131avi } from "./parts/v131a/vi";
import { v131bvi } from "./parts/v131b/vi";
import { v14vi } from "./parts/v14/vi";
import { v14avi } from "./parts/v14a/vi";
import { v14bvi } from "./parts/v14b/vi";
import { v14cvi } from "./parts/v14c/vi";
import { v14dvi } from "./parts/v14d/vi";
import { v14evi } from "./parts/v14e/vi";
import { v14fvi } from "./parts/v14f/vi";
import { v14gvi } from "./parts/v14g/vi";
import { v14pathsvi } from "./parts/v14paths/vi";
import { v14hvi } from "./parts/v14h/vi";
import { v14netvi } from "./parts/v14net/vi";
import { v14keepvi } from "./parts/v14keep/vi";
import { v14formsvi } from "./parts/v14forms/vi";
import { v14voicevi } from "./parts/v14voice/vi";
import { v14wvi } from "./parts/v14w/vi";
import { v15svi } from "./parts/v15s/vi";
import { v15savevi } from "./parts/v15save/vi";
import { v15pavi } from "./parts/v15pa/vi";
import { v15datavi } from "./parts/v15data/vi";
import { v15inboxvi } from "./parts/v15inbox/vi";
import { v15parishvi } from "./parts/v15parish/vi";
import { v15fixsacvi } from "./parts/v15fixsac/vi";
import { v15fixpavi } from "./parts/v15fixpa/vi";
import { v15polishpavi } from "./parts/v15polishpa/vi";
import { v15polishdatavi } from "./parts/v15polishdata/vi";
import { v15r4polishvi } from "./parts/v15r4polish/vi";
import { v15r4offlinevi } from "./parts/v15r4offline/vi";
import { v15r5bellvi } from "./parts/v15r5bell/vi";
import { v15r7offlinevi } from "./parts/v15r7offline/vi";
import { v15r7enginevi } from "./parts/v15r7engine/vi";
import { v15r7polishvi } from "./parts/v15r7polish/vi";
import { v15r8quietvi } from "./parts/v15r8quiet/vi";

const base: BaseDict = {
  "tabs.today": "Hôm nay",
  "tabs.calendar": "Lịch",
  "nav.back": "Quay lại",
  "nav.close": "Đóng",
  "appearance.light": "Sáng",
  "appearance.dark": "Tối",
  "appearance.system": "Giống thiết bị",
  "language.followPhone": "Giống thiết bị",
  "loading.what": "Đang tải {what}",
  "offline.showingSaved": "Bạn đang ngoại tuyến. Đang hiển thị những gì đã lưu trên thiết bị này.",
  "offline.nothingSaved": "Bạn đang ngoại tuyến, và nội dung này chưa được lưu trên thiết bị này.",
  "offline.title": "Chưa lưu trên thiết bị này",
  "error.generic": "Đã xảy ra lỗi. Vui lòng thử lại.",
  "error.title": "Không mở được trang này",
  "error.retry": "Thử lại",
  "error.withdrawn": "Trang này không còn được xuất bản.",
  "notFound.title": "Không tìm thấy trang",
  "notFound.body": "Trang này không có trong Via Fidei. Có thể trang đã được chuyển đi.",
  "notFound.action": "Đến Hôm nay",
  "liturgical.label": "Màu phụng vụ",
  "liturgical.white": "Trắng",
  "liturgical.green": "Xanh lá",
  "liturgical.violet": "Tím",
  "liturgical.red": "Đỏ",
  "liturgical.rose": "Hồng",
  "liturgical.black": "Đen",
  "liturgical.gold": "Vàng kim",
  "liturgical.unknown": "Không có",
  "common.share": "Chia sẻ",
  "item.machineTranslated": "Một số phần của trang này là bản dịch máy.",
  "search.label": "Tìm trong Via Fidei",
  "common.opensBrowser": "Mở trong trình duyệt.",
  "blocks.mentionHint": "Mở lời kinh này.",
  "item.onThisPage": "Trên trang này",
  "item.jumpHint": "Chuyển đến phần này của trang.",
  "item.prayers": "Kinh nguyện",
  "item.related": "Liên quan",
  "item.fullText": "Đọc văn bản chính thức",
  "item.stepByStep": "Hướng dẫn từng bước",
  "item.shareHint": "Chia sẻ liên kết etviafidei.com của trang này.",
  "item.favoriteHint": "Lưu trang này vào Yêu thích trên thiết bị này.",
  "item.favorited": "Đã thêm {title} vào Yêu thích.",
  "item.unfavorited": "Đã xóa {title} khỏi Yêu thích.",
  "prayer.machine": "Bản dịch máy",
  "prayer.instruction": "Chỉ dẫn: {text}",
  "prayer.versicle": "Xướng: {text}",
  "prayer.response": "Đáp: {text}",
  "novena.intention": "Ý chỉ",
  "novena.prayersOfDay": "Kinh nguyện trong ngày",
  "novena.authorizedText": "Bản văn được phê chuẩn của {day}",
  "novena.authorizedTextShort": "Bản văn được phê chuẩn",
  "guide.steps": "{count} bước",
  "rosary.mysteries": "Các Mầu Nhiệm",
  "rosary.mystery": "Mầu nhiệm {n}: {name}",
  "rosary.fruit": "Hoa trái: {fruit}",
  "rosary.prayedOn": "{name}: đọc vào {days}.",
  "prayAlong.heading": "Cầu nguyện cùng",
  "readings.choose": "Chọn: {label}",
  "readings.noText":
    "Bản văn đã kiểm chứng của các bài đọc trong ngày này chưa có trong bản dịch thuộc phạm vi công cộng dùng ở đây. Các trích dẫn được ghi bên dưới.",
  "readings.douayCredit":
    "Bản văn Kinh Thánh: bản dịch Douay-Rheims (Challoner), thuộc phạm vi công cộng. Số câu của Sách Bài đọc được đối chiếu với cách đánh số Douay-Rheims (Vulgata).",
  "readings.sourceLink": "Bài đọc trong ngày: {source}",
  "today.prayerOfTheDay": "Lời kinh trong ngày",
  "today.refresh": "Kéo để làm mới",
  "search.exact": "Khớp chính xác",
  "search.more": "Thêm kết quả",
  "list.showMore": "Xem thêm",
  "list.shownOf": "{shown} / {total}",
  "list.moreFailed": "Không tải được trang tiếp theo. Vui lòng thử lại.",
  "list.empty": "Chưa có nội dung nào ở đây.",
  "list.filterBy": "Lọc: {title}",
  "list.filter": "Lọc",
  "history.readDocument": "Đọc văn kiện: {title}",
  "calendar.church": "Giáo hội",
  "calendar.churchHint": "Chọn Giáo hội có lịch được hiển thị.",
  "calendar.churchNote":
    "Hôm nay và Lịch theo Giáo hội bạn chọn. Nếu lịch riêng của một Giáo hội chưa có trong Via Fidei, ứng dụng sẽ nói rõ thay vì hiển thị ngày của Giáo hội khác.",
  "calendar.notAvailable": "Lịch của Giáo hội này chưa có trong Via Fidei.",
  "calendar.chooseDate": "Chọn ngày",
  "calendar.goToToday": "Về hôm nay",
  "calendar.alreadyToday": "Hôm nay đang được hiển thị.",
  "calendar.previousMonth": "Tháng trước",
  "calendar.nextMonth": "Tháng sau",
  "parish.mine": "Giáo xứ tôi",
  "parish.unpin": "Bỏ đặt làm giáo xứ của tôi",
  "parish.near": "Gần tôi",
  "parish.locationDenied":
    "Via Fidei không thấy được vị trí của bạn nên không thể liệt kê giáo xứ gần bạn. Bạn vẫn có thể tìm theo tên hoặc địa điểm bên dưới.",
  "parish.openSettings": "Mở Cài đặt",
  "parish.nearFound": "{count} giáo xứ gần bạn.",
  "parish.nearNone": "Không tìm thấy giáo xứ nào gần bạn.",
  "parish.widened": "Không có giáo xứ nào ở gần nên phạm vi tìm được mở rộng đến {km} km.",
  "parish.widenedAnywhere": "Không có giáo xứ nào trong vòng 800 km; đây là những nơi gần nhất.",
  "parish.search": "Tìm giáo xứ",
  "parish.address": "Địa chỉ",
  "parish.directions": "Chỉ đường",
  "parish.directionsHint": "Mở Bản đồ.",
  "parish.miles": "{n} dặm",
  "parish.km": "{n} km",
  "profile.reminders": "Lời nhắc",
  "profile.downloads": "Tải về để dùng ngoại tuyến",
  "profile.support": "Hỗ trợ",
  "profile.shareApp": "Chia sẻ Via Fidei",
  "profile.shareAppDetail": "Liên kết để tải Via Fidei",
  "profile.shareAppTitle": "Tải Via Fidei",
  "profile.prayerLanguageAuto": "Theo từng lời kinh",
  "profile.prayerLanguageNote":
    "Các lời kinh mở bằng ngôn ngữ này khi Via Fidei có. Tiếng Latinh và tiếng Hy Lạp là các bản văn Giáo hội lưu truyền.",
  "profile.speed": "Tốc độ",
  "profile.rate": "{rate}×",
  "favorites.onThisPhone":
    "Được lưu trên thiết bị này. Hãy đăng nhập để mục yêu thích theo bạn sang các thiết bị khác và trang web.",
  "favorites.empty":
    "Chưa có gì. Chọn “Yêu thích” ở bất kỳ lời kinh, vị thánh hay hướng dẫn nào để giữ ở đây.",
  "church.roman": "Rôma (Latinh)",
  "church.byzantine": "Byzantine",
  "church.maronite": "Maronite",
  "church.chaldean": "Canđê",
  "church.coptic": "Copt",
  "church.syro-malabar": "Syro-Malabar",
  "church.syro-malankara": "Syro-Malankara",
  "church.armenian": "Armenia",
  "church.ethiopic": "Ethiopia",
  "church.eritrean": "Eritrea",
  "church.melkite": "Melkite",
  "church.ukrainian": "Hy Lạp Ukraina",
  "church.ruthenian": "Ruthenia",
  "church.romanian": "Hy Lạp Romania",
  "church.greek": "Hy Lạp",
  "church.italo-albanian": "Ý-Albania",
  "church.hungarian": "Hy Lạp Hungary",
  "church.slovak": "Hy Lạp Slovakia",
  "church.bulgarian": "Hy Lạp Bulgaria",
  "church.croatian-serbian": "Hy Lạp Križevci (Croatia và Serbia)",
  "church.macedonian": "Hy Lạp Macedonia",
  "church.albanian": "Hy Lạp Albania",
  "church.belarusian": "Hy Lạp Belarus",
  "church.russian": "Hy Lạp Nga",
  "church.syriac": "Syriac",
  "account.offline": "Bạn đang ngoại tuyến. Hãy kết nối internet rồi thử lại.",
  "account.error.placeholderName": "Vui lòng nhập họ và tên thật của bạn.",
  "account.signedOut": "Bạn đã đăng xuất. Mục yêu thích vẫn ở trên thiết bị này.",
  "account.deleted":
    "Tài khoản của bạn đã bị xóa. Mục yêu thích, giáo xứ và lời nhắc của bạn cũng đã được xóa khỏi thiết bị này.",
  "account.syncNote":
    "Khi có tài khoản, mục yêu thích, cài đặt và Giáo xứ của tôi sẽ theo bạn trên các điện thoại khác và trên trang web.",
  "account.forgot.websiteNote":
    "Liên kết trong email sẽ mở trang web Via Fidei, nơi bạn chọn mật khẩu mới.",
  "account.age.invalid": "Vui lòng chọn tháng và năm sinh của bạn.",
  "account.agreementChanged": "Thỏa thuận Via Fidei vừa thay đổi. Vui lòng đọc và chấp nhận lại.",
  "account.agreementNotNow": "Để sau (đăng xuất khỏi tài khoản)",
  "account.agreementHeldSignedOut":
    "Bạn đã đăng xuất. Hãy chấp nhận Thỏa thuận Via Fidei khi đăng nhập để dùng tài khoản.",
  "account.agreementHeld":
    "Mục yêu thích và cài đặt của tài khoản tạm dừng cho đến khi bạn chấp nhận Thỏa thuận Via Fidei hiện hành.",
  "account.continue": "Tiếp tục",
  "account.keepAccount": "Giữ tài khoản của tôi",
  "prayAlong.waitingNetwork": "Mất kết nối. Cầu nguyện sẽ tiếp tục ngay khi có lại kết nối.",
  "prayAlong.offlineNotDownloaded":
    "Bạn đang ngoại tuyến và âm thanh của kinh này chưa được tải. Hãy tải trong Hồ sơ, Tải xuống, để cầu nguyện khi ngoại tuyến.",
  "profile.audioNoteLive": "Giọng đọc và tốc độ được dùng mỗi khi bạn cầu nguyện theo.",
  "reminders.denied": "Thông báo của Via Fidei đang tắt. Hãy bật trong Cài đặt để nhận lời nhắc.",
  "reminders.readings.detail":
    "Mỗi ngày lúc {time}, kèm bài đọc trong ngày của Giáo hội bạn. Khi bật, ứng dụng tải mỗi lần một tuần.",
  "reminders.readings.saved": "Đã lưu bài đọc trên thiết bị này cho {count} ngày.",
  "reminders.readings.title": "Bài đọc hôm nay",
  "reminders.readings.body": "Mở bài đọc trong ngày.",
  "reminders.saved": "Đã lưu lời nhắc.",
  "reminders.savedPrayer":
    "Đã lưu lời nhắc. Kinh đã vào mục yêu thích và đang được tải để dùng ngoại tuyến.",
  "reminders.kind.general": "Một phút cầu nguyện",
  "reminders.kind.rosary": "Kinh Mân Côi",
  "reminders.kind.chaplet": "Chuỗi Lòng Chúa Thương Xót",
  "reminders.kind.prayer": "Một kinh cụ thể",
  "reminders.body.general": "Một phút cầu nguyện cùng Via Fidei.",
  "reminders.body.rosary": "Đến giờ lần hạt Mân Côi.",
  "reminders.body.chaplet": "Đến giờ đọc Chuỗi Lòng Chúa Thương Xót.",
  "reminders.body.prayer": "Đến giờ cầu nguyện.",
  "reminders.body.hour": "Đến giờ đọc Giờ kinh này của Phụng vụ Giờ kinh.",
  "reminders.choosePrayer": "Chọn kinh",
  "reminders.howOften": "Bao lâu một lần",
  "reminders.daily": "Hằng ngày",
  "reminders.weekly": "Hằng tuần",
  "reminders.biweekly": "Hai tuần một lần",
  "reminders.onDay": "Ngày trong tuần",
  "reminders.time": "Giờ",
  "reminders.when.daily": "Hằng ngày lúc {time}",
  "reminders.when.weekly": "Mỗi {day} lúc {time}",
  "reminders.when.biweekly": "Hai tuần một lần vào {day} lúc {time}",
  "hours.office-of-readings": "Kinh Sách",
  "hours.morning": "Kinh Sáng",
  "hours.midmorning": "Giờ Ba",
  "hours.midday": "Giờ Sáu",
  "hours.midafternoon": "Giờ Chín",
  "hours.evening": "Kinh Chiều",
  "hours.night": "Kinh Tối",
  "hours.fullText": "Bản văn đầy đủ đã được phê chuẩn",
  "time.hour": "Giờ",
  "time.minutes": "Phút",
  "downloads.lede":
    "Các trang và âm thanh cầu nguyện được lưu trên thiết bị này, dùng được ở chế độ máy bay.",
  "downloads.empty":
    "Chưa tải gì. Hãy chọn “Tải để dùng ngoại tuyến” ở kinh, hướng dẫn hay tuần cửu nhật bất kỳ.",
  "downloads.total": "Đã tải {count}, tổng {size}",
  "downloads.withAudio": "Có âm thanh",
  "downloads.audioPending": "Âm thanh đang được chuẩn bị",
  "downloads.update": "Cập nhật {title}",
  "downloads.remove": "Xóa {title}",
  "downloads.removed": "Đã xóa {title} khỏi thiết bị này.",
  "downloads.updated": "{title} đã được cập nhật.",
  "downloads.failed": "Không tải được {title}. Hãy kiểm tra kết nối rồi thử lại.",
  "downloads.done": "Đã tải {title} để dùng ngoại tuyến.",
  "downloads.download": "Tải để dùng ngoại tuyến",
  "downloads.downloadHint": "Lưu trang này và âm thanh của nó trên thiết bị này.",
  "downloads.saved": "Đã tải",
  "downloads.savedHint": "Mở mục tải xuống.",
  "downloads.airplane":
    "Các trang đã tải vẫn mở được và cầu nguyện cùng bạn ở chế độ máy bay. Via Fidei kiểm tra thay đổi khoảng mỗi tuần một lần.",
  "prayAlong.otherVoiceOffline":
    "Bạn đang ngoại tuyến, nên lời cầu nguyện này phát bằng giọng đã tải xuống. Lời cầu nguyện sẽ được tải lại bằng giọng bạn chọn khi bạn có mạng trở lại.",
  "account.agreementUnreachable":
    "Không tải được Thỏa thuận Via Fidei, nên tài khoản chưa được tạo. Hãy kiểm tra kết nối và thử lại.",
  "reminders.exact.note":
    "Lời nhắc có thể đến trễ vài phút trên thiết bị này. Để nhận đúng giờ, hãy cho phép “Chuông báo và lời nhắc” cho Via Fidei.",
  "reminders.exact.allow": "Cho phép đúng giờ",
  "reminders.exact.on": "Lời nhắc sẽ đến đúng giờ.",
  "account.age.notChosen": "Chưa chọn",
  "sources.forLede":
    "Các nguồn mà trang này dựa vào, cùng các trang đã đọc và giấy phép của từng nguồn.",
  "sources.none": "Trang này chưa có nguồn nào được liệt kê.",
  "reminders.readings.unavailable": "Bài đọc hằng ngày chưa có cho Giáo hội này.",
  "favorites.synced":
    "Được lưu trong tài khoản của bạn: mục yêu thích theo bạn sang các thiết bị khác và trang web.",
  "favorites.withdrawn": "Không còn trong danh sách.",
  "favorites.removeFromFavorites": "Xóa khỏi mục yêu thích",
  "favorites.removeShort": "Xóa",
  "favorites.removeNamed": "Xóa {title} khỏi mục yêu thích",
  "favorites.removed": "Đã xóa {title} khỏi mục yêu thích.",
  "a11y.collapsed": "đã thu gọn",
  "a11y.openHint": "Mở ra ngay tại trang này.",
  "a11y.closeHint": "Thu gọn lại.",
  "account.checkThisBox": "Hãy đánh dấu ô này để tiếp tục.",
  "account.delete.onThisPhone":
    "Trên thiết bị này, Via Fidei cũng xóa mục yêu thích, giáo xứ, lời nhắc, cùng ngôn ngữ kinh nguyện, giọng đọc và tốc độ của bạn. Giao diện, ngôn ngữ và các mục đã tải về vẫn được giữ.",
  "account.error.networkHeld":
    "Có quá nhiều mật khẩu sai được nhập từ mạng này, nên việc đăng nhập từ mạng này tạm dừng {duration}. Tài khoản của bạn không bị khóa. Để đăng nhập ngay, hãy đặt lại mật khẩu, hoặc thử lại bằng một mạng khác, chẳng hạn như dữ liệu di động.",
  "account.networkHeld.minutes.one": "trong {count} phút",
  "account.networkHeld.minutes.few": "trong {count} phút",
  "account.networkHeld.minutes.many": "trong {count} phút",
  "account.networkHeld.minutes.other": "trong {count} phút",
  "account.networkHeld.minutes.unknown": "trong vài phút",
  "parish.withdrawn.mine": "Giáo xứ của bạn, {name}, không còn trong danh bạ.",
  "parish.withdrawn.page": "Giáo xứ này không còn trong danh bạ.",
  "parish.withdrawn.reason.closed": "Giáo xứ đã đóng cửa.",
  "parish.withdrawn.reason.not_in_communion":
    "Giáo xứ này không hiệp thông trọn vẹn với Giáo hội Công giáo.",
  "parish.withdrawn.reason.not_catholic": "Đây không phải là nhà thờ Công giáo.",
  "parish.withdrawn.reason.duplicate": "Giáo xứ này bị liệt kê hai lần.",
  "parish.withdrawn.choose": "Chọn giáo xứ khác",
  "parish.withdrawn.chooseHint": "Chuyển đến “Tìm giáo xứ”.",
  "parish.withdrawn.dismiss": "Bỏ qua",
  "parish.withdrawn.dismissHint":
    "Ẩn thông báo này. “Giáo xứ tôi” sẽ để trống cho đến khi bạn chọn một giáo xứ.",
  "parish.withdrawn.dismissed": "Đã ẩn thông báo.",
  "parish.moved": "{old} nay được liệt kê là {new}.",
  "prayAlong.pauseShort": "Tạm dừng",
  "prayAlong.resumeShort": "Tiếp tục",
  "prayAlong.stopShort": "Dừng",
  "downloads.updateShort": "Cập nhật",
  "downloads.removeShort": "Xóa",
};

export const vi: AppDict = {
  ...base,
  ...s1vi,
  ...s2vi,
  ...s3vi,
  ...v12avi,
  ...v12bvi,
  ...v12cvi,
  ...v12dvi,
  ...v12evi,
  ...v13avi,
  ...v13bvi,
  ...v13cvi,
  ...v13dvi,
  ...v131avi,
  ...v131bvi,
  ...v14vi,
  ...v14avi,
  ...v14bvi,
  ...v14cvi,
  ...v14dvi,
  ...v14evi,
  ...v14fvi,
  ...v14gvi,
  ...v14pathsvi,
  ...v14hvi,
  ...v14netvi,
  ...v14keepvi,
  ...v14formsvi,
  ...v14voicevi,
  ...v14wvi,
  ...v15svi,
  ...v15savevi,
  ...v15pavi,
  ...v15datavi,
  ...v15inboxvi,
  ...v15parishvi,
  ...v15fixsacvi,
  ...v15fixpavi,
  ...v15polishpavi,
  ...v15polishdatavi,
  ...v15r4polishvi,
  ...v15r4offlinevi,
  ...v15r5bellvi,
  ...v15r7offlinevi,
  ...v15r7enginevi,
  ...v15r7polishvi,
  ...v15r8quietvi,
};
