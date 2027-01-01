import { taItemSheet } from "./item-sheet.js";

export class taChaosEffectSheet extends taItemSheet {
  static DEFAULT_ICON = "/icons/chaos-icon.png";

  static PARTS = {
    form: {
      template: "systems/triangleagency/templates/item-chaoseffect-sheet.hbs"
    }
  };
}