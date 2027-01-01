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
    actions: {
      toggleLock: taActorSheet._onToggleLock
    },
    sheetConfig: false
  };

  /**
   * Does the window have a button to switch between the locked and the editable state of the actor?
   * @type {boolean}
   */
  static LOCKABLE = false;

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
      editable: this.isEditable && !this.actor.system.lock,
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

  /** @inheritDoc */
  async _onRender(context, options) {
    await super._onRender(context, options);

    // the window frame is only rendered once, so keep the lock button up to date
    const button = this.element.querySelector('.window-header [data-action="toggleLock"]');
    if (button) {
      const { icon, label } = this._getLockButton();
      button.classList.remove("fa-lock", "fa-lock-open");
      button.classList.add(...icon.split(" "));
      button.setAttribute("aria-label", game.i18n.localize(label));
    }
  }

  /** @inheritDoc */
  _onClose(options) {
    super._onClose(options);

    // the sheet is also closed when its actor is deleted
    if (!this.constructor.LOCKABLE || options.renderContext?.startsWith("delete")) { return }
    if (game.user.isGM && this.isEditable && !this.actor.system.lock) {
      this.actor.update({"system.lock": true});
    }
  }

  /** @inheritDoc */
  _getFrameButtons(options) {
    const buttons = super._getFrameButtons(options);
    if (this.constructor.LOCKABLE && this.isEditable) {
      buttons.unshift(this._getLockButton());
    }
    return buttons;
  }

  /**
   * Header button which toggles the lock, according to the current state of the actor
   * @returns {{icon: string, label: string, action: string}}
   */
  _getLockButton() {
    const lock = this.actor.system.lock;
    return {
      icon: lock ? "fa-solid fa-lock" : "fa-solid fa-lock-open",
      label: lock ? "TA.Edit" : "TA.Lock",
      action: "toggleLock"
    };
  }

  /** @this {taActorSheet} */
  static async _onToggleLock(event, target) {
    if (!this.isEditable) { return }

    // the sheet is rendered again, so save any open text editor first
    for (const editor of this.element.querySelectorAll("prose-mirror.active")) {
      editor.save();
    }
    await this.actor.update({"system.lock": !this.actor.system.lock});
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