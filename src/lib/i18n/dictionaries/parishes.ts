import type { Locale } from "../locales";
import type { Dict } from "./types";

/**
 * The one button of a church's card, on its own page and in the directory: directions to it,
 * or a search for it on the map where its street is not confirmed. The name a screen reader
 * hears begins with the words on the button, so a voice command finds it, and says which
 * church it is. Then the credit OpenStreetMap's licence asks for wherever its data is shown,
 * in the words the app has for it.
 */
export const PARISH_STRINGS: Record<Locale, Dict> = {
  en: {
    "parishes.directions": "Get directions",
    "parishes.directionsTo": "Get directions to {name}",
    "parishes.lookUp": "Look it up in Maps",
    "parishes.lookUpNamed": "Look it up in Maps: {name}",
    "parishes.mapCredit": "Map data © OpenStreetMap contributors",
  },
  es: {
    "parishes.directions": "Cómo llegar",
    "parishes.directionsTo": "Cómo llegar a {name}",
    "parishes.lookUp": "Buscar en el mapa",
    "parishes.lookUpNamed": "Buscar en el mapa: {name}",
    "parishes.mapCredit": "Datos del mapa © colaboradores de OpenStreetMap",
  },
  fr: {
    "parishes.directions": "Itinéraire",
    "parishes.directionsTo": "Itinéraire vers {name}",
    "parishes.lookUp": "Rechercher sur la carte",
    "parishes.lookUpNamed": "Rechercher sur la carte : {name}",
    "parishes.mapCredit": "Données cartographiques © contributeurs d’OpenStreetMap",
  },
  it: {
    "parishes.directions": "Indicazioni stradali",
    "parishes.directionsTo": "Indicazioni stradali per {name}",
    "parishes.lookUp": "Cerca sulla mappa",
    "parishes.lookUpNamed": "Cerca sulla mappa: {name}",
    "parishes.mapCredit": "Dati della mappa © collaboratori di OpenStreetMap",
  },
  de: {
    "parishes.directions": "Route planen",
    "parishes.directionsTo": "Route planen: {name}",
    "parishes.lookUp": "Auf der Karte suchen",
    "parishes.lookUpNamed": "Auf der Karte suchen: {name}",
    "parishes.mapCredit": "Kartendaten © OpenStreetMap-Mitwirkende",
  },
  pt: {
    "parishes.directions": "Como chegar",
    "parishes.directionsTo": "Como chegar a {name}",
    "parishes.lookUp": "Procurar no mapa",
    "parishes.lookUpNamed": "Procurar no mapa: {name}",
    "parishes.mapCredit": "Dados do mapa © colaboradores do OpenStreetMap",
  },
  pl: {
    "parishes.directions": "Wyznacz trasę",
    "parishes.directionsTo": "Wyznacz trasę do: {name}",
    "parishes.lookUp": "Wyszukaj na mapie",
    "parishes.lookUpNamed": "Wyszukaj na mapie: {name}",
    "parishes.mapCredit": "Dane mapy © współtwórcy OpenStreetMap",
  },
  la: {
    "parishes.directions": "Iter quaere",
    "parishes.directionsTo": "Iter quaere: {name}",
    "parishes.lookUp": "In tabula quaere",
    "parishes.lookUpNamed": "In tabula quaere: {name}",
    "parishes.mapCredit": "Data tabulae geographicae © collaboratores OpenStreetMap",
  },
  tl: {
    "parishes.directions": "Kumuha ng direksiyon",
    "parishes.directionsTo": "Kumuha ng direksiyon papunta sa {name}",
    "parishes.lookUp": "Hanapin sa mapa",
    "parishes.lookUpNamed": "Hanapin sa mapa: {name}",
    "parishes.mapCredit": "Datos ng mapa © mga kontribyutor ng OpenStreetMap",
  },
  vi: {
    "parishes.directions": "Chỉ đường",
    "parishes.directionsTo": "Chỉ đường đến {name}",
    "parishes.lookUp": "Tìm trên bản đồ",
    "parishes.lookUpNamed": "Tìm trên bản đồ: {name}",
    "parishes.mapCredit": "Dữ liệu bản đồ © những người đóng góp OpenStreetMap",
  },
  ko: {
    "parishes.directions": "길찾기",
    "parishes.directionsTo": "길찾기: {name}",
    "parishes.lookUp": "지도에서 찾기",
    "parishes.lookUpNamed": "지도에서 찾기: {name}",
    "parishes.mapCredit": "지도 데이터 © OpenStreetMap 기여자",
  },
  zh: {
    "parishes.directions": "获取路线",
    "parishes.directionsTo": "获取路线：{name}",
    "parishes.lookUp": "在地图中查找",
    "parishes.lookUpNamed": "在地图中查找：{name}",
    "parishes.mapCredit": "地图数据 © OpenStreetMap 贡献者",
  },
};
