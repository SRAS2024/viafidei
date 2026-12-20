import type { AppDict, BaseDict } from "./en";
import { s1pt } from "./parts/s1/pt";
import { s2pt } from "./parts/s2/pt";
import { s3pt } from "./parts/s3/pt";
import { v12apt } from "./parts/v12a/pt";
import { v12bpt } from "./parts/v12b/pt";
import { v12cpt } from "./parts/v12c/pt";
import { v12dpt } from "./parts/v12d/pt";
import { v12ept } from "./parts/v12e/pt";
import { v13apt } from "./parts/v13a/pt";
import { v13bpt } from "./parts/v13b/pt";
import { v13cpt } from "./parts/v13c/pt";
import { v13dpt } from "./parts/v13d/pt";
import { v131apt } from "./parts/v131a/pt";
import { v131bpt } from "./parts/v131b/pt";
import { v14pt } from "./parts/v14/pt";
import { v14apt } from "./parts/v14a/pt";
import { v14bpt } from "./parts/v14b/pt";
import { v14cpt } from "./parts/v14c/pt";
import { v14dpt } from "./parts/v14d/pt";
import { v14ept } from "./parts/v14e/pt";
import { v14fpt } from "./parts/v14f/pt";
import { v14gpt } from "./parts/v14g/pt";
import { v14pathspt } from "./parts/v14paths/pt";
import { v14hpt } from "./parts/v14h/pt";
import { v14netpt } from "./parts/v14net/pt";
import { v14keeppt } from "./parts/v14keep/pt";
import { v14formspt } from "./parts/v14forms/pt";
import { v14voicept } from "./parts/v14voice/pt";
import { v14wpt } from "./parts/v14w/pt";
import { v15spt } from "./parts/v15s/pt";
import { v15savept } from "./parts/v15save/pt";
import { v15papt } from "./parts/v15pa/pt";
import { v15datapt } from "./parts/v15data/pt";
import { v15inboxpt } from "./parts/v15inbox/pt";
import { v15parishpt } from "./parts/v15parish/pt";
import { v15fixsacpt } from "./parts/v15fixsac/pt";
import { v15fixpapt } from "./parts/v15fixpa/pt";
import { v15polishpapt } from "./parts/v15polishpa/pt";
import { v15polishdatapt } from "./parts/v15polishdata/pt";
import { v15r4polishpt } from "./parts/v15r4polish/pt";
import { v15r4offlinept } from "./parts/v15r4offline/pt";
import { v15r5bellpt } from "./parts/v15r5bell/pt";
import { v15r7offlinept } from "./parts/v15r7offline/pt";
import { v15r7enginept } from "./parts/v15r7engine/pt";
import { v15r7polishpt } from "./parts/v15r7polish/pt";
import { v15r8quietpt } from "./parts/v15r8quiet/pt";

const base: BaseDict = {
  "tabs.today": "Hoje",
  "tabs.calendar": "Calendário",
  "nav.back": "Voltar",
  "nav.close": "Fechar",
  "appearance.light": "Claro",
  "appearance.dark": "Escuro",
  "appearance.system": "Igual ao dispositivo",
  "language.followPhone": "Igual ao dispositivo",
  "loading.what": "Carregando {what}",
  "offline.showingSaved": "Você está offline. Mostrando o que foi salvo neste dispositivo.",
  "offline.nothingSaved": "Você está offline e isto ainda não foi salvo neste dispositivo.",
  "offline.title": "Não salvo neste dispositivo",
  "error.generic": "Algo deu errado. Tente novamente.",
  "error.title": "Não foi possível abrir esta página",
  "error.retry": "Tentar novamente",
  "error.withdrawn": "Esta página não está mais publicada.",
  "notFound.title": "Página não encontrada",
  "notFound.body": "Esta página não está no Via Fidei. Ela pode ter sido movida.",
  "notFound.action": "Ir para Hoje",
  "liturgical.label": "Cor litúrgica",
  "liturgical.white": "Branco",
  "liturgical.green": "Verde",
  "liturgical.violet": "Roxo",
  "liturgical.red": "Vermelho",
  "liturgical.rose": "Rosa",
  "liturgical.black": "Preto",
  "liturgical.gold": "Dourado",
  "liturgical.unknown": "Não indicada",
  "common.share": "Compartilhar",
  "item.machineTranslated": "Partes desta página são uma tradução automática.",
  "search.label": "Buscar no Via Fidei",
  "common.opensBrowser": "Abre no navegador.",
  "blocks.mentionHint": "Abre esta oração.",
  "item.onThisPage": "Nesta página",
  "item.jumpHint": "Vai para esta parte da página.",
  "item.prayers": "Orações",
  "item.related": "Relacionados",
  "item.fullText": "Ler o texto oficial",
  "item.stepByStep": "Guia passo a passo",
  "item.shareHint": "Compartilha o link desta página em etviafidei.com.",
  "item.favoriteHint": "Guarda esta página nos Favoritos neste dispositivo.",
  "item.favorited": "Adicionado aos Favoritos: {title}.",
  "item.unfavorited": "Removido dos Favoritos: {title}.",
  "prayer.machine": "Tradução automática",
  "prayer.instruction": "Indicação: {text}",
  "prayer.versicle": "Versículo: {text}",
  "prayer.response": "Resposta: {text}",
  "novena.intention": "Intenção",
  "novena.prayersOfDay": "Orações do dia",
  "novena.authorizedText": "Texto autorizado do {day}",
  "novena.authorizedTextShort": "Texto autorizado",
  "guide.steps": "{count} passos",
  "rosary.mysteries": "Os mistérios",
  "rosary.mystery": "Mistério {n}: {name}",
  "rosary.fruit": "Fruto: {fruit}",
  "rosary.prayedOn": "{name}: rezados em {days}.",
  "prayAlong.heading": "Rezar junto",
  "readings.choose": "Escolha: {label}",
  "readings.noText":
    "O texto verificado das leituras deste dia ainda não está disponível na tradução de domínio público usada aqui. As citações aparecem abaixo.",
  "readings.douayCredit":
    "Texto bíblico: a tradução Douay-Rheims (Challoner), de domínio público. A numeração dos versículos do Lecionário é adaptada à da Douay-Rheims (Vulgata).",
  "readings.sourceLink": "Leituras do dia: {source}",
  "today.prayerOfTheDay": "Oração do dia",
  "today.refresh": "Puxe para atualizar",
  "search.exact": "Correspondências exatas",
  "search.more": "Mais resultados",
  "list.showMore": "Mostrar mais",
  "list.shownOf": "{shown} de {total}",
  "list.moreFailed": "Não foi possível carregar a próxima página. Tente novamente.",
  "list.empty": "Ainda não há nada publicado aqui.",
  "list.filterBy": "Filtrar: {title}",
  "list.filter": "Filtrar",
  "history.readDocument": "Ler o documento: {title}",
  "calendar.church": "Igreja",
  "calendar.churchHint": "Escolhe a Igreja cujo calendário é mostrado.",
  "calendar.churchNote":
    "Hoje e o Calendário seguem a Igreja que você escolher. Se o calendário próprio de uma Igreja ainda não estiver no Via Fidei, o aplicativo avisa em vez de mostrar os dias de outra Igreja.",
  "calendar.notAvailable": "O calendário desta Igreja ainda não está disponível no Via Fidei.",
  "calendar.chooseDate": "Escolher uma data",
  "calendar.goToToday": "Ir para hoje",
  "calendar.alreadyToday": "O dia de hoje já está sendo mostrado.",
  "calendar.previousMonth": "Mês anterior",
  "calendar.nextMonth": "Próximo mês",
  "parish.mine": "Minha paróquia",
  "parish.unpin": "Remover como minha paróquia",
  "parish.near": "Perto de mim",
  "parish.locationDenied":
    "O Via Fidei não consegue ver sua localização, então não pode listar paróquias próximas. Você ainda pode buscar por nome ou lugar abaixo.",
  "parish.openSettings": "Abrir Ajustes",
  "parish.nearFound": "{count} paróquias perto de você.",
  "parish.nearNone": "Nenhuma paróquia encontrada perto de você.",
  "parish.widened": "Nenhuma estava perto, então a busca foi ampliada para {km} km.",
  "parish.widenedAnywhere": "Nenhuma em 800 km; estas são as mais próximas.",
  "parish.search": "Encontrar uma paróquia",
  "parish.address": "Endereço",
  "parish.directions": "Como chegar",
  "parish.directionsHint": "Abre o Mapas.",
  "parish.miles": "{n} mi",
  "parish.km": "{n} km",
  "profile.reminders": "Lembretes",
  "profile.downloads": "Downloads offline",
  "profile.support": "Suporte",
  "profile.shareApp": "Compartilhar o Via Fidei",
  "profile.shareAppDetail": "Um link para baixar o Via Fidei",
  "profile.shareAppTitle": "Baixe o Via Fidei",
  "profile.prayerLanguageAuto": "Como cada oração escolher",
  "profile.prayerLanguageNote":
    "As orações abrem neste idioma quando o Via Fidei o tem. O latim e o grego são os textos recebidos da Igreja.",
  "profile.speed": "Velocidade",
  "profile.rate": "{rate}×",
  "favorites.onThisPhone":
    "Guardados neste dispositivo. Entre na sua conta, e seus favoritos irão com você para seus outros dispositivos e para o site.",
  "favorites.empty":
    "Nada ainda. Escolha “Favorito” em qualquer oração, santo ou guia para guardar a página aqui.",
  "church.roman": "Romana (latina)",
  "church.byzantine": "Bizantina",
  "church.maronite": "Maronita",
  "church.chaldean": "Caldeia",
  "church.coptic": "Copta",
  "church.syro-malabar": "Siro-malabar",
  "church.syro-malankara": "Siro-malancar",
  "church.armenian": "Armênia",
  "church.ethiopic": "Etíope",
  "church.eritrean": "Eritreia",
  "church.melkite": "Greco-melquita",
  "church.ukrainian": "Greco-católica ucraniana",
  "church.ruthenian": "Rutena",
  "church.romanian": "Greco-católica romena",
  "church.greek": "Grega",
  "church.italo-albanian": "Ítalo-albanesa",
  "church.hungarian": "Greco-católica húngara",
  "church.slovak": "Greco-católica eslovaca",
  "church.bulgarian": "Greco-católica búlgara",
  "church.croatian-serbian": "Greco-católica de Križevci (Croácia e Sérvia)",
  "church.macedonian": "Greco-católica macedônia",
  "church.albanian": "Greco-católica albanesa",
  "church.belarusian": "Greco-católica bielorrussa",
  "church.russian": "Greco-católica russa",
  "church.syriac": "Siríaca",
  "account.offline": "Você está offline. Conecte-se à internet e tente novamente.",
  "account.error.placeholderName": "Digite seu nome e sobrenome reais.",
  "account.signedOut": "Você saiu. Seus favoritos ficam neste dispositivo.",
  "account.deleted":
    "Sua conta foi excluída. Seus favoritos, sua paróquia e seus lembretes também foram removidos deste dispositivo.",
  "account.syncNote":
    "Com uma conta, seus favoritos, ajustes e Minha paróquia acompanham você nos outros telefones e no site.",
  "account.forgot.websiteNote":
    "O link do e-mail abre o site do Via Fidei, onde você escolhe uma nova senha.",
  "account.age.invalid": "Escolha o mês e o ano em que você nasceu.",
  "account.agreementChanged": "O Acordo da Via Fidei acabou de mudar. Leia-o e aceite-o novamente.",
  "account.agreementNotNow": "Agora não (sai da conta)",
  "account.agreementHeldSignedOut":
    "Você saiu. Aceite o Acordo da Via Fidei ao entrar para usar sua conta.",
  "account.agreementHeld":
    "Os favoritos e ajustes da sua conta ficam pausados até você aceitar o Acordo da Via Fidei atual.",
  "account.continue": "Continuar",
  "account.keepAccount": "Manter minha conta",
  "prayAlong.waitingNetwork": "A conexão caiu. A oração continua assim que ela voltar.",
  "prayAlong.offlineNotDownloaded":
    "Você está offline e o áudio desta oração não foi baixado. Baixe-o em Perfil, Downloads, para rezar offline.",
  "profile.audioNoteLive": "A voz e a velocidade são usadas sempre que você reza junto.",
  "reminders.denied":
    "As notificações do Via Fidei estão desativadas. Ative-as nos Ajustes do dispositivo para receber lembretes.",
  "reminders.readings.detail":
    "Todos os dias às {time}, com as leituras do dia da sua Igreja. Enquanto estiver ativo, baixa uma semana por vez.",
  "reminders.readings.saved": "Leituras salvas neste dispositivo para {count} dias.",
  "reminders.readings.title": "Leituras de hoje",
  "reminders.readings.body": "Abra as leituras do dia.",
  "reminders.saved": "Lembrete salvo.",
  "reminders.savedPrayer":
    "Lembrete salvo. A oração está nos favoritos e está sendo baixada para uso offline.",
  "reminders.kind.general": "Um momento de oração",
  "reminders.kind.rosary": "O Rosário",
  "reminders.kind.chaplet": "O Terço da Divina Misericórdia",
  "reminders.kind.prayer": "Uma oração específica",
  "reminders.body.general": "Um momento para rezar com o Via Fidei.",
  "reminders.body.rosary": "Hora de rezar o Rosário.",
  "reminders.body.chaplet": "Hora de rezar o Terço da Divina Misericórdia.",
  "reminders.body.prayer": "Hora de rezar.",
  "reminders.body.hour": "Hora de rezar esta Hora da Liturgia das Horas.",
  "reminders.choosePrayer": "Escolha a oração",
  "reminders.howOften": "Com que frequência",
  "reminders.daily": "Todos os dias",
  "reminders.weekly": "Toda semana",
  "reminders.biweekly": "A cada duas semanas",
  "reminders.onDay": "Dia",
  "reminders.time": "Horário",
  "reminders.when.daily": "Todos os dias às {time}",
  "reminders.when.weekly": "Toda {day} às {time}",
  "reminders.when.biweekly": "A cada duas semanas, na {day}, às {time}",
  "hours.office-of-readings": "Ofício das Leituras",
  "hours.morning": "Laudes",
  "hours.midmorning": "Hora Média: Tércia",
  "hours.midday": "Hora Média: Sexta",
  "hours.midafternoon": "Hora Média: Noa",
  "hours.evening": "Vésperas",
  "hours.night": "Completas",
  "hours.fullText": "O texto aprovado completo",
  "time.hour": "Hora",
  "time.minutes": "Minutos",
  "downloads.lede":
    "Páginas e o áudio de oração guardados neste dispositivo, prontos no modo avião.",
  "downloads.empty":
    "Nada baixado ainda. Escolha “Baixar para offline” em qualquer oração, guia ou novena.",
  "downloads.total": "{count} baixados, {size} no total",
  "downloads.withAudio": "Com áudio",
  "downloads.audioPending": "Áudio ainda em preparação",
  "downloads.update": "Atualizar {title}",
  "downloads.remove": "Remover {title}",
  "downloads.removed": "Removido deste dispositivo: {title}.",
  "downloads.updated": "Atualizado: {title}.",
  "downloads.failed": "Não foi possível baixar {title}. Verifique a conexão e tente de novo.",
  "downloads.done": "Baixado para uso offline: {title}.",
  "downloads.download": "Baixar para offline",
  "downloads.downloadHint": "Guarda esta página e o áudio neste dispositivo.",
  "downloads.saved": "Baixado",
  "downloads.savedHint": "Abre seus downloads.",
  "downloads.airplane":
    "As páginas baixadas abrem e rezam com você no modo avião. O Via Fidei procura alterações cerca de uma vez por semana.",
  "prayAlong.otherVoiceOffline":
    "Você está offline, por isso esta oração toca na voz em que foi baixada. Ela será baixada de novo na voz escolhida assim que você voltar a ficar online.",
  "account.agreementUnreachable":
    "Não foi possível carregar o Acordo do Via Fidei, por isso a conta ainda não foi criada. Verifique sua conexão e tente novamente.",
  "reminders.exact.note":
    "Os lembretes podem chegar alguns minutos atrasados neste dispositivo. Para recebê-los na hora exata, permita “Alarmes e lembretes” para o Via Fidei.",
  "reminders.exact.allow": "Permitir horários exatos",
  "reminders.exact.on": "Os lembretes chegarão na hora exata.",
  "account.age.notChosen": "Não escolhido",
  "sources.forLede":
    "As fontes em que esta página se baseia, com as páginas consultadas e a licença de cada uma.",
  "sources.none": "Ainda não há fontes indicadas para esta página.",
  "reminders.readings.unavailable":
    "As leituras do dia ainda não estão disponíveis para esta Igreja.",
  "favorites.synced":
    "Guardados na sua conta: seus favoritos vão com você para seus outros dispositivos e para o site.",
  "favorites.withdrawn": "Não está mais disponível.",
  "favorites.removeFromFavorites": "Remover dos favoritos",
  "favorites.removeShort": "Remover",
  "favorites.removeNamed": "Remover {title} dos favoritos",
  "favorites.removed": "Removido dos seus favoritos: {title}.",
  "a11y.collapsed": "recolhido",
  "a11y.openHint": "Abre aqui, nesta página.",
  "a11y.closeHint": "Fecha de novo.",
  "account.checkThisBox": "Marque esta caixa para continuar.",
  "account.delete.onThisPhone":
    "Neste dispositivo, o Via Fidei também remove seus favoritos, sua paróquia, seus lembretes e o idioma de oração, a voz e a velocidade. A aparência, o idioma e os downloads continuam.",
  "account.error.networkHeld":
    "Foram digitadas senhas erradas demais nesta rede, por isso o acesso a partir dela está pausado {duration}. Sua conta não está bloqueada. Para entrar agora, redefina sua senha ou tente novamente em outra rede, como os dados móveis.",
  "account.networkHeld.minutes.one": "por {count} minuto",
  "account.networkHeld.minutes.few": "por {count} minutos",
  "account.networkHeld.minutes.many": "por {count} minutos",
  "account.networkHeld.minutes.other": "por {count} minutos",
  "account.networkHeld.minutes.unknown": "por alguns minutos",
  "parish.withdrawn.mine": "Sua paróquia, {name}, não aparece mais no diretório.",
  "parish.withdrawn.page": "Esta paróquia não aparece mais no diretório.",
  "parish.withdrawn.reason.closed": "Ela foi fechada.",
  "parish.withdrawn.reason.not_in_communion": "Não está em plena comunhão com a Igreja Católica.",
  "parish.withdrawn.reason.not_catholic": "Não é uma igreja católica.",
  "parish.withdrawn.reason.duplicate": "Aparecia duas vezes.",
  "parish.withdrawn.choose": "Escolher outra paróquia",
  "parish.withdrawn.chooseHint": "Vai para “Encontrar uma paróquia”.",
  "parish.withdrawn.dismiss": "Dispensar",
  "parish.withdrawn.dismissHint":
    "Oculta este aviso. “Minha paróquia” fica vazia até você escolher uma paróquia.",
  "parish.withdrawn.dismissed": "Aviso dispensado.",
  "parish.moved": "{old} agora aparece como {new}.",
  "prayAlong.pauseShort": "Pausar",
  "prayAlong.resumeShort": "Retomar",
  "prayAlong.stopShort": "Parar",
  "downloads.updateShort": "Atualizar",
  "downloads.removeShort": "Remover",
};

export const pt: AppDict = {
  ...base,
  ...s1pt,
  ...s2pt,
  ...s3pt,
  ...v12apt,
  ...v12bpt,
  ...v12cpt,
  ...v12dpt,
  ...v12ept,
  ...v13apt,
  ...v13bpt,
  ...v13cpt,
  ...v13dpt,
  ...v131apt,
  ...v131bpt,
  ...v14pt,
  ...v14apt,
  ...v14bpt,
  ...v14cpt,
  ...v14dpt,
  ...v14ept,
  ...v14fpt,
  ...v14gpt,
  ...v14pathspt,
  ...v14hpt,
  ...v14netpt,
  ...v14keeppt,
  ...v14formspt,
  ...v14voicept,
  ...v14wpt,
  ...v15spt,
  ...v15savept,
  ...v15papt,
  ...v15datapt,
  ...v15inboxpt,
  ...v15parishpt,
  ...v15fixsacpt,
  ...v15fixpapt,
  ...v15polishpapt,
  ...v15polishdatapt,
  ...v15r4polishpt,
  ...v15r4offlinept,
  ...v15r5bellpt,
  ...v15r7offlinept,
  ...v15r7enginept,
  ...v15r7polishpt,
  ...v15r8quietpt,
};
