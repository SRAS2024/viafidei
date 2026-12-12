import type { Locator } from "@playwright/test";

/**
 * The choices of a menu that its closed field does not show whole, each chosen in turn: the
 * field is lower than the words need, or a word is too long for it and breaks. What a
 * browser draws in a closed menu no script can read, so the same words are set beside it in
 * a paragraph of the same type and room, and the field has to be as tall as that.
 */
export function choicesNotShownWhole(menu: Locator): Promise<string[]> {
  return menu.evaluate((node) => {
    const select = node as HTMLSelectElement;
    const chosen = select.selectedIndex;
    const style = getComputedStyle(select);
    const paragraph = document.createElement("div");
    for (const property of [
      "box-sizing",
      "font-family",
      "font-size",
      "font-style",
      "font-variant-numeric",
      "font-weight",
      "letter-spacing",
      "line-height",
      "min-height",
      "padding-bottom",
      "padding-left",
      "padding-right",
      "padding-top",
    ]) {
      paragraph.style.setProperty(property, style.getPropertyValue(property));
    }
    paragraph.style.border = `${style.borderTopWidth} solid`;
    paragraph.style.position = "absolute";
    paragraph.style.visibility = "hidden";
    paragraph.style.width = `${select.getBoundingClientRect().width}px`;
    select.after(paragraph);
    const cut = [...select.options].flatMap((option, index) => {
      select.selectedIndex = index;
      paragraph.textContent = option.text;
      const needed = paragraph.getBoundingClientRect().height;
      const whole =
        paragraph.scrollWidth <= paragraph.clientWidth &&
        select.getBoundingClientRect().height >= needed - 1;
      return whole ? [] : [option.text];
    });
    select.selectedIndex = chosen;
    paragraph.remove();
    return cut;
  });
}
