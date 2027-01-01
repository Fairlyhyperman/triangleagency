import { taActorSheet } from "./actor-sheet.js";

export class taActorAnomalySheet extends taActorSheet {
  static DEFAULT_OPTIONS = {
    position: {
      height: 550
    },
    actions: {
      pinToGM: taActorAnomalySheet._onPinToGM,
      setType: taActorAnomalySheet._onSetType,
      setStability: taActorAnomalySheet._onSetStability,
      addChaosEffect: taActorAnomalySheet._onAddChaosEffect,
      activateChaosEffect: taActorAnomalySheet._onActivateChaosEffect,
      deleteChaosEffect: taActorAnomalySheet._onDeleteChaosEffect
    }
  };

  static LOCKABLE = true;

  static PARTS = {
    form: {
      template: "systems/triangleagency/templates/actor-anomaly-sheet.hbs"
    }
  };

  /** @override */
  tabGroups = {
    primary: "anomaly"
  };

  /** @inheritDoc */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const data = this.actor.system;

    context["domain-status"] = this.actor.name + " " + game.i18n.localize(
      data.indomain ? "TA.AnomalyDomainStatusIn" : "TA.AnomalyDomainStatusOut"
    );

    switch (data.type) {
      case "major":
        context["type-major-status"] = "-select";
        context["type-minor-status"] = "-unselect";
        context["type-name"] = game.i18n.localize("TYPES.Actor.Anomaly");
        break;
      case "minor":
        context["type-major-status"] = "-unselect";
        context["type-minor-status"] = "-select";
        context["type-name"] = game.i18n.localize("TA.MinorAnomaly");
        break;
    }

    context.extra.chaosEffects = this._prepareChaosEffects(context.editable);

    context.extra.stabilityTrack = [];
    for (let i = 1; i <= data.stability; i++) {
      context.extra.stabilityTrack.push(i <= data.currentStability);
    }

    context.enrichedNotes = await this._enrich(data.notes);

    return context;
  }

  /**
   * Chaos effects sorted by cost, with the cost reduced while the anomaly is in its domain
   * @param {boolean} editable
   * @returns {object[]}
   */
  _prepareChaosEffects(editable) {
    const data = this.actor.system;
    const availableChaos = Number(game.settings.get("triangleagency", "chaos") || 0);

    const effects = Object.entries(data.chaosEffects ?? {}).map(([id, effect]) => {
      let cost = Number(effect.cost);
      if (data.indomain && !editable) {
        cost = cost <= 3 ? 0 : Math.ceil(cost / 3);
      }
      return {
        id: id,
        name: effect.name,
        cost: cost,
        description: effect.description,
        available: cost <= availableChaos || editable
      };
    });
    effects.sort((a, b) => (a.cost - b.cost || a.name.localeCompare(b.name)));

    // keep the selected effect between renders, default to the first one
    if (!effects.some(effect => effect.id === this.tabGroups.chaos)) {
      this.tabGroups.chaos = effects[0]?.id ?? null;
    }
    for (const effect of effects) {
      effect.active = effect.id === this.tabGroups.chaos;
    }

    return effects;
  }

  /** @inheritDoc */
  async _onRender(context, options) {
    await super._onRender(context, options);
    for (const input of this.element.querySelectorAll(".indomain")) {
      input.addEventListener("change", this._onSetInDomain.bind(this));
    }
  }

  /** @inheritDoc */
  _getFrameButtons(options) {
    const buttons = super._getFrameButtons(options);
    if (game.user.isGM) {
      // next to the lock button
      const index = buttons.findIndex(button => button.action === "toggleLock") + 1;
      buttons.splice(index, 0, {
        icon: "fa-solid fa-thumbtack",
        label: "TA.GM.PinToScreen",
        action: "pinToGM"
      });
    }
    return buttons;
  }

  /** @this {taActorAnomalySheet} */
  static async _onPinToGM(event, target) {
    const data = game.ta.helpers.taHelper.getGMScreenData();
    data.antagonists[this.actor.id] = {
      name: this.actor.name,
      type: this.actor.system.type
    };
    game.ta.helpers.taHelper.setGMScreenData(data);
  }

  /** @this {taActorAnomalySheet} */
  static async _onSetType(event, target) {
    if (!this.isEditable) { return }

    const type = target.dataset.type;
    if (type != this.actor.system.type) {
      await this.actor.update({"system.type": type});
    }
  }

  /** @this {taActorAnomalySheet} */
  static async _onSetStability(event, target) {
    if (!this.isEditable) { return }

    let value = Number(target.dataset.id) + 1;
    if (value == this.actor.system.currentStability) { value -= 1; }
    await this.actor.update({"system.currentStability": value});
  }

  /** @this {taActorAnomalySheet} */
  static async _onAddChaosEffect(event, target) {
    if (!this.isEditable || this.actor.system.lock) { return }

    await this.actor.update({
      ["system.chaosEffects." + foundry.utils.randomID()]: {
        "name": "New Chaos Effect",
        "cost": 1,
        "description": "Description goes here"
      }
    });
  }

  /** @this {taActorAnomalySheet} */
  static async _onActivateChaosEffect(event, target) {
    if (!this.actor.system.lock) { return }

    const cost = Number(target.dataset.cost);
    const currentChaos = Number(game.settings.get("triangleagency", "chaos") || 0);
    if (cost > currentChaos) { return }

    const effect = this.actor.system.chaosEffects[target.dataset.id];

    const speaker = this.actor.system.hideName ? ChatMessage.getSpeaker({ alias: game.i18n.localize("TYPES.Actor.Anomaly") }) : ChatMessage.getSpeaker({ actor: this.actor });

    let msg = speaker.alias + " " + game.i18n.localize("TA.Anomaly.PerformChaosEffect");
    msg = msg.replace("[effect]", effect.name);
    msg = '<span>' + msg + '</span>';

    game.ta.entities.taChatMessage.create({
      user: game.user.id,
      style: CONST.CHAT_MESSAGE_STYLES.OOC,
      sound: CONFIG.sounds.notify,
      speaker: speaker,
      flags: {
        ta: {
          message: msg
        }
      },
    });

    game.ta.applications.agencyOs.setChaos(currentChaos - cost);
  }

  /** @this {taActorAnomalySheet} */
  static async _onDeleteChaosEffect(event, target) {
    if (!this.isEditable) { return }

    const proceed = await foundry.applications.api.DialogV2.confirm({
      window: { title: game.i18n.localize("TA.Dialog.Confirm.Header") },
      content: game.i18n.localize("TA.Dialog.DeleteConfirm"),
      rejectClose: false,
      modal: true
    });

    if (proceed) {
      await this.actor.update({
        ["system.chaosEffects." + target.dataset.id]: new foundry.data.operators.ForcedDeletion()
      });
    }
  }

  async _onSetInDomain(event) {
    // not part of the form, the sheet must not be submitted
    event.stopPropagation();
    await this.actor.update({"system.indomain": event.target.checked});
  }

  /** @override */
  async _onDropItem(event, item) {
    if (!this.isEditable || this.actor.system.lock || item.type !== "ChaosEffect") { return null }

    // only one of each effect
    if (item.id in this.actor.system.chaosEffects) { return null }

    await this.actor.update({
      ["system.chaosEffects." + item.id]: {
        "name": item.name,
        "cost": Number(item.system.cost),
        "description": item.system.description
      }
    });
    return item;
  }
}