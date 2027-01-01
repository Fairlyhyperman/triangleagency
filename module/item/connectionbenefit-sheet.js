import { taItemSheet } from "./item-sheet.js";

export class taConnectionBenefitSheet extends taItemSheet {
  static DEFAULT_ICON = "/icons/connection-icon.png";

  static PARTS = {
    form: {
      template: "systems/triangleagency/templates/item-connectionbenefit-sheet.hbs"
    }
  };
}