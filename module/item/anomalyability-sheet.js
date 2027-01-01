import { taItemSheet } from "./item-sheet.js";

export class taAnomalyAbilitySheet extends taItemSheet {
  static DEFAULT_OPTIONS = {
    actions: {
      addOutcome: taAnomalyAbilitySheet._onEditOutcome,
      editOutcome: taAnomalyAbilitySheet._onEditOutcome,
      deleteOutcome: taAnomalyAbilitySheet._onDeleteOutcome,
      addAnswer: taAnomalyAbilitySheet._onAddAnswer
    }
  };

  static DEFAULT_ICON = "/icons/anomalyability-icon.png";

  static PARTS = {
    form: {
      template: "systems/triangleagency/templates/item-anomalyability-sheet.hbs",
      scrollable: [".outcomes-list"]
    }
  };

  /** @inheritDoc */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);

    // prime the quality choices
    context.extra.qualities = {};
    CONFIG.TA.qualities.forEach((quality) => context.extra.qualities[quality] = "TA.Quality." + quality);

    // prime the anomaly choices
    context.extra.anomalies = { "": "Unaffiliated" };
    (game.items.filter(item => item.type === "Anomaly").sort((a, b) => a.name.localeCompare(b.name))).forEach(item => {
      context.extra.anomalies[item.id] = item.name;
    });

    // localize the outcome labels
    context.extra.outcomes = {};
    for (let [key, value] of Object.entries(this.item.system.outcomes)) {
      context.extra.outcomes[CONFIG.TA.outcomes[key].order] = {
        "id": key,
        "label": game.i18n.localize('TA.Outcome.' + key + '.prefix'),
        "description": context.system.outcomes[key]
      };
    }

    return context;
  }

  /**
   * Add an empty answer to the improvement question
   * @this {taAnomalyAbilitySheet}
   */
  static async _onAddAnswer(event, target) {
    if (!this.isEditable) { return }
    const answers = this.item.system.improvement.answers;
    const update = {};
    for (let i = 1; i <= 4; i++) {
      if (answers["answer" + i]) { continue }
      update["system.improvement.answers.answer" + i] = {
        text: "",
        track: {
          id: "",
          reference: "",
          name: "",
          description: "",
          size: 3,
          value: 0,
          strikes: 0,
          milestones: {}
        },
        nextStage: ""
      }
      this.item.update(update);
      break;
    }
  }


  /**
   * Delete an outcome, after confirmation
   * @this {taAnomalyAbilitySheet}
   */
  static async _onDeleteOutcome(event, target) {
    if (!this.isEditable) { return }
    const triggerOn = target.parentElement.dataset.id;

    const proceed = await foundry.applications.api.DialogV2.confirm({
      window: { title: game.i18n.localize("TA.Dialog.Confirm.Header") },
      content: game.i18n.localize("TA.Dialog.DeleteConfirm"),
      rejectClose: false,
      modal: true
    });

    if (proceed) {
      const updates = {};
      updates['system.outcomes.' + triggerOn] = new foundry.data.operators.ForcedDeletion();
      this.item.update(updates);
    }
  }


  /**
   * Add a new outcome or edit an existing one
   * @this {taAnomalyAbilitySheet}
   */
  static async _onEditOutcome(event, target) {
    if (!this.isEditable) { return }
    const TEMPLATE = 'systems/triangleagency/templates/item-anomalyability-outcome-sheet.hbs';
    const item = this.item;
    const data = {};
    const isEdit = target.dataset.action == 'editOutcome';

    if (isEdit) {
      data['triggerOn'] = target.parentElement.dataset.id;
    }

    data.triggers = {};
    const currentTriggers = Object.keys(item.system.outcomes);
    for (const [key, value] of Object.entries(CONFIG.TA.outcomes)) {
      if ((!currentTriggers.includes(key)) || (isEdit && key == data['triggerOn'])) {
        data.triggers[key] = 'TA.Outcome.' + key + '.prefix'
      }
    }

    if (isEdit) {
      data['outcomeDescription'] = item.system.outcomes[data['triggerOn']];
    }

    const content = await foundry.applications.handlebars.renderTemplate(TEMPLATE, data);

    new foundry.applications.api.DialogV2({
      window: { title: game.i18n.localize("TA.Anomaly.AbilityOutcome") },
      modal: true,
      content: content,
      buttons: [
        {
          action: "submit",
          label: game.i18n.localize("TA.Submit"),
          default: true,
          callback: (event, button, dialog) => {
            let trigger = button.form.elements.triggerOn.value;
            let outcomeDescription = button.form.elements.outcomeDescription.value.trim();

            if (outcomeDescription != '') {
              const updates = {};
              if (isEdit && trigger != data['triggerOn']) {
                updates['system.outcomes.' + data['triggerOn']] = new foundry.data.operators.ForcedDeletion();
              }
              updates['system.outcomes.' + trigger] = outcomeDescription;
              item.update(updates);
            }
          }
        },
        {
          action: "cancel",
          label: game.i18n.localize("TA.Cancel")
        }
      ],
    }).render({ force: true });
  }
}