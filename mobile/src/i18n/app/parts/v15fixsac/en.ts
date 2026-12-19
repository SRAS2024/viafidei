/**
 * Lane sacsave (1.5 review fixes): Holy Orders' own name where it names the sacrament as a whole:
 * the box on its page, drawn after the plus and spoken as drawn (Voice Control); the title of the
 * sheet of the three orders; the order's name when the box says which was received; and a Holy
 * Orders that 1.4 recorded without its order. It is the first word of each order's name ("Holy
 * Orders: Deacon", part v15s) and the website's name for the milestone, so one sacrament has one
 * name from the box to Saved and Profile. Spanish and Polish name it "Orden sagrado" and
 * "Sakrament święceń", as their orders are named (their Sacraments page keeps its own title,
 * sacrament.holyOrders: "Orden sacerdotal", "Kapłaństwo"). Spread after the base dictionary and
 * the earlier parts (../../en.ts). Every language file of this part has exactly these keys (a
 * missing or extra one is a type error).
 */
export const v15fixsacen = {
  "milestones.preset.holy-orders": "Holy Orders",
} as const;

export type V15FixSacDict = Record<keyof typeof v15fixsacen, string>;
