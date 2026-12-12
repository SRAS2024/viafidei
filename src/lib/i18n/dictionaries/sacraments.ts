import type { Locale } from "../locales";
import type { Dict } from "./types";

/**
 * The Catechism's three groups of sacraments (CCC 1212, 1421, 1534), the headings of
 * /sacraments: the plural of what a sacrament's own page says over its name
 * (label.sacrament.initiation and its neighbours), in the same words.
 */
export const SACRAMENT_STRINGS: Record<Locale, Dict> = {
  en: {
    "sacraments.group.initiation": "Sacraments of Christian Initiation",
    "sacraments.group.healing": "Sacraments of Healing",
    "sacraments.group.service": "Sacraments at the Service of Communion",
  },
  es: {
    "sacraments.group.initiation": "Sacramentos de la iniciación cristiana",
    "sacraments.group.healing": "Sacramentos de curación",
    "sacraments.group.service": "Sacramentos al servicio de la comunidad",
  },
  fr: {
    "sacraments.group.initiation": "Sacrements de l’initiation chrétienne",
    "sacraments.group.healing": "Sacrements de guérison",
    "sacraments.group.service": "Sacrements au service de la communion",
  },
  it: {
    "sacraments.group.initiation": "Sacramenti dell’iniziazione cristiana",
    "sacraments.group.healing": "Sacramenti di guarigione",
    "sacraments.group.service": "Sacramenti al servizio della comunione",
  },
  de: {
    "sacraments.group.initiation": "Sakramente der christlichen Initiation",
    "sacraments.group.healing": "Sakramente der Heilung",
    "sacraments.group.service": "Sakramente des Dienstes an der Gemeinschaft",
  },
  pt: {
    "sacraments.group.initiation": "Sacramentos da iniciação cristã",
    "sacraments.group.healing": "Sacramentos de cura",
    "sacraments.group.service": "Sacramentos ao serviço da comunhão",
  },
  pl: {
    "sacraments.group.initiation": "Sakramenty wtajemniczenia chrześcijańskiego",
    "sacraments.group.healing": "Sakramenty uzdrowienia",
    "sacraments.group.service": "Sakramenty w służbie komunii",
  },
  la: {
    "sacraments.group.initiation": "Sacramenta initiationis christianae",
    "sacraments.group.healing": "Sacramenta sanationis",
    "sacraments.group.service": "Sacramenta in servitium communionis",
  },
  tl: {
    "sacraments.group.initiation": "Mga Sakramento ng pagpapasimula sa buhay-Kristiyano",
    "sacraments.group.healing": "Mga Sakramento ng pagpapagaling",
    "sacraments.group.service": "Mga Sakramento sa paglilingkod sa pakikipag-isa",
  },
  vi: {
    "sacraments.group.initiation": "Các bí tích khai tâm Kitô giáo",
    "sacraments.group.healing": "Các bí tích chữa lành",
    "sacraments.group.service": "Các bí tích phục vụ sự hiệp thông",
  },
  ko: {
    "sacraments.group.initiation": "그리스도교 입문 성사",
    "sacraments.group.healing": "치유의 성사",
    "sacraments.group.service": "친교에 봉사하는 성사",
  },
  zh: {
    "sacraments.group.initiation": "入门圣事",
    "sacraments.group.healing": "治疗圣事",
    "sacraments.group.service": "为共融服务的圣事",
  },
};
