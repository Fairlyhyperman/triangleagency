import { taItemSheet } from "./item-sheet.js";

export class taCompetencySheet extends taItemSheet {
  static DEFAULT_ICON = "/icons/competency-icon.png";

  static PARTS = {
    form: {
      template: "systems/triangleagency/templates/item-competency-sheet.hbs"
    }
  };

  /** @inheritDoc */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);

    // prime the requisition choices
    context.extra.requisitions = {};
    (game.items.filter(item => item.type === "Requisition").sort((a, b) => a.name.localeCompare(b.name))).forEach(item => {
      context.extra.requisitions[item.id] = item.name;
    });

    return context;
  }
}