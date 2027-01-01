import { taItemSheet } from "./item-sheet.js";

export class taSponsorshipSheet extends taItemSheet {
  static DEFAULT_OPTIONS = {
    position: {
      width: 600
    }
  };

  static DEFAULT_ICON = "/icons/sponsorship-icon.png";

  static PARTS = {
    form: {
      template: "systems/triangleagency/templates/item-sponsorship-sheet.hbs"
    }
  };
}