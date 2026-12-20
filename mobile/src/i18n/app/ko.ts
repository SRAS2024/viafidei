import type { AppDict, BaseDict } from "./en";
import { s1ko } from "./parts/s1/ko";
import { s2ko } from "./parts/s2/ko";
import { s3ko } from "./parts/s3/ko";
import { v12ako } from "./parts/v12a/ko";
import { v12bko } from "./parts/v12b/ko";
import { v12cko } from "./parts/v12c/ko";
import { v12dko } from "./parts/v12d/ko";
import { v12eko } from "./parts/v12e/ko";
import { v13ako } from "./parts/v13a/ko";
import { v13bko } from "./parts/v13b/ko";
import { v13cko } from "./parts/v13c/ko";
import { v13dko } from "./parts/v13d/ko";
import { v131ako } from "./parts/v131a/ko";
import { v131bko } from "./parts/v131b/ko";
import { v14ko } from "./parts/v14/ko";
import { v14ako } from "./parts/v14a/ko";
import { v14bko } from "./parts/v14b/ko";
import { v14cko } from "./parts/v14c/ko";
import { v14dko } from "./parts/v14d/ko";
import { v14eko } from "./parts/v14e/ko";
import { v14fko } from "./parts/v14f/ko";
import { v14gko } from "./parts/v14g/ko";
import { v14pathsko } from "./parts/v14paths/ko";
import { v14hko } from "./parts/v14h/ko";
import { v14netko } from "./parts/v14net/ko";
import { v14keepko } from "./parts/v14keep/ko";
import { v14formsko } from "./parts/v14forms/ko";
import { v14voiceko } from "./parts/v14voice/ko";
import { v14wko } from "./parts/v14w/ko";
import { v15sko } from "./parts/v15s/ko";
import { v15saveko } from "./parts/v15save/ko";
import { v15pako } from "./parts/v15pa/ko";
import { v15datako } from "./parts/v15data/ko";
import { v15inboxko } from "./parts/v15inbox/ko";
import { v15parishko } from "./parts/v15parish/ko";
import { v15fixsacko } from "./parts/v15fixsac/ko";
import { v15fixpako } from "./parts/v15fixpa/ko";
import { v15polishpako } from "./parts/v15polishpa/ko";
import { v15polishdatako } from "./parts/v15polishdata/ko";
import { v15r4polishko } from "./parts/v15r4polish/ko";
import { v15r4offlineko } from "./parts/v15r4offline/ko";
import { v15r5bellko } from "./parts/v15r5bell/ko";
import { v15r7offlineko } from "./parts/v15r7offline/ko";
import { v15r7engineko } from "./parts/v15r7engine/ko";
import { v15r7polishko } from "./parts/v15r7polish/ko";
import { v15r8quietko } from "./parts/v15r8quiet/ko";

const base: BaseDict = {
  "tabs.today": "오늘",
  "tabs.calendar": "전례력",
  "nav.back": "뒤로",
  "nav.close": "닫기",
  "appearance.light": "밝게",
  "appearance.dark": "어둡게",
  "appearance.system": "기기와 같게",
  "language.followPhone": "기기와 같게",
  "loading.what": "{what} 로드 중",
  "offline.showingSaved": "오프라인 상태입니다. 이 기기에 저장된 내용을 보여 줍니다.",
  "offline.nothingSaved": "오프라인 상태이며, 이 내용은 아직 이 기기에 저장되지 않았습니다.",
  "offline.title": "이 기기에 저장되지 않음",
  "error.generic": "문제가 발생했습니다. 다시 시도해 주세요.",
  "error.title": "이 페이지를 열 수 없습니다",
  "error.retry": "다시 시도",
  "error.withdrawn": "이 페이지는 더 이상 게시되지 않습니다.",
  "notFound.title": "페이지를 찾을 수 없음",
  "notFound.body": "이 페이지는 Via Fidei에 없습니다. 옮겨졌을 수 있습니다.",
  "notFound.action": "오늘로 가기",
  "liturgical.label": "전례 색",
  "liturgical.white": "백색",
  "liturgical.green": "녹색",
  "liturgical.violet": "자색",
  "liturgical.red": "홍색",
  "liturgical.rose": "장미색",
  "liturgical.black": "흑색",
  "liturgical.gold": "금색",
  "liturgical.unknown": "표시 없음",
  "common.share": "공유",
  "item.machineTranslated": "이 페이지의 일부는 기계 번역입니다.",
  "search.label": "Via Fidei 검색",
  "common.opensBrowser": "브라우저에서 열립니다.",
  "blocks.mentionHint": "이 기도문을 엽니다.",
  "item.onThisPage": "이 페이지에서",
  "item.jumpHint": "페이지의 이 부분으로 이동합니다.",
  "item.prayers": "기도문",
  "item.related": "관련 항목",
  "item.fullText": "공식 본문 읽기",
  "item.stepByStep": "단계별 안내",
  "item.shareHint": "이 페이지의 etviafidei.com 링크를 공유합니다.",
  "item.favoriteHint": "이 기기의 즐겨찾기에 이 페이지를 보관합니다.",
  "item.favorited": "{title}을(를) 즐겨찾기에 추가했습니다.",
  "item.unfavorited": "{title}을(를) 즐겨찾기에서 삭제했습니다.",
  "prayer.machine": "기계 번역",
  "prayer.instruction": "안내: {text}",
  "prayer.versicle": "계: {text}",
  "prayer.response": "응: {text}",
  "novena.intention": "지향",
  "novena.prayersOfDay": "그날의 기도",
  "novena.authorizedText": "{day} 승인된 본문",
  "novena.authorizedTextShort": "승인된 본문",
  "guide.steps": "{count}단계",
  "rosary.mysteries": "신비",
  "rosary.mystery": "{n}단: {name}",
  "rosary.fruit": "열매: {fruit}",
  "rosary.prayedOn": "{name}: {days}에 바칩니다.",
  "prayAlong.heading": "함께 기도하기",
  "readings.choose": "선택: {label}",
  "readings.noText":
    "이날 독서의 검증된 본문은 여기서 사용하는 공유 저작물 번역본에 아직 없습니다. 아래에 성경 구절 위치를 표시합니다.",
  "readings.douayCredit":
    "성경 본문: 공유 저작물인 두에-랭스(챌로너) 번역본. 독서집의 절 번호는 두에-랭스(불가타) 번호에 맞추었습니다.",
  "readings.sourceLink": "이날의 독서: {source}",
  "today.prayerOfTheDay": "이날의 기도",
  "today.refresh": "당겨서 새로 고침",
  "search.exact": "정확히 일치",
  "search.more": "더 많은 결과",
  "list.showMore": "더 보기",
  "list.shownOf": "{total}개 중 {shown}개",
  "list.moreFailed": "다음 페이지를 불러오지 못했습니다. 다시 시도해 주세요.",
  "list.empty": "아직 게시된 내용이 없습니다.",
  "list.filterBy": "필터: {title}",
  "list.filter": "필터",
  "history.readDocument": "문헌 읽기: {title}",
  "calendar.church": "교회",
  "calendar.churchHint": "표시할 전례력의 교회를 선택합니다.",
  "calendar.churchNote":
    "오늘과 전례력은 선택한 교회를 따릅니다. 어떤 교회의 고유 전례력이 아직 Via Fidei에 없으면 다른 교회의 날을 보여 주지 않고 그렇게 알려 드립니다.",
  "calendar.notAvailable": "이 교회의 전례력은 아직 Via Fidei에 없습니다.",
  "calendar.chooseDate": "날짜 선택",
  "calendar.goToToday": "오늘로 이동",
  "calendar.alreadyToday": "이미 오늘이 표시되어 있습니다.",
  "calendar.previousMonth": "이전 달",
  "calendar.nextMonth": "다음 달",
  "parish.mine": "나의 본당",
  "parish.unpin": "나의 본당에서 해제",
  "parish.near": "내 주변",
  "parish.locationDenied":
    "Via Fidei가 위치를 확인할 수 없어 주변 본당을 보여 드릴 수 없습니다. 아래에서 이름이나 지역으로 검색할 수 있습니다.",
  "parish.openSettings": "설정 열기",
  "parish.nearFound": "주변 본당 {count}곳.",
  "parish.nearNone": "주변에서 본당을 찾지 못했습니다.",
  "parish.widened": "가까운 곳에 없어 검색 범위를 {km}km로 넓혔습니다.",
  "parish.widenedAnywhere": "800km 안에 없어 가장 가까운 곳을 보여 드립니다.",
  "parish.search": "본당 찾기",
  "parish.address": "주소",
  "parish.directions": "길찾기",
  "parish.directionsHint": "지도를 엽니다.",
  "parish.miles": "{n}마일",
  "parish.km": "{n}km",
  "profile.reminders": "알림",
  "profile.downloads": "오프라인용 다운로드",
  "profile.support": "고객 지원",
  "profile.shareApp": "Via Fidei 공유",
  "profile.shareAppDetail": "Via Fidei를 다운로드하는 링크",
  "profile.shareAppTitle": "Via Fidei 다운로드",
  "profile.prayerLanguageAuto": "각 기도문의 기본값",
  "profile.prayerLanguageNote":
    "Via Fidei에 이 언어 본문이 있으면 기도문이 이 언어로 열립니다. 라틴어와 그리스어는 교회가 전해 받은 본문입니다.",
  "profile.speed": "속도",
  "profile.rate": "{rate}배",
  "favorites.onThisPhone":
    "이 기기에 보관됩니다. 로그인하면 즐겨찾기를 다른 기기와 웹사이트에서도 볼 수 있습니다.",
  "favorites.empty":
    "아직 없습니다. 기도문, 성인, 안내서에서 ‘즐겨찾기’를 선택하면 여기에 보관됩니다.",
  "church.roman": "로마 (라틴)",
  "church.byzantine": "비잔틴",
  "church.maronite": "마론",
  "church.chaldean": "칼데아",
  "church.coptic": "콥트",
  "church.syro-malabar": "시로-말라바르",
  "church.syro-malankara": "시로-말랑카라",
  "church.armenian": "아르메니아",
  "church.ethiopic": "에티오피아",
  "church.eritrean": "에리트레아",
  "church.melkite": "멜키트",
  "church.ukrainian": "우크라이나 그리스",
  "church.ruthenian": "루테니아",
  "church.romanian": "루마니아 그리스",
  "church.greek": "그리스",
  "church.italo-albanian": "이탈리아-알바니아",
  "church.hungarian": "헝가리 그리스",
  "church.slovak": "슬로바키아 그리스",
  "church.bulgarian": "불가리아 그리스",
  "church.croatian-serbian": "크리제브치 그리스 (크로아티아·세르비아)",
  "church.macedonian": "마케도니아 그리스",
  "church.albanian": "알바니아 그리스",
  "church.belarusian": "벨라루스 그리스",
  "church.russian": "러시아 그리스",
  "church.syriac": "시리아",
  "account.offline": "오프라인 상태입니다. 인터넷에 연결한 뒤 다시 시도하세요.",
  "account.error.placeholderName": "실제 이름과 성을 입력하세요.",
  "account.signedOut": "로그아웃되었습니다. 즐겨찾기는 이 기기에 남아 있습니다.",
  "account.deleted": "계정이 삭제되었습니다. 즐겨찾기, 본당, 알림도 이 기기에서 삭제되었습니다.",
  "account.syncNote":
    "계정이 있으면 즐겨찾기, 설정, 내 본당이 다른 휴대폰과 웹사이트에서도 함께합니다.",
  "account.forgot.websiteNote":
    "이메일의 링크는 Via Fidei 웹사이트를 열며, 그곳에서 새 비밀번호를 정합니다.",
  "account.age.invalid": "태어난 월과 연도를 선택하세요.",
  "account.agreementChanged": "Via Fidei 약관이 방금 변경되었습니다. 읽고 다시 동의해 주세요.",
  "account.agreementNotNow": "나중에(계정에서 로그아웃)",
  "account.agreementHeldSignedOut":
    "로그아웃되었습니다. 계정을 사용하려면 로그인할 때 Via Fidei 약관에 동의하세요.",
  "account.agreementHeld":
    "현재 Via Fidei 약관에 동의할 때까지 계정의 즐겨찾기와 설정 동기화가 일시 중지됩니다.",
  "account.continue": "계속",
  "account.keepAccount": "계정 유지",
  "prayAlong.waitingNetwork": "연결이 끊겼습니다. 연결되면 바로 이어서 기도합니다.",
  "prayAlong.offlineNotDownloaded":
    "오프라인 상태이며 이 기도의 음성이 다운로드되지 않았습니다. 오프라인으로 함께 기도하려면 프로필, 다운로드에서 받으세요.",
  "profile.audioNoteLive": "함께 기도할 때마다 이 목소리와 속도를 사용합니다.",
  "reminders.denied": "Via Fidei 알림이 꺼져 있습니다. 알림을 받으려면 설정에서 켜세요.",
  "reminders.readings.detail":
    "매일 {time}에 내 교회의 오늘 독서를 알려 드립니다. 켜져 있는 동안 한 번에 일주일 분량을 내려받습니다.",
  "reminders.readings.saved": "이 기기에 {count}일 분량의 독서를 저장했습니다.",
  "reminders.readings.title": "오늘의 독서",
  "reminders.readings.body": "오늘의 독서를 여세요.",
  "reminders.saved": "알림을 저장했습니다.",
  "reminders.savedPrayer":
    "알림을 저장했습니다. 이 기도를 즐겨찾기에 넣고 오프라인용으로 내려받는 중입니다.",
  "reminders.kind.general": "기도하는 시간",
  "reminders.kind.rosary": "묵주기도",
  "reminders.kind.chaplet": "하느님 자비의 기도",
  "reminders.kind.prayer": "특정 기도",
  "reminders.body.general": "Via Fidei와 함께 기도할 시간입니다.",
  "reminders.body.rosary": "묵주기도를 바칠 시간입니다.",
  "reminders.body.chaplet": "하느님 자비의 기도를 바칠 시간입니다.",
  "reminders.body.prayer": "기도할 시간입니다.",
  "reminders.body.hour": "시간 전례의 이 시간경을 바칠 때입니다.",
  "reminders.choosePrayer": "기도를 고르세요",
  "reminders.howOften": "반복",
  "reminders.daily": "매일",
  "reminders.weekly": "매주",
  "reminders.biweekly": "2주마다",
  "reminders.onDay": "요일",
  "reminders.time": "시간",
  "reminders.when.daily": "매일 {time}",
  "reminders.when.weekly": "매주 {day} {time}",
  "reminders.when.biweekly": "2주마다 {day} {time}",
  "hours.office-of-readings": "독서기도",
  "hours.morning": "아침기도",
  "hours.midmorning": "삼시경",
  "hours.midday": "육시경",
  "hours.midafternoon": "구시경",
  "hours.evening": "저녁기도",
  "hours.night": "끝기도",
  "hours.fullText": "승인된 전체 본문",
  "time.hour": "시",
  "time.minutes": "분",
  "downloads.lede": "이 기기에 저장된 페이지와 함께 기도 음성으로, 비행기 모드에서도 열립니다.",
  "downloads.empty":
    "아직 내려받은 항목이 없습니다. 기도, 안내서, 9일 기도에서 ‘오프라인용 다운로드’를 선택하세요.",
  "downloads.total": "{count}개 저장, 모두 {size}",
  "downloads.withAudio": "음성 포함",
  "downloads.audioPending": "음성 준비 중",
  "downloads.update": "{title} 업데이트",
  "downloads.remove": "{title} 삭제",
  "downloads.removed": "{title}을(를) 이 기기에서 삭제했습니다.",
  "downloads.updated": "{title}이(가) 최신 상태입니다.",
  "downloads.failed": "{title}을(를) 내려받지 못했습니다. 연결을 확인하고 다시 시도하세요.",
  "downloads.done": "{title}을(를) 오프라인용으로 내려받았습니다.",
  "downloads.download": "오프라인용 다운로드",
  "downloads.downloadHint": "이 페이지와 함께 기도 음성을 이 기기에 저장합니다.",
  "downloads.saved": "다운로드됨",
  "downloads.savedHint": "다운로드 목록을 엽니다.",
  "downloads.airplane":
    "내려받은 페이지는 비행기 모드에서도 열리고 함께 기도할 수 있습니다. Via Fidei는 약 일주일에 한 번 변경 사항을 확인합니다.",
  "prayAlong.otherVoiceOffline":
    "오프라인 상태이므로 이 기도는 다운로드할 때의 목소리로 재생됩니다. 다시 온라인이 되면 선택한 목소리로 다시 다운로드됩니다.",
  "account.agreementUnreachable":
    "Via Fidei 약관을 불러오지 못해 아직 계정이 만들어지지 않았습니다. 연결을 확인하고 다시 시도하세요.",
  "reminders.exact.note":
    "이 기기에서는 알림이 몇 분 늦게 올 수 있습니다. 정확한 시간에 받으려면 Via Fidei에 ‘알람 및 리마인더’를 허용하세요.",
  "reminders.exact.allow": "정확한 시간 허용",
  "reminders.exact.on": "이제 알림이 정확한 시간에 옵니다.",
  "account.age.notChosen": "선택 안 함",
  "sources.forLede": "이 페이지가 참고한 출처와 읽은 페이지, 각 출처의 라이선스입니다.",
  "sources.none": "이 페이지에 아직 등록된 출처가 없습니다.",
  "reminders.readings.unavailable": "이 교회의 매일 독서는 아직 제공되지 않습니다.",
  "favorites.synced": "계정에 보관됩니다. 즐겨찾기를 다른 기기와 웹사이트에서도 볼 수 있습니다.",
  "favorites.withdrawn": "더 이상 목록에 없습니다.",
  "favorites.removeFromFavorites": "즐겨찾기에서 삭제",
  "favorites.removeShort": "삭제",
  "favorites.removeNamed": "{title}을(를) 즐겨찾기에서 삭제",
  "favorites.removed": "{title}을(를) 즐겨찾기에서 삭제했습니다.",
  "a11y.collapsed": "접힘",
  "a11y.openHint": "이 페이지에서 바로 펼쳐집니다.",
  "a11y.closeHint": "다시 접습니다.",
  "account.checkThisBox": "계속하려면 이 확인란을 선택하세요.",
  "account.delete.onThisPhone":
    "이 기기에서도 즐겨찾기, 본당, 알림, 기도문 언어, 목소리, 속도가 삭제됩니다. 화면 모드, 언어, 다운로드는 그대로 남습니다.",
  "account.error.networkHeld":
    "이 네트워크에서 잘못된 비밀번호가 너무 많이 입력되어 이 네트워크에서의 로그인이 {duration} 일시 중지되었습니다. 계정이 잠긴 것은 아닙니다. 지금 로그인하려면 비밀번호를 재설정하거나, 모바일 데이터 같은 다른 네트워크에서 다시 시도하세요.",
  "account.networkHeld.minutes.one": "{count}분 동안",
  "account.networkHeld.minutes.few": "{count}분 동안",
  "account.networkHeld.minutes.many": "{count}분 동안",
  "account.networkHeld.minutes.other": "{count}분 동안",
  "account.networkHeld.minutes.unknown": "몇 분 동안",
  "parish.withdrawn.mine": "나의 본당({name})은 더 이상 목록에 없습니다.",
  "parish.withdrawn.page": "이 본당은 더 이상 목록에 없습니다.",
  "parish.withdrawn.reason.closed": "문을 닫았습니다.",
  "parish.withdrawn.reason.not_in_communion": "가톨릭교회와 완전한 친교를 이루고 있지 않습니다.",
  "parish.withdrawn.reason.not_catholic": "가톨릭 성당이 아닙니다.",
  "parish.withdrawn.reason.duplicate": "중복으로 등록되어 있었습니다.",
  "parish.withdrawn.choose": "다른 본당 선택",
  "parish.withdrawn.chooseHint": "‘본당 찾기’로 이동합니다.",
  "parish.withdrawn.dismiss": "닫기",
  "parish.withdrawn.dismissHint":
    "이 알림을 숨깁니다. 본당을 선택할 때까지 ‘나의 본당’은 비어 있습니다.",
  "parish.withdrawn.dismissed": "알림을 숨겼습니다.",
  "parish.moved": "{old}은(는) 이제 {new}(으)로 등록되어 있습니다.",
  "prayAlong.pauseShort": "일시정지",
  "prayAlong.resumeShort": "계속하기",
  "prayAlong.stopShort": "멈추기",
  "downloads.updateShort": "업데이트",
  "downloads.removeShort": "삭제",
};

export const ko: AppDict = {
  ...base,
  ...s1ko,
  ...s2ko,
  ...s3ko,
  ...v12ako,
  ...v12bko,
  ...v12cko,
  ...v12dko,
  ...v12eko,
  ...v13ako,
  ...v13bko,
  ...v13cko,
  ...v13dko,
  ...v131ako,
  ...v131bko,
  ...v14ko,
  ...v14ako,
  ...v14bko,
  ...v14cko,
  ...v14dko,
  ...v14eko,
  ...v14fko,
  ...v14gko,
  ...v14pathsko,
  ...v14hko,
  ...v14netko,
  ...v14keepko,
  ...v14formsko,
  ...v14voiceko,
  ...v14wko,
  ...v15sko,
  ...v15saveko,
  ...v15pako,
  ...v15datako,
  ...v15inboxko,
  ...v15parishko,
  ...v15fixsacko,
  ...v15fixpako,
  ...v15polishpako,
  ...v15polishdatako,
  ...v15r4polishko,
  ...v15r4offlineko,
  ...v15r5bellko,
  ...v15r7offlineko,
  ...v15r7engineko,
  ...v15r7polishko,
  ...v15r8quietko,
};
