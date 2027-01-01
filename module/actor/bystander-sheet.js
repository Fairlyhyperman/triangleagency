import { taActorSheet } from "./actor-sheet.js";

export class taActorBystanderSheet extends taActorSheet {
  static DEFAULT_OPTIONS = {
    classes: ["bystander"],
    position: {
      width: 500
    },
    actions: {
      showPlayers: taActorBystanderSheet._onShowPlayers,
      pinToGM: taActorBystanderSheet._onPinToGM
    }
  };

  static PARTS = {
    form: {
      template: "systems/triangleagency/templates/actor-bystander-sheet.hbs"
    }
  };

  /** @override */
  tabGroups = {
    primary: "bystander"
  };

  /** @inheritDoc */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    context.showAgency = game.user.isGM || this.actor.isOwner;
    context.enrichedNotes = await this._enrich(this.actor.system.gmnotes);
    return context;
  }

  /** @inheritDoc */
  _getFrameButtons(options) {
    const buttons = super._getFrameButtons(options);
    if (game.user.isGM) {
      buttons.unshift({
        icon: "fa-solid fa-thumbtack",
        label: "TA.GM.PinToScreen",
        action: "pinToGM"
      });
    }
    buttons.unshift({
      icon: "fa-solid fa-eye",
      label: "TA.ShowPlayersImage",
      action: "showPlayers"
    });
    return buttons;
  }

  /** @this {taActorBystanderSheet} */
  static async _onPinToGM(event, target) {
    const data = game.ta.helpers.taHelper.getGMScreenData();
    data.others[this.actor.id] = this.actor.name;
    game.ta.helpers.taHelper.setGMScreenData(data)
  }

  /** @this {taActorBystanderSheet} */
  static async _onShowPlayers(event, target) {
    const ip = new foundry.applications.apps.ImagePopout({
      src: this.actor.img,
      window: { title: this.actor.name }
    });
    ip.render({ force: true });
    ip.shareImage();
  }
}