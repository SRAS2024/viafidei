import type { ImageSourcePropType } from "react-native";

import type { SacramentKey } from "@/screens/sections";

/**
 * K1 (1.3): the painting a sacrament the member saved shows in Saved › Sacraments: one detail of
 * Rogier van der Weyden's Seven Sacraments Altarpiece (c. 1440-1445, Royal Museum of Fine Arts
 * Antwerp, KMSKA; public domain) per sacrament, each 1200 × 1500 (4:5). Sources and crop boxes:
 * assets/sacraments/SOURCES.md; the site-wide Sources page credits the altarpiece. This module is
 * the only place the pictures are referenced. The sketched badges on the sacrament list are
 * another thing (src/components/SacramentBadges.tsx) and stay as they are.
 */
export const SACRAMENT_ART: Readonly<Record<SacramentKey, ImageSourcePropType>> = {
  BAPTISM: require("../../assets/sacraments/baptism.jpg"),
  CONFIRMATION: require("../../assets/sacraments/confirmation.jpg"),
  EUCHARIST: require("../../assets/sacraments/eucharist.jpg"),
  RECONCILIATION: require("../../assets/sacraments/reconciliation.jpg"),
  ANOINTING: require("../../assets/sacraments/anointing-of-the-sick.jpg"),
  HOLY_ORDERS: require("../../assets/sacraments/holy-orders.jpg"),
  MATRIMONY: require("../../assets/sacraments/matrimony.jpg"),
};

/** Every painting's shape: width over height (4:5, a portrait). */
export const SACRAMENT_ART_ASPECT = 4 / 5;
