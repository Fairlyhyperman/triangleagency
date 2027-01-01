const { HandlebarsApplicationMixin } = foundry.applications.api;
const { ItemSheetV2 } = foundry.applications.sheets;

/**
 * Shared behavior of the Triangle Agency item sheets
 */
export class taItemSheet extends HandlebarsApplicationMixin(ItemSheetV2) {
  static DEFAULT_OPTIONS = {
    classes: ["triangleagency", "item", "themed", "theme-light"],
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

  /**
   * Icon forced on the items using this sheet, relative to the system assets folder
   * @type {string|null}
   */
  static DEFAULT_ICON = null;

  /**
   * Whether the window background follows the transparentWindow setting
   * @type {boolean}
   */
  static SOLID_BACKGROUND = true;

  /** @override */
  get title() {
    return this.item.name;
  }

  /** @inheritDoc */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    return Object.assign(context, {
      item: this.item,
      system: this.item.system,
      extra: this.item.extra || {},
      isGM: game.user.isGM,
      enrichedDescription: await foundry.applications.ux.TextEditor.implementation.enrichHTML(
        this.item.system.description ?? "",
        { secrets: this.item.isOwner, relativeTo: this.item }
      )
    });
  }

  /** @inheritDoc */
  async _onFirstRender(context, options) {
    await super._onFirstRender(context, options);

    if (this.constructor.SOLID_BACKGROUND && !game.ta.settings.transparentWindow) {
      this.element.querySelector(".window-content").style.background = game.ta.settings.solidWindowColor;
    }

    await this._syncIcon();
  }

  /**
   * Make sure the item uses the icon of its type
   */
  async _syncIcon() {
    const icon = this.constructor.DEFAULT_ICON;
    if (!icon || !this.isEditable) { return }

    const img = CONFIG.TA.assetPath + icon;
    if (this.item.img != img) {
      await this.item.update({ img: img });
    }
  }
}