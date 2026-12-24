import { bulkFromUuid } from "../../utils.mjs";
import PseudoDocumentSheet from "../api/pseudo-document-sheet.mjs";

/**
 * Base configuration application for advancements that can be extended by other types to implement custom
 * editing interfaces.
 */
export default class AdvancementConfig extends PseudoDocumentSheet {

  /** @override */
  static DEFAULT_OPTIONS = {
    classes: ["advancement", "grid-columns"],
    window: {
      icon: "fa-solid fa-person-rays"
    },
    actions: {
      deleteItem: AdvancementConfig.#deleteDroppedItem
    },
    dropKeyPath: null,
    position: {
      width: 400
    }
  };

  /* -------------------------------------------- */

  /** @override */
  static PARTS = {
    config: {
      template: "systems/dnd5e/templates/advancement/advancement-controls-section.hbs"
    }
  };

  /* -------------------------------------------- */
  /*  Properties                                  */
  /* -------------------------------------------- */

  /**
   * The advancement being created or edited.
   * @type {Advancement}
   */
  get advancement() {
    return this.document;
  }

  /* -------------------------------------------- */

  /** @inheritDoc */
  get title() {
    return this.advancement.constructor.metadata.title;
  }

  /* -------------------------------------------- */
  /*  Rendering                                   */
  /* -------------------------------------------- */

  /** @inheritDoc */
  async _prepareContext(options) {
    const levels = Array.fromRange(CONFIG.DND5E.maxLevel, 1).map(l => ({ value: l, label: l }));
    if ( !["class", "subclass"].includes(this.item.type) ) {
      levels.unshift({ value: 0, label: _loc("DND5E.ADVANCEMENT.Config.AnyLevel") });
    }
    const context = {
      ...(await super._prepareContext(options)),
      advancement: this.advancement,
      configuration: {
        data: this.advancement.configuration,
        fields: this.advancement.configuration?.schema?.fields
      },
      fields: this.advancement.schema.fields,
      source: this.advancement._source,
      default: {
        title: this.advancement._defaultTitle,
        icon: this.advancement._defaultIcon,
        hint: ""
      },
      levels,
      classRestrictionOptions: [
        { value: "", label: _loc("DND5E.ADVANCEMENT.FIELDS.classRestriction.none") },
        { value: "primary", label: _loc("DND5E.ADVANCEMENT.FIELDS.classRestriction.primary") },
        { value: "secondary", label: _loc("DND5E.ADVANCEMENT.FIELDS.classRestriction.secondary") }
      ],
      showClassRestrictions: this.item.type === "class",
      showLevelSelector: !this.advancement.metadata.multiLevel,
      supportsHTMLHint: this.advancement.supportsHTMLHint
    };
    return context;
  }

  /* -------------------------------------------- */
  /*  Life-Cycle Handlers                         */
  /* -------------------------------------------- */

  /** @inheritDoc */
  async _onRender(context, options) {
    await super._onRender(context, options);
    if ( !this.isEditable ) return;
    new CONFIG.ux.DragDrop({
      dragSelector: ".draggable",
      dropSelector: null,
      callbacks: {
        dragstart: this._onDragStart.bind(this),
        drop: this._onDrop.bind(this)
      }
    }).bind(this.element);
  }

  /* -------------------------------------------- */
  /*  Event Listeners and Handlers                */
  /* -------------------------------------------- */

  /**
   * Handle deleting an existing Item entry from the Advancement.
   * @this {AdvancementConfig}
   * @param {Event} event         Triggering click event.
   * @param {HTMLElement} target  Button that was clicked.
   */
  static async #deleteDroppedItem(event, target) {
    const uuidToDelete = target.closest("[data-item-uuid]")?.dataset.itemUuid;
    if ( !uuidToDelete ) return;
    const items = foundry.utils.getProperty(this.advancement.configuration, this.options.dropKeyPath);
    await this.submit({
      updateData: {
        [`configuration.${this.options.dropKeyPath}`]: items.filter(i => i.uuid !== uuidToDelete)
      }
    });
  }

  /* -------------------------------------------- */
  /*  Form Handling                               */
  /* -------------------------------------------- */

  /**
   * Perform any changes to configuration data before it is saved to the advancement.
   * @param {object} configuration  Configuration object.
   * @returns {object}              Modified configuration.
   */
  async prepareConfigurationUpdate(configuration) {
    return configuration;
  }

  /* -------------------------------------------- */

  /** @inheritDoc */
  async _processSubmitData(event, submitData) {
    submitData.configuration ??= {};
    submitData.configuration = await this.prepareConfigurationUpdate(submitData.configuration);
    await this.advancement.update(submitData);
  }

  /* -------------------------------------------- */

  /**
   * Helper method to take an object and apply updates that remove any empty keys.
   * @param {object} object  Object to be cleaned.
   * @returns {object}       Copy of object with only non false-ish values included and others marked
   *                         with ForcedDeletion to be removed by update process.
   * @protected
   */
  static _cleanedObject(object) {
    return Object.entries(object).reduce((obj, [key, value]) => {
      let keep = false;
      if ( foundry.utils.getType(value) === "Object" ) keep = Object.values(value).some(v => v);
      else if ( value ) keep = true;
      if ( keep ) obj[key] = value;
      else obj[key] = _del;
      return obj;
    }, {});
  }

  /* -------------------------------------------- */
  /*  Drag & Drop                                 */
  /* -------------------------------------------- */

  /**
   * Handle beginning drag events on the sheet.
   * @param {DragEvent} event  The initiating drag start event.
   * @protected
   */
  async _onDragStart(event) {}

  /* -------------------------------------------- */

  /**
   * Handle dropping items or folders of items onto the sheet.
   * @param {DragEvent} event  The concluding drag event.
   * @protected
   */
  async _onDrop(event) {
    if ( !this.options.dropKeyPath ) return;

    // Try to extract the data
    const data = foundry.applications.ux.TextEditor.implementation.getDragEventData(event);

    let items;
    if ( data?.type === "Item" ) items = [await Item.implementation.fromDropData(data)];
    else if ( data?.type === "Folder" ) {
      const folder = await Folder.implementation.fromDropData(data);
      if ( folder.type !== "Item" ) return;
      const contents = folder.contents
        .filter(i => !folder.documentCollection.has(i.system?.container))
        .sort((lhs, rhs) => folder.sorting === "m"
          ? lhs.sort - rhs.sort
          : lhs.name.localeCompare(rhs.name, game.i18n.lang));
      items = (await bulkFromUuid(contents.map(i => i.uuid))).values().toArray();
    }
    else return;

    const existingItems = foundry.utils.getProperty(this.advancement.configuration, this.options.dropKeyPath);
    const existingUuids = new Set(existingItems.map(i => i.uuid));
    const toAdd = [];
    const errors = new Set();
    const warnings = new Set();
    for ( const item of items ) {
      try {
        this._validateDroppedItem(event, item);
      } catch ( err ) {
        errors.add(err.message);
        continue;
      }

      // Skip if this uuid is the parent item
      if ( item.uuid === this.item.uuid ) errors.add("DND5E.ADVANCEMENT.ItemGrant.Warning.Recursive");

      // Skip if this uuid exists already
      else if ( existingUuids.has(item.uuid) ) warnings.add("DND5E.ADVANCEMENT.ItemGrant.Warning.Duplicate");

      else toAdd.push({ uuid: item.uuid });
    }

    for ( const error of errors ) ui.notifications.error(error, { localize: true });
    for ( const warning of warnings ) ui.notifications.warn(warning, { localize: true });
    if ( !toAdd.length ) return;

    await this.submit({
      updateData: {
        [`configuration.${this.options.dropKeyPath}`]: [...existingItems, ...toAdd]
      }
    });
  }

  /* -------------------------------------------- */

  /**
   * Called when an item is dropped to validate the Item before it is saved. An error should be thrown
   * if the item is invalid.
   * @param {Event} event  Triggering drop event.
   * @param {Item5e} item  The materialized Item that was dropped.
   * @throws An error if the item is invalid.
   * @protected
   */
  _validateDroppedItem(event, item) {}
}
