const { JournalEntryPageHandlebarsSheet } = foundry.applications.sheets.journal;

export class PlaywallSheet extends JournalEntryPageHandlebarsSheet {
  static DEFAULT_OPTIONS = {
    classes: ["triangleagency", "playwall", "themed", "theme-light"],
    includeTOC: true,
    position: {
      width: 1000,
      height: 800
    },
    window: {
      resizable: false
    },
    actions: {
      addTrack: PlaywallSheet._onAddTrack
    },
    sheetConfig: false
  };

  /** @override */
  static EDIT_PARTS = {
    content: {
      template: "systems/triangleagency/templates/journal-playwall-sheet-edit.hbs"
    }
  };

  /** @override */
  static VIEW_PARTS = {
    content: {
      template: "systems/triangleagency/templates/journal-playwall-sheet-view.hbs"
    }
  };

  /** @override */
  get title() {
    return this.page.name;
  }

  /** @override */
  get isView() {
    return super.isView || !this.isEditable;
  }

  /**
   * The references stored in the page. They are missing if it was not created with the "Add Playwall" button
   * @type {{gmnotes: string, abilities: object, requisitions: object, tracks: object}}
   */
  get references() {
    return Object.assign({ gmnotes: "", abilities: {}, requisitions: {}, tracks: {} }, this.page.flags.ta);
  }

  /* -------------------------------------------- */
  /*  Rendering                                   */
  /* -------------------------------------------- */

  /** @override */
  _canRender(options) {
    if (options.resync || !this.rendered || this.isView) { return true }
    // do not lose the changes of an open text editor
    return !this.element.querySelector("prose-mirror.active")?.isDirty();
  }

  /** @inheritDoc */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const data = this.page.system;
    const references = this.references;

    Object.assign(context, {
      isGM: game.user.isGM,
      code: data.code,
      aspect: data.aspect || "undefined",
      system: data,
      data: references,
      hasTrack: Object.keys(references.tracks).length > 0
    });

    context.content = await foundry.applications.ux.TextEditor.implementation.enrichHTML(data.content ?? "", {
      secrets: this.page.isOwner,
      relativeTo: this.page
    });

    context.requisitions = game.items.filter(item => item.type == "Requisition" && item.id in references.requisitions)
      .map(requisition => {return {
        id: requisition.id,
        name: requisition.name,
        description: requisition.system.description,
        cost: requisition.system.cost
      }})
      .sort((a, b) => a.name.localeCompare(b.name));

    if (this.isView) {
      context.abilities = await this._renderAbilities();
      context.track = context.hasTrack ? await this._renderTrack() : null;
    }
    else {
      context.lists = { aspects: game.ta.config.playwallLists.aspects };
      context.abilities = this._prepareAbilities();
      context.viewers = this._prepareViewers();
    }

    return context;
  }

  /**
   * Anomaly abilities referenced by the page
   * @returns {Item[]}
   */
  _getAbilities() {
    const abilities = this.references.abilities;
    return game.items.filter(item => item.type == "AnomalyAbility" && item.id in abilities);
  }

  /**
   * Abilities of the page, ready to be displayed
   * @returns {Promise<object[]>}
   */
  async _renderAbilities() {
    return Promise.all(this._getAbilities().map(async ability => {
      return {
        name: ability.name,
        render: await game.ta.helpers.taHelper.renderAnomalyAbility({
          ability,
          qas: null,
          anomaly: null,
          actionable: false,
          showTitle: true
        })
      };
    }));
  }

  /**
   * Abilities of the page with their merge options, ready to be edited
   * @returns {object[]}
   */
  _prepareAbilities() {
    const references = this.references.abilities;

    return this._getAbilities().map(ability => {
      const reference = references[ability.id];
      const context = {
        ...reference,
        id: ability.id,
        name: ability.name,
        showTargets: reference.mergeAction != "add"
      };

      if (context.showTargets) {
        // get the valid targets
        const exclusions = Object.keys(references);
        for (const [id, other] of Object.entries(references)) {
          if (id != ability.id && other.targetAbilityId) { exclusions.push(other.targetAbilityId) }
        }
        context.targetList = game.items.filter(item => item.type == "AnomalyAbility" &&
            item.system.anomaly == reference.targetAnomalyId &&
            !exclusions.includes(item.id)
          )
          .map(target => {return {
            id: target.id,
            name: target.name + (target.system.reference ? " (" + target.system.reference + ")" : "")
          }})
          .sort((a, b) => a.name.localeCompare(b.name));
        context.targetList.unshift({ id: "", name: "" });
      }

      return context;
    });
  }

  /**
   * Names of the agents whose players have access to the page
   * @returns {string[]}
   */
  _prepareViewers() {
    const ownership = this.page.ownership;
    const access = game.users.players.map(player => player.id).filter(id => ownership[id] > 0);
    const agents = game.actors.filter(actor => actor.type === "Agent" && actor.hasPlayerOwner &&
      access.some(id => actor.ownership[id] > 0)
    );
    return [...new Set(agents.map(agent => agent.name))].sort();
  }

  /** @returns {Promise<string>} */
  async _renderTrack() {
    const code = this.page.system.code;
    const track = { ...this.references.tracks, id: code, name: code };

    if (!track.shared) {
      const actor = game.user.character;
      track.value = actor?.system.allPlaywall?.includes(code) ? (actor.getPlaywall(code).extra?.value || 0) : 0;
    }

    return game.ta.helpers.taHelper.renderTrack({
      track,
      columns: track.wrap,
      canstrike: false,
      connectors: true,
      startIcon: "&#9654;",
      showMilestoneContent: false,
      render: true,
      canaction: true,
      renderOptions: {
        trackClass: game.ta.config.aspects.anomaly.colorClass,
        trackType: "anomaly",
        boxClass: "playwall"
      }
    });
  }

  /** @inheritDoc */
  async _onRender(context, options) {
    await super._onRender(context, options);

    if (this.isView) {
      for (const box of this.element.querySelectorAll(".playwall.track-action")) {
        box.addEventListener("click", this._onClickTrack.bind(this));
      }
      return;
    }

    // these fields are not part of the form
    const listeners = {
      "#playwallReference": this._onChangeReference,
      ".abilityAction": this._onChangeAbilityAction,
      ".abilityTarget": this._onChangeAbilityTarget,
      ".trackData": this._onChangeTrack
    };
    for (const [selector, listener] of Object.entries(listeners)) {
      for (const input of this.element.querySelectorAll(selector)) {
        input.addEventListener("change", event => {
          event.stopPropagation();
          listener.call(this, event);
        });
      }
    }

    if (game.user.isGM) { this._addReferences() }
  }

  /**
   * Store the abilities and requisitions which use the code of the page
   */
  async _addReferences() {
    const code = this.page.system.code;
    if (!code) { return }

    const { abilities, requisitions } = this.references;
    const update = {};
    for (const item of game.items) {
      if (item.system.reference != code) { continue }
      if (item.type == "AnomalyAbility" && abilities[item.id] == null) {
        update["flags.ta.abilities." + item.id] = {
          mergeAction: "add",
          targetAnomalyId: item.system.anomaly,
          targetAbilityId: ""
        };
      }
      else if (item.type == "Requisition" && requisitions[item.id] == null) {
        update["flags.ta.requisitions." + item.id] = item.name;
      }
    }
    if (Object.keys(update).length > 0) { await this.page.update(update) }
  }

  /* -------------------------------------------- */
  /*  Event Handlers                              */
  /* -------------------------------------------- */

  /** @this {PlaywallSheet} */
  static async _onAddTrack(event, target) {
    if (!this.isEditable) { return }
    await this.page.update({
      "flags.ta.tracks.size": 10,
      "flags.ta.tracks.wrap": 10,
      "flags.ta.tracks.value": 0
    });
  }


  async _onClickTrack(event) {
    const target = event.currentTarget;
    const id = target.dataset.id;
    let value = Number(target.dataset.value);
    if (target.classList.contains("track-checked")) { value -= 1 }

    if (this.references.tracks.shared) {
      if (game.user == game.users.activeGM) {
        await this.page.update({"flags.ta.tracks.value": value});
      }
      else {
        game.system.socketHandler.emit("setJournalTrack", {
          journalId: this.page.parent.id,
          pageId: this.page.id,
          value: value
        });
      }
    }
    else {
      const actor = game.user.character;
      if (actor?.system.allPlaywall?.includes(id)) {
        const trackRef = actor.getPlaywall(id);
        await actor.update({
          ["system.achievements." + trackRef.context + "." + id + ".value"]: value
        });
        // the value belongs to the agent, so the page is not refreshed by the update
        this.render();
      }
    }
  }


  async _onChangeTrack(event) {
    const target = event.target;
    const id = target.dataset.id;
    const value = Number(id == "shared" ? target.checked : target.value);

    const update = {};
    if (id == "size" && value == 0) {
      for (const key of Object.keys(this.references.tracks)) {
        update["flags.ta.tracks." + key] = new foundry.data.operators.ForcedDeletion();
      }
    }
    else {
      update["flags.ta.tracks." + id] = value;
    }
    await this.page.update(update);
  }


  async _onChangeReference(event) {
    const update = {"system.code": event.target.value};
    for (const id of Object.keys(this.references.abilities)) {
      update["flags.ta.abilities." + id] = new foundry.data.operators.ForcedDeletion();
    }
    await this.page.update(update);
  }


  async _onChangeAbilityAction(event) {
    const { value, dataset } = event.target;
    const update = {["flags.ta.abilities." + dataset.id + ".mergeAction"]: value};
    if (value == "add") {
      update["flags.ta.abilities." + dataset.id + ".targetAbilityId"] = "";
    }
    await this.page.update(update);
  }


  async _onChangeAbilityTarget(event) {
    const { value, dataset } = event.target;
    if (value == "") { return }
    await this.page.update({["flags.ta.abilities." + dataset.id + ".targetAbilityId"]: value});
  }
}