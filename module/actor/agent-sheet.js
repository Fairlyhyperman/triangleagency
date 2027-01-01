import { taActorSheet } from "./actor-sheet.js";

export class taAgentSheet extends taActorSheet {
  static DEFAULT_OPTIONS = {
    position: {
      width: 1000,
      height: 668
    },
    actions: {
      // profile
      "ata": taAgentSheet._onQualityCheck,
      setQAPip: taAgentSheet._onSetQAPip,
      resetQAs: taAgentSheet._onResetQAs,
      conflictResolution: taAgentSheet._onConflictResolution,
      lifeInsurance: taAgentSheet._onLifeInsurance,
      rollSkillCheck: taAgentSheet._onRollSkillCheck,
      showPlaywall: taAgentSheet._onShowPlaywall,
      // anomaly
      "anomaly-ability": taAgentSheet._onQualityCheck,
      toggleDie: taAgentSheet._onToggleDie,
      deleteAbility: taAgentSheet._onDeleteAbility,
      togglePeerReview: taAgentSheet._onTogglePeerReview,
      // reality
      addRelationship: taAgentSheet._onAddRelationship,
      deleteRelationship: taAgentSheet._onDeleteRelationship,
      connectionBonus: taAgentSheet._onConnectionBonus,
      showBystander: taAgentSheet._onShowBystander,
      // competency
      deleteRequisition: taAgentSheet._onDeleteRequisition,
      // agency
      togglePlaywallLock: taAgentSheet._onTogglePlaywallLock,
      gotoPlaywall: taAgentSheet._onGotoPlaywall
    }
  };

  static PARTS = {
    form: {
      template: "systems/triangleagency/templates/actor-agent-sheet.hbs",
      scrollable: [
        ".anomaly-list", ".anomaly-content",
        ".relationships-list", ".relationships-content",
        ".requisition-list", ".requisition-content"
      ]
    }
  };

  /** @override */
  tabGroups = {
    primary: "profile"
  };

  /**
   * Special dice which will be added to the next anomaly ability roll
   * @type {{d6: boolean, d10: boolean}}
   */
  _anomalyDice = { d6: false, d10: false };

  /* -------------------------------------------- */
  /*  Rendering                                   */
  /* -------------------------------------------- */

  /** @inheritDoc */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const data = this.actor.system;
    const extra = context.extra;

    extra.manualStanding = game.ta.settings.manualStanding;
    const standing = extra.manualStanding ? data.agency.standing : Math.min(data.agency.career.demerits, 10);
    extra.standing = game.i18n.localize("TA.Standing" + standing);

    extra.playerExtra = game.user.isGM || game.ta.settings.playerExtra;
    extra.playerPlaywallTracks = game.user.isGM || game.ta.settings.playerPlaywallTracks;
    extra.anomalyDice = this._anomalyDice;

    extra.qas = Object.keys(data.qa)
      .map(qa => { return { qa: qa, name: game.i18n.localize("TA.Quality." + qa), data: data.qa[qa] }})
      .sort((a, b) => a.name.localeCompare(b.name));

    const mission = game.ta.helpers.taHelper.currentMission();
    extra.missionObjectives = mission ? Object.values(mission.system.objectives).map(objective => objective.display) : [];

    extra.anomaly = data.anomaly.type != "" ? await this._prepareAnomaly() : null;
    extra.worklife = await this._prepareWorklife();
    await this._prepareReality(extra);

    extra.competency = null;
    if (data.competency.type != "") {
      const competency = await fromUuid(data.competency.type);
      extra.competency = { name: competency?.name, system: competency?.system };
    }

    extra.requisitions = await this._prepareRequisitions();
    await this._prepareRelationships(extra);

    extra.playwall = {};
    for (const [aspect, codes] of Object.entries(data.achievements)) {
      extra.playwall[aspect] = Object.keys(codes).sort().join(", ");
    }
    extra.showPlaywallButton = data.allPlaywall.length > 0;

    extra.timeTrack = await this._prepareTimeTrack();

    context.enrichedNotes = await this._enrich(data.notes);
    context.enrichedGMNotes = await this._enrich(data.gmNotes);

    return context;
  }

  /**
   * Mark the selected entry of a nested tab group. It is kept between renders and defaults to the first one
   * @param {string} group
   * @param {{id: string}[]} entries
   * @returns {object[]}
   */
  _selectTab(group, entries) {
    if (!entries.some(entry => entry.id === this.tabGroups[group])) {
      this.tabGroups[group] = entries[0]?.id ?? null;
    }
    for (const entry of entries) {
      entry.selected = entry.id === this.tabGroups[group];
    }
    return entries;
  }

  /**
   * Items of the agent, sorted by name
   * @param {string} type
   * @returns {Item[]}
   */
  _getItems(type) {
    return this.actor.items.filter(item => item.type === type).sort((a, b) => a.name.localeCompare(b.name));
  }

  /** @returns {Promise<object>} */
  async _prepareAnomaly() {
    const data = this.actor.system;

    const abilities = await Promise.all(this._getItems("AnomalyAbility").map(async item => {
      const improvement = item.system.improvement;
      return {
        id: item.id,
        name: item.name,
        reference: item.system.reference,
        practiced: improvement.practiced,
        canImprove: improvement.question != "",
        improvement: {
          visible: improvement.visible,
          showReview: improvement.visible,
          question: improvement.question,
          answers: await this._preparePeerReview(item)
        },
        rendered: await game.ta.helpers.taHelper.renderAnomalyAbility({
          ability: item,
          qas: data.qa,
          anomaly: data.anomaly.name,
          actionable: true,
          showTitle: false
        })
      };
    }));

    return {
      name: data.anomaly.name,
      abilities: this._selectTab("anomaly", abilities)
    };
  }

  /**
   * Peer review answers of an ability, with their rendered tracks
   * @param {Item} ability
   * @returns {Promise<object[]>}
   */
  async _preparePeerReview(ability) {
    const answers = Object.entries(ability.system.improvement.answers)
      .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }));

    return Promise.all(answers.map(async ([key, answer]) => {
      return {
        text: answer.text,
        track: await game.ta.helpers.taHelper.renderTrack({
          track: { ...answer.track, id: ability.id, name: key, milestones: this._getPeerReviewMilestones(answer) },
          columns: answer.track.size,
          startIcon: "&#9654;",
          render: true,
          showMilestoneContent: true,
          renderOptions: {
            trackClass: CONFIG.TA.aspects.anomaly.colorClass,
            trackType: "anomaly",
            boxClass: "peerreview"
          }
        })
      };
    }));
  }

  /**
   * The last box of a peer review track unlocks a playwall code
   * @param {{track: object, nextStage: string}} answer
   * @returns {Object<string>}
   */
  _getPeerReviewMilestones(answer) {
    return { ...answer.track.milestones, [answer.track.size]: answer.nextStage };
  }

  /** @returns {Promise<Object<string>>} */
  async _prepareWorklife() {
    const worklife = {};
    for (const aspect of ["anomaly", "reality", "competency"]) {
      const data = this.actor.system[aspect];
      if (data.type == "") { continue }
      worklife[aspect] = await game.ta.helpers.taHelper.renderTrack({
        track: { ...data.workLife, size: 30, milestones: CONFIG.TA.playwall[aspect].worklife },
        columns: 15,
        canstrike: true,
        startIcon: "&#9654;",
        render: true,
        showMilestoneContent: true,
        renderOptions: {
          trackClass: CONFIG.TA.aspects[aspect].colorClass,
          trackType: aspect,
          boxClass: "worklife"
        }
      });
    }
    return worklife;
  }

  /** @param {object} extra */
  async _prepareReality(extra) {
    const data = this.actor.system.reality;
    extra.reality = null;
    extra.triggerTrack = "";
    if (data.type == "") { return }

    const reality = await fromUuid(data.type);
    extra.reality = { name: reality?.name, system: reality?.system };
    if (!reality) { return }

    extra.triggerTrack = await game.ta.helpers.taHelper.renderTrack({
      track: { ...reality.system.realityTrigger.track, value: data.triggerValue },
      columns: 5,
      showMilestoneContent: true,
      canstrike: false,
      startIcon: "&#9654;",
      render: true,
      canaction: true,
      renderOptions: {
        trackClass: CONFIG.TA.aspects.reality.colorClass + " center",
        trackType: "reality",
        boxClass: "realitytrigger"
      }
    });
  }

  /** @returns {Promise<object[]>} */
  async _prepareRequisitions() {
    const requisitions = await Promise.all(this._getItems("Requisition").map(async requisition => {
      const data = requisition.system;
      return {
        id: requisition.id,
        name: requisition.name,
        system: data,
        trackDisplay: data.unlimited ? "" : await game.ta.helpers.taHelper.renderTrack({
          track: {
            id: requisition.id,
            value: data.used,
            size: data.missionUses
          },
          columns: data.missionUses,
          canstrike: false,
          startIcon: "&#9654;",
          render: true,
          canaction: true,
          renderOptions: {
            trackClass: CONFIG.TA.aspects.competency.colorClass + " center",
            trackType: "competency",
            boxClass: "requisition-box"
          }
        })
      };
    }));
    return this._selectTab("requisition", requisitions);
  }

  /** @param {object} extra */
  async _prepareRelationships(extra) {
    const data = this.actor.system;
    const types = {
      relationship: { label: "TA.Agent.Connection", context: "reality", columns: 9, icon: "fa-globe" },
      fugitive: { label: "TA.Agent.Connection", context: "anomaly", columns: 9, icon: "fa-bolt" },
      tether: { label: "TA.Agent.Tether", context: "reality", columns: 15, icon: "fa-thumbtack" }
    };

    const relationships = await Promise.all(Object.entries(data.reality.relationships).map(async ([id, source]) => {
      const type = types[source.type] ?? types.relationship;
      const benefit = source.bonus != "" ? game.items.get(source.bonus) : null;
      const milestone = '<i class="fa-solid ' + type.icon + ' fa-lg" style="vertical-align: middle; margin: auto"></i>';

      return {
        ...source,
        id: id,
        active: source.network || source.active,
        bonusName: benefit?.name ?? game.i18n.localize("TA.Agent.ConnectionBonus"),
        bonusDescription: benefit?.system.description,
        typeDisplay: game.i18n.localize(type.label),
        typeContext: type.context,
        trackDisplay: await game.ta.helpers.taHelper.renderTrack({
          track: {
            ...source.track,
            id: id,
            milestones: { ...source.track.milestones, [source.type == "tether" ? 30 : 9]: milestone }
          },
          columns: type.columns,
          canstrike: false,
          startIcon: "&#9654;",
          render: true,
          canaction: true,
          showMilestoneContent: true,
          renderOptions: {
            trackClass: CONFIG.TA.aspects[type.context].colorClass,
            trackType: "reality",
            boxClass: "connection-box"
          }
        })
      };
    }));
    relationships.sort((a, b) => a.name.localeCompare(b.name));

    extra.relationships = this._selectTab("relationships", relationships);
    extra.networkSize = relationships.filter(relationship => relationship.network).length;
    extra.canTether = "V2" in data.achievements.reality;
    extra.canSeek = "H3" in data.achievements.anomaly;
    extra.RelationshipOptions = extra.canTether || extra.canSeek;

    extra.users = {};
    for (const user of game.users.players.sort((a, b) => a.name.localeCompare(b.name))) {
      extra.users[user.name] = user.name;
    }
    extra.users["GM"] = "GM";
  }

  /** @returns {Promise<string>} */
  async _prepareTimeTrack() {
    const timeline = {};
    for (let i = 1; i <= 30; i++) { timeline[i] = i }

    return game.ta.helpers.taHelper.renderTrack({
      track: {
        id: "time",
        name: "Time",
        size: 30,
        value: this.actor.system.agency.time,
        milestones: timeline
      },
      columns: 15,
      render: true,
      startIcon: "&#9654;",
      showMilestoneContent: true,
      canaction: true,
      renderOptions: {
        trackClass: "color-purple",
        trackType: "timetrack",
        boxClass: "timebox",
        highlightMilestones: false
      }
    });
  }

  /** @inheritDoc */
  async _onRender(context, options) {
    await super._onRender(context, options);
    if (!this.isEditable) { return }

    // the boxes of the tracks come from a shared template, so they do not have actions
    const tracks = {
      ".worklife": this._onClickWorklife,
      ".peerreview": this._onClickPeerReview,
      ".abilitytrack": this._onClickAbilityTrack,
      ".realitytrigger": this._onClickRealityTrigger,
      ".connection-box": this._onClickConnectionTrack,
      ".requisition-box": this._onClickRequisitionUse,
      ".timebox": this._onClickTimeTrack
    };
    for (const [selector, listener] of Object.entries(tracks)) {
      for (const box of this.element.querySelectorAll(selector + ".track-action")) {
        box.addEventListener("click", listener.bind(this));
      }
    }

    // these fields are updated on their own instead of submitting the form
    const fields = {
      ".recordPerformance": this._onChangePerformance,
      ".qacurr": this._onChangeQACurrent,
      ".qamax": this._onChangeQAMax,
      ".setPracticed": this._onChangePracticed,
      ".playedby": this._onChangePlayedBy,
      ".requisitionNote": this._onChangeRequisitionNote,
      ".playwallReference": this._onChangePlaywallReference
    };
    for (const [selector, listener] of Object.entries(fields)) {
      for (const input of this.element.querySelectorAll(selector)) {
        input.addEventListener("change", event => {
          event.stopPropagation();
          listener.call(this, event);
        });
      }
    }
  }

  /* -------------------------------------------- */
  /*  Helpers                                     */
  /* -------------------------------------------- */

  /**
   * Value of a track after clicking one of its boxes: the last one is unchecked and the next one is checked
   * @param {number} value      The clicked box
   * @param {number} current    The current value of the track
   * @returns {number|null}     Null if the click does not change the track
   */
  static _toggleTrack(value, current) {
    if (value == current) { return value - 1 }
    if (value == current + 1) { return value }
    return null;
  }

  /**
   * @param {string} [content]
   * @returns {Promise<boolean>}
   */
  async _confirmDelete(content = game.i18n.localize("TA.Dialog.DeleteConfirm")) {
    return foundry.applications.api.DialogV2.confirm({
      window: { title: game.i18n.localize("TA.Dialog.Confirm.Header") },
      content: content,
      rejectClose: false,
      modal: true
    });
  }

  /**
   * Create a chat message from the agent
   * @param {object} ta    Content of the "ta" flags
   */
  _createMessage(ta) {
    game.ta.entities.taChatMessage.create({
      user: game.user.id,
      style: CONST.CHAT_MESSAGE_STYLES.OOC,
      sound: CONFIG.sounds.notify,
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      flags: { ta: ta }
    });
  }

  /* -------------------------------------------- */
  /*  Profile                                     */
  /* -------------------------------------------- */

  /** @this {taAgentSheet} */
  static async _onQualityCheck(event, target) {
    if (!this.isEditable) { return }
    document.activeElement.blur();
    const data = target.dataset;
    await this.resolveDiceAction("d4", { data: data, quality: data.qa });
  }


  async resolveDiceAction(dicetype, options) {
    const actorData = this.actor.system;
    const data = options.data;
    const quality = { ...actorData.qa[options.quality], id: options.quality };
    const burnout = actorData.burnoutRelease ? 0 :
      (quality.value == 0 ? 1 : 0) +
      actorData.burnout +
      (data.action == "ata" ? Number(game.settings.get("triangleagency", "burnout")) : 0);

    let msg = "";

    switch (data.action) {
      case "ata": { // Ask the Agency
        msg = game.i18n.localize("TA.Agent.AskTheAgencyMsg");
        msg = msg.replaceAll("[quality]", game.i18n.localize("TA.Quality." + data.qa));
        game.ta.helpers.taDice.rollD4({
          actor: this.actor,
          quality: quality,
          supplement: actorData.dice.d8 ? "d8" : undefined,
          burnout: burnout,
          message: msg,
          action: "ata"
        });
        break;
      }

      case "anomaly-ability": { // what it says on the tin
        const ability = this.actor.items.get(data.abilityid);
        msg = game.i18n.localize("TA.Agent.UseAbilityMsg");
        msg = msg.replaceAll("[quality]", game.i18n.localize("TA.Quality." + data.qa));
        msg = msg.replaceAll("[anomaly]", data.anomaly);
        msg = msg.replaceAll("[ability]", ability.name);
        if (ability.system.chat != "") {
          msg += "<div>" + ability.system.chat + "</div>";
        }

        const hasD6 = actorData.dice.d6 && this._anomalyDice.d6;
        const hasD10 = actorData.dice.d10 && this._anomalyDice.d10;
        const roll = {
          actor: this.actor,
          quality: quality,
          supplement: hasD6 ? "d6" : undefined,
          burnout: burnout,
          message: msg,
          action: "anomaly",
          ability: ability
        };
        if (hasD10) { game.ta.helpers.taDice.rollD10(roll) }
        else { game.ta.helpers.taDice.rollD4(roll) }

        // the special dice have been used
        if (hasD6 || hasD10) {
          this._anomalyDice = { d6: false, d10: false };
          this.render();
        }

        ability.update({"system.improvement.practiced": true});
        break;
      }
    }

    if (actorData.burnoutRelease) {
      await this.actor.update({"system.burnoutRelease": false});
    }
  }


  /** @this {taAgentSheet} */
  static async _onSetQAPip(event, target) {
    if (!this.isEditable) { return }

    const pip = Number(event.target.dataset.value);
    const quality = target.dataset.qa;
    const { value, max } = this.actor.system.qa[quality];

    // ignore the gaps between the pips, and those over the maximum
    if (!pip || pip > Number(max)) { return }

    // was the last pip clicked and active?
    await this.actor.update({["system.qa." + quality + ".value"]: pip == value ? pip - 1 : pip});
  }


  /** @this {taAgentSheet} */
  static async _onResetQAs(event, target) {
    if (!this.isEditable) { return }

    const update = {};
    for (const [quality, { value, max }] of Object.entries(this.actor.system.qa)) {
      if (value != max) { update["system.qa." + quality + ".value"] = max }
    }
    await this.actor.update(update);
  }


  async _onChangeQACurrent(event) {
    const quality = event.target.dataset.quality;
    const max = Number(this.actor.system.qa[quality].max);
    const value = Math.min(Number(event.target.value), max);
    event.target.value = value;
    await this.actor.update({["system.qa." + quality + ".value"]: value});
  }


  async _onChangeQAMax(event) {
    const quality = event.target.dataset.quality;
    const max = Number(event.target.value);
    const update = {["system.qa." + quality + ".max"]: max};
    if (this.actor.system.qa[quality].value > max) {
      update["system.qa." + quality + ".value"] = max;
    }
    await this.actor.update(update);
  }


  /**
   * Commendations and demerits are also added to the mission and career records
   */
  async _onChangePerformance(event) {
    const context = event.target.dataset.context;
    const { agency, mission } = this.actor.system;
    const old = Number(agency[context]);
    const value = Number(event.target.value);

    const update = {["system.agency." + context]: value};
    if (value > old) {
      update["system.mission." + context] = Number(mission[context]) + value - old;
    }
    if (value > Number(agency.career[context])) {
      update["system.agency.career." + context] = value;
    }
    await this.actor.update(update);
  }


  /** @this {taAgentSheet} */
  static async _onLifeInsurance(event, target) {
    if (!this.isEditable) { return }

    this._createMessage({
      message: '<span>' + game.i18n.localize("TA.Agent.LifeInsuranceMsg") + '</span>'
    });
    await this.actor.update({
      "system.agency.commendations": this.actor.system.agency.commendations - 5
    });
  }


  /** @this {taAgentSheet} */
  static async _onConflictResolution(event, target) {
    if (!this.isEditable) { return }

    const pool = game.ta.helpers.taDice.rollGroup("d4", undefined);
    pool.primary.type = "conflict";

    this._createMessage({
      dice: "conflict",
      outcome: pool,
      template: "systems/triangleagency/templates/part-conflict-outcome.hbs",
      message: '<span style="margin-bottom: 4px">' +
        game.i18n.localize("TA.Agent.ConflictResolutionMsg") +
        '</span><div id="outcome"></div>'
    });
  }


  /** @this {taAgentSheet} */
  static async _onRollSkillCheck(event, target) {
    if (!this.isEditable) { return }

    game.ta.helpers.taDice.rollD20({
      actor: this.actor,
      quality: null,
      supplement: null,
      burnout: 0
    });
  }


  /** @this {taAgentSheet} */
  static async _onShowPlaywall(event, target) {
    game.ta.helpers.taHelper.togglePlaywall();
  }


  async _onClickRealityTrigger(event) {
    const value = taAgentSheet._toggleTrack(Number(event.currentTarget.dataset.value), this.actor.system.reality.triggerValue);
    if (value === null) { return }
    await this.actor.update({"system.reality.triggerValue": value});
  }

  /* -------------------------------------------- */
  /*  Work/Life                                   */
  /* -------------------------------------------- */

  async _onClickWorklife(event) {
    const value = Number(event.currentTarget.dataset.value);
    const context = event.currentTarget.parentElement.dataset.type;
    const worklife = this.actor.system[context].workLife;
    const playwall = game.ta.config.playwall[context].worklife[String(value)];
    const path = "system." + context + ".workLife.";

    const check = () => {
      if (playwall) { game.ta.helpers.taHelper.addPlaywall(this.actor.id, playwall, context, {}) }
      return this.actor.update({[path + "value"]: value});
    };
    const strike = () => this.actor.update({[path + "strikes"]: worklife.strikes + 1});

    const canCheck = value == worklife.value + 1;
    const canStrike = 31 - value == worklife.strikes + 1;

    if (value == worklife.value) { // unselect value
      if (playwall) { game.ta.helpers.taHelper.removePlaywall(this.actor.id, playwall) }
      await this.actor.update({[path + "value"]: value - 1});
    }
    else if (31 - value == worklife.strikes) { // unselect strike
      await this.actor.update({[path + "strikes"]: worklife.strikes - 1});
    }
    else if (canCheck && canStrike) { // last box left
      new foundry.applications.api.DialogV2({
        window: { title: game.i18n.localize("TA.Dialog.Notification") },
        modal: true,
        content: '<div class="center">Do you want this box to be checked or struck?</div>',
        buttons: [
          {
            action: 'check',
            label: 'Checked',
            default: true,
          },
          {
            action: 'struck',
            label: 'Struck'
          }
        ],
        submit: result => {
          if (result == "check") { check() }
          else if (result == "struck") { strike() }
        }
      }).render({ force: true });
    }
    else if (canCheck) { await check() }
    else if (canStrike) { await strike() }
  }

  /* -------------------------------------------- */
  /*  Anomaly                                     */
  /* -------------------------------------------- */

  /** @this {taAgentSheet} */
  static async _onToggleDie(event, target) {
    if (!this.isEditable) { return }
    const type = target.dataset.type;
    this._anomalyDice[type] = !this._anomalyDice[type];
    target.classList.toggle("blink", this._anomalyDice[type]);
  }


  /** @this {taAgentSheet} */
  static async _onDeleteAbility(event, target) {
    if (!this.isEditable || !(await this._confirmDelete())) { return }

    const id = target.dataset.id;
    const playwall = this.actor.items.get(id).system.reference;
    if (playwall == "") {
      await this.actor.deleteEmbeddedDocuments('Item', [id]);
    }
    else {
      await this.actor.removePlaywall(playwall);
    }
  }


  /** @this {taAgentSheet} */
  static async _onTogglePeerReview(event, target) {
    if (!this.isEditable) { return }
    const ability = this.actor.items.get(target.dataset.id);
    await ability.update({"system.improvement.visible": !ability.system.improvement.visible});
  }


  async _onChangePracticed(event) {
    const ability = this.actor.items.get(event.target.dataset.id);
    await ability.update({"system.improvement.practiced": event.target.checked});
  }


  async _onClickAbilityTrack(event) {
    const { id, value } = event.currentTarget.dataset;
    const ability = this.actor.items.get(id);
    const newValue = taAgentSheet._toggleTrack(Number(value), ability.system.track.value);
    if (newValue === null) { return }
    await ability.update({"system.track.value": newValue});
  }


  async _onClickPeerReview(event) {
    const { id, name, value } = event.currentTarget.dataset;
    const ability = this.actor.items.get(id);
    const answer = ability.system.improvement.answers[name];
    const newValue = taAgentSheet._toggleTrack(Number(value), answer.track.value);
    if (newValue === null) { return }

    const playwall = this._getPeerReviewMilestones(answer)[value];
    if (playwall) {
      if (newValue > answer.track.value) {
        game.ta.helpers.taHelper.addPlaywall(this.actor.id, playwall, "anomaly", {});
      }
      else {
        game.ta.helpers.taHelper.removePlaywall(this.actor.id, playwall);
      }
    }
    await ability.update({["system.improvement.answers." + name + ".track.value"]: newValue});
  }

  /* -------------------------------------------- */
  /*  Reality                                     */
  /* -------------------------------------------- */

  /** @this {taAgentSheet} */
  static async _onAddRelationship(event, target) {
    if (!this.isEditable) { return }

    const type = target.dataset.type;
    const { name, size, milestone } = {
      relationship: { name: "TA.Agent.Relationship", size: 9, milestone: "Network" },
      tether: { name: "TA.Agent.Tether", size: 30, milestone: "Permanent" },
      fugitive: { name: "TA.Agent.FugitiveAnomaly", size: 9, milestone: "Ability" }
    }[type];

    const track = foundry.utils.deepClone(game.ta.config.templates.track);
    track.size = size;
    track.milestones = { [size]: milestone };

    const id = foundry.utils.randomID();
    await this.actor.update({
      ["system.reality.relationships." + id]: {
        id: id,
        name: game.i18n.localize(name),
        description: "",
        track: track,
        active: false,
        network: false,
        type: type,
        hasBenefit: type == "relationship",
        bonus: "",
        bystanderId: null,
        playedby: "GM"
      }
    });
  }


  /** @this {taAgentSheet} */
  static async _onDeleteRelationship(event, target) {
    if (!this.isEditable) { return }

    const content = '<div style="text-align: center">' + game.i18n.localize("TA.Dialog.DeleteConfirm") + "</div>";
    if (!(await this._confirmDelete(content))) { return }
    await this.actor.update({
      ["system.reality.relationships." + target.dataset.id]: new foundry.data.operators.ForcedDeletion()
    });
  }


  async _onClickConnectionTrack(event) {
    const { id, value } = event.currentTarget.dataset;
    const { type, track } = this.actor.system.reality.relationships[id];
    const newValue = taAgentSheet._toggleTrack(Number(value), track.value);
    if (newValue === null) { return }

    const path = "system.reality.relationships." + id;
    const update = {[path + ".track.value"]: newValue};
    // the last box of the track adds the relationship to the network
    if (type == "relationship" && Number(value) == track.size) {
      update[path + ".network"] = newValue == track.size;
    }
    await this.actor.update(update);
  }


  /** @this {taAgentSheet} */
  static async _onConnectionBonus(event, target) {
    if (!this.isEditable) { return }

    const id = target.dataset.id;
    const relationship = this.actor.system.reality.relationships[id];

    let msg = game.i18n.localize("TA.Agent.ActivateConnectionBonus");
    msg = msg.replaceAll("[relationship]", relationship.name);
    msg = msg.replaceAll("[bonus]", target.innerText);
    this._createMessage({ message: '<span>' + msg + '</span>' });

    await this.actor.update({["system.reality.relationships." + id + ".active"]: false});
  }


  async _onChangePlayedBy(event) {
    const relationshipId = event.target.dataset.relationshipid;
    const playerName = event.target.value;
    const { bystanderId, playedby } = this.actor.system.reality.relationships[relationshipId];

    // set the Bystander permissions, if necessary
    if (bystanderId && game.actors.get(bystanderId)) {
      const setPermissions = (name, level) => {
        const player = name && name != "GM" ? game.users.getName(name) : null;
        if (player) { game.ta.helpers.taHelper.setObjectPermissions("Actor", bystanderId, player.id, level) }
      };
      setPermissions(playedby, null);
      setPermissions(playerName, CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER);
    }

    await this.actor.update({["system.reality.relationships." + relationshipId + ".playedby"]: playerName});
  }


  /** @this {taAgentSheet} */
  static async _onShowBystander(event, target) {
    if (!this.isEditable) { return }

    const relationshipId = target.dataset.relationship;
    const relationship = this.actor.system.reality.relationships[relationshipId];
    const path = "system.reality.relationships." + relationshipId + ".bystanderId";

    if (relationship.bystanderId) {
      const bystander = game.actors.get(relationship.bystanderId);
      if (bystander) {
        bystander.sheet.render({ force: true });
        return;
      }
      await this.actor.update({[path]: null});
    }

    const buttons = [
      {
        action: 'create',
        label: game.i18n.localize("TA.Agent.BystanderCreate")
      },
      {
        action: 'cancel',
        label: game.i18n.localize("TA.Action.Cancel")
      }
    ];

    // check if there is an existing Bystander with the same name
    const match = relationship.name != "Relationship" ?
      game.actors.find(actor => actor.type === "Bystander" && actor.name == relationship.name) : null;
    if (match) {
      buttons.unshift({
        action: 'match',
        label: game.i18n.localize("TA.Agent.BystanderMatch")
      });
    }

    const player = game.user.isGM ? game.users.getName(relationship.playedby) : null;
    const ownership = player ? { [player.id]: CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER } : {};

    new foundry.applications.api.DialogV2({
      window: { title: game.i18n.localize("TA.Dialog.Notification") },
      modal: true,
      content: game.i18n.localize(match ? "TA.Agent.BystanderMatched" : "TA.Agent.BystanderUnmatched"),
      position: {
        "width": 600
      },
      buttons: buttons,
      submit: async result => {
        let bystander = null;
        switch (result) {
          case "match":
            bystander = match;
            if (player) { await bystander.update({ ownership: ownership }) }
            break;

          case "create":
            bystander = await Actor.create({
              name: relationship.name,
              type: "Bystander",
              system: { description: relationship.description },
              ownership: { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.NONE, ...ownership }
            });
            break;
        }

        if (bystander) {
          await this.actor.update({[path]: bystander.id});
          bystander.sheet.render({ force: true });
        }
      }
    }).render({ force: true });
  }

  /* -------------------------------------------- */
  /*  Competency                                  */
  /* -------------------------------------------- */

  /** @this {taAgentSheet} */
  static async _onDeleteRequisition(event, target) {
    if (!this.isEditable || !(await this._confirmDelete())) { return }
    await this.actor.deleteEmbeddedDocuments('Item', [target.dataset.id]);
  }


  async _onClickRequisitionUse(event) {
    const { id, value } = event.currentTarget.dataset;
    const requisition = this.actor.items.get(id);
    const newValue = taAgentSheet._toggleTrack(Number(value), requisition.system.used);
    if (newValue === null) { return }
    await requisition.update({"system.used": newValue});
  }


  async _onChangeRequisitionNote(event) {
    const requisition = this.actor.items.get(event.target.dataset.id);
    await requisition?.update({"system.notes": event.target.value});
  }

  /* -------------------------------------------- */
  /*  Notes and Agency                            */
  /* -------------------------------------------- */

  async _onClickTimeTrack(event) {
    const value = taAgentSheet._toggleTrack(Number(event.currentTarget.dataset.value), this.actor.system.agency.time);
    if (value === null) { return }
    await this.actor.update({"system.agency.time": value});
  }


  /** @this {taAgentSheet} */
  static async _onTogglePlaywallLock(event, target) {
    if (!this.isEditable) { return }
    await this.actor.update({"system.achievementsLocked": !this.actor.system.achievementsLocked});
  }


  /** @this {taAgentSheet} */
  static async _onGotoPlaywall(event, target) {
    game.ta.helpers.taHelper.gotoPlaywall(target.dataset.playwall);
  }


  async _onChangePlaywallReference(event) {
    const parse = list => new Set(list.split(/\s*[,;]\s*/).filter(item => item != ""));
    const oldSet = parse(event.target.dataset.list);
    const newSet = parse(event.target.value);

    // adds
    for (const code of newSet) {
      if (oldSet.has(code)) { continue }
      const reference = game.ta.helpers.taHelper.playwallPage(code);
      if (reference?.page) {
        const page = game.journal.get(reference.journal).pages.get(reference.page);
        this.actor.addPlaywall(code, page.system.aspect, {});
      }
    }

    // deletes
    for (const code of oldSet) {
      if (!newSet.has(code)) { this.actor.removePlaywall(code) }
    }
  }

  /* -------------------------------------------- */
  /*  Drag and Drop                               */
  /* -------------------------------------------- */

  /** @override */
  async _onDropItem(event, item) {
    if (!this.isEditable) { return null }
    const actor = this.actor;

    switch (item.type) {
      case 'Anomaly': {
        // remove any previous anomaly data
        await actor.deleteEmbeddedDocuments("Item", this._getItems("AnomalyAbility").map(ability => ability.id));

        // add the default anomaly abilities
        const abilities = game.items.filter(ability =>
          ability.type === "AnomalyAbility" &&
          ability.system.anomaly == item.id &&
          ability.system.reference == ""
        );
        await actor.createEmbeddedDocuments('Item', abilities.map(ability => this._cloneAbility(ability)));

        await actor.update({
          "system.anomaly.name": item.name,
          "system.anomaly.type": item.uuid
        });
        return item;
      }

      case 'Reality':
        await actor.update({
          "system.reality.type": item.uuid,
          "system.reality.triggerValue": 0
        });
        return item;

      case 'Competency': {
        // add the initial requisition
        const requisition = game.items.get(item.system.initialRequisition);
        if (requisition) {
          await actor.createEmbeddedDocuments('Item', [requisition.toObject()]);
        }
        await actor.update({
          "system.competency.type": item.uuid,
          "system.competency.primeDirective": item.system.primeDirective
        });
        return item;
      }

      case 'Requisition':
        // only one of distinct Requisition
        if (actor.items.some(doc => doc.type == item.type && doc.name == item.name)) { return null }
        await actor.createEmbeddedDocuments('Item', [item.toObject()]);
        return item;

      case 'ConnectionBenefit': {
        // add it to the selected relationship
        const id = this.tabGroups.relationships;
        if (!actor.system.reality.relationships[id]?.hasBenefit) { return null }
        await actor.update({["system.reality.relationships." + id + ".bonus"]: item.id});
        return item;
      }

      case 'AnomalyAbility':
        // only one of each
        if (actor.items.some(doc => doc.type == item.type && doc.flags.ta?.originalId == item.id)) { return null }
        if (item.system.reference != "") {
          await actor.addPlaywall(item.system.reference, "anomaly", {});
        }
        else {
          await actor.createEmbeddedDocuments('Item', [this._cloneAbility(item)]);
        }
        return item;
    }

    return null;
  }

  /**
   * Data to copy an ability into the agent, with a reference to the original one
   * @param {Item} ability
   * @returns {object}
   */
  _cloneAbility(ability) {
    const data = ability.toObject();
    data.flags.ta = { originalId: ability.id };
    return data;
  }
}