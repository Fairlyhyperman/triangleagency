import { taItemSheet } from "./item-sheet.js";

export class taRequisitionSheet extends taItemSheet {
  static DEFAULT_ICON = "/icons/requisition-icon.png";

  static PARTS = {
    form: {
      template: "systems/triangleagency/templates/item-requisition-sheet.hbs"
    }
  };
}