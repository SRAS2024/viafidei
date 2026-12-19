/**
 * Lane sacraments (1.5): the sacraments a member has received. Saved › Sacraments shows them as the
 * owner's medallions, each opening a card of what the Church teaches; each sacrament's page adds
 * or removes it with one box (Holy Orders by its degree); Profile shows them under the name.
 * Spread after the base dictionary and the earlier parts (../../en.ts). Every language file of
 * this part has exactly these keys (a missing or extra one is a type error).
 */
export const v15sen = {
  /**
   * The box on the Anointing of the Sick page, drawn after its plus (the other six draw the
   * sacrament's own name). Spoken as drawn (Voice Control).
   */
  "sacraments.box.anointing": "Received Anointing of the Sick",
  /** What the box does, said after its name: before it is added, and once it is. */
  "sacraments.addHint": "Adds it to your sacraments. They show in “Saved” and under your name.",
  "sacraments.receivedHint": "It is in your sacraments. Removes it, after asking you first.",
  /** Said once it is done (agrees with nothing in {title}). */
  "sacraments.said.added": "Added to your sacraments: {title}.",
  "sacraments.said.removed": "Removed from your sacraments: {title}.",
  /** The question before it is taken away. */
  "sacraments.removeQuestion": "Remove “{title}” from your sacraments?",
  /** Holy Orders: its box once added (spoken as drawn; the degree is its value), and its hints. */
  "sacraments.orders.change": "Change Ordination",
  "sacraments.orders.addHint": "Opens the three orders: deacon, priest and bishop.",
  "sacraments.orders.changeHint": "Opens the three orders, to change or remove yours.",
  /** The sheet of the three orders: its sentence, its last row, and what is said on a change. */
  "sacraments.orders.lede": "Which order did you receive?",
  "sacraments.orders.remove": "Remove Holy Orders",
  "sacraments.orders.changed": "Ordination changed: {degree}.",
  /** The sheet that opens when nobody is logged in. */
  "sacraments.signInTitle": "Your sacraments",
  "sacraments.signIn":
    "Log in to keep your sacraments in your account. They show in “Saved” and under your name.",
  /**
   * Holy Orders with its degree (the website's milestone presets of 1.5), named as the website
   * names them: the sacrament, a colon, the order (site:label.role.*).
   */
  "milestones.preset.holy-orders-deacon": "Holy Orders: Deacon",
  "milestones.preset.holy-orders-priest": "Holy Orders: Priest",
  "milestones.preset.holy-orders-bishop": "Holy Orders: Bishop",
  /** Saved › Sacraments: a medallion's hint, its card without the internet, and the empty page. */
  "saved.sacramentTileHint": "Shows what the Church teaches about it.",
  "saved.sacramentOffline": "Its description shows once you are online.",
  "saved.sacramentsHowTo": "Add yours from each sacrament’s page in “Sacraments”.",
  /** Profile: the line of medallions under the name, as one stop. */
  "profile.sacraments.spoken": "Sacraments: {list}",
} as const;

export type V15SDict = Record<keyof typeof v15sen, string>;
