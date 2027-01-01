import { taItemSheet } from "./item-sheet.js";

export class taAnomalySheet extends taItemSheet {
  static DEFAULT_ICON = "/icons/anomaly-icon.png";

  static PARTS = {
    form: {
      template: "systems/triangleagency/templates/item-anomaly-sheet.hbs",
      scrollable: [".abilities-list", ".abilities-content"]
    }
  };

  /** @inheritDoc */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);

    const abilities = game.items.filter(item => item.type === "AnomalyAbility" && item.system.anomaly == this.item.id)
      .sort((a, b) => a.name.localeCompare(b.name));

    // keep the selected ability between renders, default to the first one
    if (!abilities.some(item => item.id === this.tabGroups.abilities)) {
      this.tabGroups.abilities = abilities[0]?.id ?? null;
    }

    context.extra.abilities = [];
    for (const item of abilities) {
      context.extra.abilities.push({
        id: item.id,
        name: item.name,
        reference: item.system.reference,
        active: item.id === this.tabGroups.abilities,
        rendered: await game.ta.helpers.taHelper.renderAnomalyAbility({
          ability: item,
          anomaly: this.item.name,
          actionable: false,
          showTitle: false
        })
      });
    }

    return context;
  }
}