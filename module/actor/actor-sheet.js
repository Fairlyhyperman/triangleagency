const { HandlebarsApplicationMixin } = foundry.applications.api;
const { ActorSheetV2 } = foundry.applications.sheets;

/**
 * Shared behavior of the Triangle Agency actor sheets
 */
export class taActorSheet extends HandlebarsApplicationMixin(ActorSheetV2) {
  static DEFAULT_OPTIONS = {
    classes: ["triangleagency", "actor", "themed", "theme-light"],
    position: {
      width: 800
    },
    window: {
      resizable: false
    },
    form: {
      submitOnChange: true
    },
    sheetConfig: false
  };

  /** @override */
  get title() {
    if (!this.actor.isToken) { return this.actor.name }
    return "[" + game.i18n.localize(TokenDocument.metadata.label) + "] " + this.actor.name;
  }

  /** @inheritDoc */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    return Object.assign(context, {
      actor: this.actor,
      system: this.actor.system,
      extra: this.actor.extra || {},
      isGM: game.user.isGM,
      tabs: this.tabGroups
    });
  }

  /** @inheritDoc */
  async _onFirstRender(context, options) {
    await super._onFirstRender(context, options);

    if (!game.ta.settings.transparentWindow) {
      this.element.querySelector(".window-content").style.background = game.ta.settings.solidWindowColor;
    }
  }

  /**
   * Enrich a rich text field of the actor
   * @param {string} text
   * @returns {Promise<string>}
   */
  async _enrich(text) {
    return foundry.applications.ux.TextEditor.implementation.enrichHTML(
      text ?? "",
      { secrets: this.actor.isOwner, relativeTo: this.actor }
    );
  }
}