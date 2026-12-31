import { bulkFromUuid, simplifyBonus, staticID } from "../../../utils.mjs";
import DocumentSheet5e from "../../api/document-sheet.mjs";

const MODERN_GOLD_ID = staticID("classWealth");

/**
 * Application for selecting a character's starting equipment.
 */
export default class StartingEquipmentDialog extends DocumentSheet5e {
  /** @override */
  static DEFAULT_OPTIONS = {
    actions: {
      selectGold: StartingEquipmentDialog.#onSelectGold
    },
    classes: ["starting-equipment-dialog"],
    form: {
      submitOnChange: true
    },
    position: {
      width: 600,
      height: "auto"
    },
    sheetConfig: false
  };

  /* -------------------------------------------- */

  /** @override */
  static PARTS = {
    class: {
      template: "systems/dnd5e/templates/actors/character/creation/equipment-selection.hbs"
    },
    background: {
      template: "systems/dnd5e/templates/actors/character/creation/equipment-selection.hbs"
    },
    footer: {
      template: "templates/generic/form-footer.hbs"
    }
  };

  /* -------------------------------------------- */
  /*  Properties                                  */
  /* -------------------------------------------- */

  /**
   * Character's background.
   * @type {Item5e}
   */
  get background() {
    return this.document.itemTypes.background[0];
  }

  /* -------------------------------------------- */

  /**
   * Character's original class.
   * @type {Item5e}
   */
  get class() {
    return this.document.items.get(this.document.system.details.originalClass) ?? this.document.itemTypes.class[0];
  }

  /* -------------------------------------------- */

  /** @inheritDoc */
  get title() {
    return `${_loc("DND5E.StartingEquipment.Title")}: ${this.document.name}`;
  }

  /* -------------------------------------------- */
  /*  Rendering                                   */
  /* -------------------------------------------- */

  /** @inheritDoc */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    return context;
  }

  /* -------------------------------------------- */

  /** @inheritDoc */
  async _preparePartContext(partId, context, options) {
    context = await super._preparePartContext(partId, context, options);
    switch ( partId ) {
      case "background":
      case "class": return this._prepareEquipmentContext(partId, context, options);
      case "footer": return this._prepareFooterContext(context, options);
      default: return context;
    }
  }

  /* -------------------------------------------- */

  /**
   * Prepare rendering context for the Background or Class equipment sections.
   * @param {"background"|"class"} partId       Document type to prepare equipment for.
   * @param {ApplicationRenderContext} context  Context being prepared.
   * @param {HandlebarsRenderOptions} options   Options which configure application rendering behavior.
   * @returns {ApplicationRenderContext}
   * @protected
   */
  async _prepareEquipmentContext(partId, context, options) {
    context.document = this[partId];
    context.documentType = partId;
    context.labels = { type: _loc(CONFIG.Item.typeLabels[partId]) };
    context.labels.typeLowercase = context.labels.type.toLowerCase();

    const selections = this.document.system.advancement.equipment[partId];
    if ( context.document ) {
      context.entries = await Promise.all(
        context.document.system.startingEquipment
          .filter(e => !e.group)
          .map(e => this._prepareEquipmentEntry(e, selections))
      );
      if ( (dnd5e.settings.rulesVersion === "modern") && context.document.system.wealth ) {
        context.entries = [{
          entries: [{
            entries: context.entries,
            entry: { _id: "equipment", type: "AND" }
          }, {
            count: context.document.system.wealth,
            entry: { _id: "gold", type: "currency" },
            label: CONFIG.DND5E.currencies[CONFIG.DND5E.defaultCurrency]?.label ?? ""
          }],
          entry: { _id: MODERN_GOLD_ID, type: "OR" },
          value: selections[MODERN_GOLD_ID]
        }];
      }
    }

    return context;
  }

  /* -------------------------------------------- */

  /**
   * Prepare an entry in the equipment list for rendering.
   * @param {EquipmentEntryData} entry                Entry to prepare.
   * @param {Record<string, string>} [selections={}]  Previously made selections.
   * @returns {object}
   */
  async _prepareEquipmentEntry(entry, selections={}) {
    const label = entry.type === "currency"
      ? CONFIG.DND5E.currencies[entry.key]?.abbreviation.toUpperCase()
      : entry.label;
    const options = await entry.getOptions();
    if ( options ) options.unshift({ label, rule: true, value: "" });

    let disabled = false;
    if ( (entry.type === "linked") && entry.requiresProficiency ) {
      const item = await fromUuid(entry.key);
      if ( item.system.hasProficiency && item.system.constructor.proficiencyMultiplier ) {
        const { baseItem, value } = item.system.type;
        disabled = item.system.constructor.proficiencyMultiplier(this.document, value, baseItem) < 1;
      }
    }

    return {
      disabled, entry, label, options,
      count: entry.type in entry.constructor.OPTION_TYPES ? entry.count ?? 1 : null,
      entries: await Promise.all(entry.children.map(e => this._prepareEquipmentEntry(e, selections))),
      value: selections[entry._id]
    };
  }

  /* -------------------------------------------- */

  /**
   * Prepare rendering context for the footer buttons.
   * @param {ApplicationRenderContext} context  Context being prepared.
   * @param {HandlebarsRenderOptions} options   Options which configure application rendering behavior.
   * @returns {ApplicationRenderContext}
   * @protected
   */
  async _prepareFooterContext(context, options) {
    context.buttons = [{
      label: "DND5E.StartingEquipment.Action.Finalize",
      type: "submit"
    }];
    if ( dnd5e.settings.rulesVersion === "legacy" ) {
      const formula = [this.class?.system.wealth, this.background?.system.wealth].filter(_ => _).join(" + ");
      if ( formula ) context.buttons.unshift({
        action: "selectGold",
        label: _loc("DND5E.StartingEquipment.Action.SelectGold", {
          currency: CONFIG.DND5E.currencies[CONFIG.DND5E.defaultCurrency]?.label ?? "",
          formula: formula.replace("*", "×")
        }),
        type: "button"
      });
    }
    return context;
  }

  /* -------------------------------------------- */
  /*  Life-Cycle Handlers                         */
  /* -------------------------------------------- */

  /** @inheritDoc */
  async _onRender(context, options) {
    await super._onRender(context, options);
    this.#refreshRequiredStates();
  }

  /* -------------------------------------------- */
  /*  Event Listeners and Handlers                */
  /* -------------------------------------------- */

  /** @inheritDoc */
  _onChangeForm(formConfig, event) {
    let li = event.target.closest("li");
    let checkbox = li?.querySelector("& > .select > input");
    while ( checkbox ) {
      checkbox.checked = true;
      li = li.closest("ul")?.closest("li");
      checkbox = li.querySelector("& > .select > input");
    }

    super._onChangeForm(formConfig, event);
    this.#refreshRequiredStates();
  }

  /* -------------------------------------------- */

  /**
   * Handle rolling the wealth formula and adding gold to the actor instead of equipment.
   * @this {StartingEquipmentDialog}
   * @type {ApplicationClickAction}
   */
  static async #onSelectGold(event, target) {
    const formulas = [this.background?.system.wealth, this.class?.system.wealth].filter(_ => _);
    if ( !formulas.length ) return;

    target.disabled = true;
    try {
      const rolls = await CONFIG.Dice.BasicRoll.build({
        event,
        hookNames: ["wealth"],
        rolls: formulas.map(f => ({ parts: [f] })),
        subject: this.document
      }, {
        configure: false
      }, {
        data: {
          speaker: ChatMessage.implementation.getSpeaker({ actor: this.document }),
          flavor: _loc("DND5E.StartingEquipment.Wealth.Label")
        }
      });
      if ( !rolls.length ) return;

      const existingGold = (this.document._source.system.currency[CONFIG.DND5E.defaultCurrency]) ?? 0;
      await this.document.update({
        system: {
          "advancement.equipment": { added: true, wealth: rolls },
          currency: { [CONFIG.DND5E.defaultCurrency]: existingGold + rolls.reduce((t, r) => t + r.total, 0) }
        }
      });
      this.close();
    } finally {
      target.disabled = false;
    }
  }

  /* -------------------------------------------- */
  /*  Form Handling                               */
  /* -------------------------------------------- */

  /** @inheritDoc */
  async _processSubmitData(event, form, submitData, options) {
    const result = await super._processSubmitData(event, form, submitData, options);

    // Finalize starting equipment & close dialog
    if ( (event.submitter?.type === "submit") && form.reportValidity() ) {
      const selections = this.document.system.advancement.equipment;
      const equipment = new Map();
      const currency = new Map();

      for ( const type of ["background", "class"] ) {
        const doc = this[type];
        if ( !doc ) continue;
        if ( (dnd5e.settings.rulesVersion === "modern") && doc.system.wealth
          && (selections[type][MODERN_GOLD_ID] === "gold") ) {
          const wealth = simplifyBonus(doc.system.wealth);
          currency.set(CONFIG.DND5E.defaultCurrency, currency.getOrInsert(CONFIG.DND5E.defaultCurrency, 0) + wealth);
        } else {
          doc.system.getStartingEquipmentCounts(selections[type], equipment, currency);
        }
      }

      const updateData = { "system.advancement.equipment.added": true };
      for ( const [denomination, amount] of currency.entries() ) {
        const existing = this.document._source.system.currency[denomination] ?? 0;
        updateData[`system.currency.${denomination}`] = existing + amount;
      }

      const items = (await bulkFromUuid(equipment.keys().toArray()))
        .entries()
        .map(([uuid, item]) => item?.clone({ "system.quantity": equipment.get(uuid) ?? 1 }, { keepId: true }))
        .filter(_ => _)
        .toArray();

      await this.document.performBulkUpdate({
        actor: updateData,
        create: await Item.implementation.createWithContents(items)
      });
      this.close();
    }

    return result;
  }

  /* -------------------------------------------- */
  /*  Helpers                                     */
  /* -------------------------------------------- */

  /**
   * Modify the "required" attribute on form elements to reflect state of OR choices.
   * @param {HTMLULElement} [list]    List element within which to search.
   * @param {boolean} [remove=false]  Remove the required attribute regardless of radio state.
   */
  #refreshRequiredStates(list, remove=false) {
    if ( !list ) {
      this.element.querySelectorAll("fieldset > .equipment-list").forEach(l => this.#refreshRequiredStates(l));
    } else if ( remove ) {
      list.querySelectorAll("input, select").forEach(e => e.removeAttribute("required"));
    } else {
      for ( const li of list.children ) {
        const radio = li.querySelector("& > .select > input");
        const childList = li.querySelector("& > .details > ul");
        const childSelect = li.querySelector("& > .details > select");
        const required = !radio || radio.checked;

        radio?.setAttribute("required", "");
        if ( childList ) this.#refreshRequiredStates(childList, !required);
        else if ( childSelect && required ) childSelect.setAttribute("required", "");
        else if ( childSelect ) childSelect.removeAttribute("required");
      }
    }
  }
}
