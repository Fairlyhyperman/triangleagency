const { JournalEntrySheet } = foundry.applications.sheets.journal;

export class JournalEntryPlaywallSheet extends JournalEntrySheet {
  static DEFAULT_OPTIONS = {
    classes: ["playwallJournal", "themed", "theme-light"],
    position: {
      width: 1000,
      height: 800
    },
    window: {
      resizable: false
    },
    actions: {
      createPlaywall: JournalEntryPlaywallSheet._onCreatePlaywall
    },
    sheetConfig: false
  };

  static PARTS = {
    sidebar: {
      template: "systems/triangleagency/templates/journal-sheet.hbs",
      scrollable: [".toc"]
    },
    pages: super.PARTS.pages
  };

  /**
   * Is this the journal selected as the playwall?
   * @type {boolean}
   */
  get isPlaywall() {
    return this.entry.id === game.settings.get("triangleagency", "playwall");
  }

  /** @inheritDoc */
  async _prepareSidebarContext(context, options) {
    await super._prepareSidebarContext(context, options);
    context.isGM = game.user.isGM;
    context.showPlaywallButton = this.isPlaywall || (game.settings.get("triangleagency", "playwall") == null);
  }

  /** @inheritDoc */
  _preparePageData() {
    let pages = Object.values(super._preparePageData());
    for (const page of pages) {
      const { code, aspect } = this.entry.pages.get(page.id).system;
      Object.assign(page, { code, aspect });
    }

    // players only see the playwall pages which their agent has unlocked
    if (this.isPlaywall) {
      if (!game.user.isGM) {
        const agent = game.user.character?.type === "Agent" ? game.user.character : null;
        const active = agent?.system.allPlaywall || [];
        pages = pages.filter(page => active.includes(page.code));
      }
      pages.sort((a, b) => (a.code || "").localeCompare(b.code || ""));
    }

    return Object.fromEntries(pages.map((page, index) => {
      page.number = index;
      return [page.id, page];
    }));
  }

  /** @inheritDoc */
  async _prepareTableOfContents() {
    // the playwall is sorted by code, regardless of the categories
    if (this.isPlaywall) { return Object.values(this._pages) }
    return super._prepareTableOfContents();
  }

  /** @inheritDoc */
  _onRevealSecret(event) {
    const { pageId } = event.target.closest("[data-page-id]")?.dataset ?? {};
    const page = this.entry.pages.get(pageId);
    if (page?.type !== "Playwall") { return super._onRevealSecret(event) }
    page.update({"system.content": event.target.toggleRevealed(page.system.content)});
  }

  /** @this {JournalEntryPlaywallSheet} */
  static async _onCreatePlaywall(event, target) {
    const page = (await this.entry.addPlaywall("333", "Playwall"))[0];
    page.sheet.render({ force: true });
  }
}