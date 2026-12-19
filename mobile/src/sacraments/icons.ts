/**
 * The owner's nine drawings as medallions (assets/sacrament-icons, made by
 * tools/make-sacrament-icons.swift): 96 pt for Saved › Sacraments, and 24 pt, the streak line's
 * flame, for the line under the member's name in Profile. React Native takes the @2x or @3x file
 * the screen needs.
 */
import type { ImageSourcePropType } from "react-native";

import type { IconKey } from "./received";

export const SACRAMENT_ICONS: Readonly<
  Record<IconKey, { large: ImageSourcePropType; small: ImageSourcePropType }>
> = {
  baptism: {
    large: require("../../assets/sacrament-icons/baptism.png"),
    small: require("../../assets/sacrament-icons/baptism-small.png"),
  },
  confirmation: {
    large: require("../../assets/sacrament-icons/confirmation.png"),
    small: require("../../assets/sacrament-icons/confirmation-small.png"),
  },
  eucharist: {
    large: require("../../assets/sacrament-icons/eucharist.png"),
    small: require("../../assets/sacrament-icons/eucharist-small.png"),
  },
  confession: {
    large: require("../../assets/sacrament-icons/confession.png"),
    small: require("../../assets/sacrament-icons/confession-small.png"),
  },
  anointing: {
    large: require("../../assets/sacrament-icons/anointing.png"),
    small: require("../../assets/sacrament-icons/anointing-small.png"),
  },
  matrimony: {
    large: require("../../assets/sacrament-icons/matrimony.png"),
    small: require("../../assets/sacrament-icons/matrimony-small.png"),
  },
  deacon: {
    large: require("../../assets/sacrament-icons/deacon.png"),
    small: require("../../assets/sacrament-icons/deacon-small.png"),
  },
  priest: {
    large: require("../../assets/sacrament-icons/priest.png"),
    small: require("../../assets/sacrament-icons/priest-small.png"),
  },
  bishop: {
    large: require("../../assets/sacrament-icons/bishop.png"),
    small: require("../../assets/sacrament-icons/bishop-small.png"),
  },
};

/** The medallion's sizes, in points. */
export const MEDALLION = { large: 96, small: 24 } as const;

/** Up to this size the small set is sharp; above it the large one is drawn smaller. */
const SMALL_UP_TO = 30;

/** Pure and tested: the file for a medallion drawn `size` points across. */
export const medallionSource = (icon: IconKey, size: number): ImageSourcePropType =>
  size <= SMALL_UP_TO ? SACRAMENT_ICONS[icon].small : SACRAMENT_ICONS[icon].large;
