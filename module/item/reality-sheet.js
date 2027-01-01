import { taItemSheet } from "./item-sheet.js";

export class taRealitySheet extends taItemSheet {
  static DEFAULT_ICON = "/icons/reality-icon.png";

  static PARTS = {
    form: {
      template: "systems/triangleagency/templates/item-reality-sheet.hbs"
    }
  };
}