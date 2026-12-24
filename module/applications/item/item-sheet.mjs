import PropertyField from "../../data/shared/property-field.mjs";
import UsesField from "../../data/shared/uses-field.mjs";
import * as Trait from "../../documents/actor/trait.mjs";
import { filteredKeys } from "../../utils.mjs";
import AdvancementManager from "../advancement/advancement-manager.mjs";
import AdvancementMigrationDialog from "../advancement/advancement-migration-dialog.mjs";
import DocumentSheet5e from "../api/document-sheet.mjs";
import PrimarySheetMixin from "../api/primary-sheet-mixin.mjs";
import EffectsElement from "../components/effects.mjs";
import ContextMenu5e from "../context-menu.mjs";
import CreatureTypeConfig from "../shared/creature-type-config.mjs";
import MovementSensesConfig from "../shared/movement-senses-config.mjs";
import SourceConfig from "../shared/source-config.mjs";
import StartingEquipmentConfig from "./config/starting-equipment-config.mjs";

const TextEditor = foundry.applications.ux.TextEditor.implementation;

/**
 * Base item sheet built on ApplicationV2.
 */
export default class ItemSheet5e extends PrimarySheetMixin(DocumentSheet5e) {
  /** @override */
  static DEFAULT_OPTIONS = {
    actions: {
      addRecovery: ItemSheet5e.#addRecovery,
      addRenown: ItemSheet5e.#addRenown,
      deleteCraft: ItemSheet5e.#deleteCraft,
      deleteDocument: ItemSheet5e.#deleteDocument,
      deleteRecovery: ItemSheet5e.#deleteRecovery,
      deleteRenown: ItemSheet5e.#deleteRenown,
      editDescription: ItemSheet5e.#editDescription,
      modifyAdvancementChoices: ItemSheet5e.#modifyAdvancementChoices,
      revealDescription: ItemSheet5e.#revealDescription,
      showConfiguration: ItemSheet5e.#showConfiguration,
      showDocument: ItemSheet5e.#showDocument,
      showIcon: ItemSheet5e.#showIcon,
      toggleState: ItemSheet5e.#toggleState
    },
    classes: ["item", "hidden-title"],
    editingDescriptionTarget: null,
    elements: {
      activities: "dnd5e-activities",
      effects: "dnd5e-effects"
    },
    form: {
      submitOnChange: true
    },
    position: {
      width: 500
    },
    window: {
      resizable: false
    }
  };

  /* -------------------------------------------- */

  /** @override */
  static PARTS = {
    header: {
      template: "systems/dnd5e/templates/items/header.hbs"
    },
    tabs: {
      template: "systems/dnd5e/templates/shared/horizontal-tabs.hbs",
      templates: ["templates/generic/tab-navigation.hbs"]
    },
    activities: {
      template: "systems/dnd5e/templates/items/activities.hbs",
      templates: [
        "systems/dnd5e/templates/inventory/columns/uses.hbs",
        "systems/dnd5e/templates/shared/activities.hbs"
      ],
      scrollable: [""]
    },
    advancement: {
      template: "systems/dnd5e/templates/items/advancement.hbs",
      scrollable: [""]
    },
    description: {
      template: "systems/dnd5e/templates/items/description.hbs",
      scrollable: [""]
    },
    details: {
      template: "systems/dnd5e/templates/items/details.hbs",
      scrollable: [""]
    },
    effects: {
      template: "systems/dnd5e/templates/items/effects.hbs",
      scrollable: [""]
    },
    warnings: {
      template: "systems/dnd5e/templates/shared/sheet-warnings-dialog.hbs"
    }
  };

  /* -------------------------------------------- */

  /** @override */
  static TABS = [
    { tab: "description", label: "DND5E.ITEM.SECTIONS.Description" },
    { tab: "details", label: "DND5E.ITEM.SECTIONS.Details", condition: this.isItemIdentified.bind(this) },
    { tab: "activities", label: "DND5E.ITEM.SECTIONS.Activities", condition: this.itemHasActivities.bind(this) },
    { tab: "effects", label: "DND5E.ITEM.SECTIONS.Effects", condition: this.itemHasEffects.bind(this) },
    { tab: "advancement", label: "DND5E.ITEM.SECTIONS.Advancement", condition: this.itemHasAdvancement.bind(this) }
  ];

  /* -------------------------------------------- */

  /** @override */
  tabGroups = {
    primary: "description"
  };

  /* -------------------------------------------- */
  /*  Properties                                  */
  /* -------------------------------------------- */

  /**
   * The Actor owning the item, if any.
   * @type {Actor5e}
   */
  get actor() {
    return this.document.actor;
  }

  /* -------------------------------------------- */

  /**
   * Additional toggles added to header buttons.
   * @type {Record<string, HTMLElement>}
   */
  _headerToggles = {};

  /* -------------------------------------------- */

  /**
   * Description currently being edited for items types with multiple descriptions.
   * @type {string|null}
   */
  editingDescriptionTarget = null;

  /* -------------------------------------------- */

  /** @override */
  _filters = {
    effects: { name: "", properties: new Set() }
  };

  /* -------------------------------------------- */

  /**
   * The Item document managed by this sheet.
   * @type {Item5e}
   */
  get item() {
    return this.document;
  }

  /* -------------------------------------------- */
  /*  Rendering                                   */
  /* -------------------------------------------- */

  /** @inheritDoc */
  async _configureRenderOptions(options) {
    await super._configureRenderOptions(options);
    if ( options.isFirstRender ) {
      this.expandedSections.set("system.description.value", true);
      if ( !game.user.isGM ) this.expandedSections.set("system.unidentified.description", true);
    }
  }

  /* -------------------------------------------- */

  /** @inheritDoc */
  _configureRenderParts(options) {
    const parts = super._configureRenderParts(options);
    if ( "effects" in parts ) {
      parts.effects.templates ??= [];
      parts.effects.templates.push(...customElements.get(this.options.elements.effects).templates);
    }
    return parts;
  }

  /* -------------------------------------------- */

  /** @inheritDoc */
  _disableFields() {
    this.element.querySelectorAll(":is(document-embed, secret-block) button").forEach(el => {
      el.classList.add("always-interactive");
    });
    super._disableFields();
  }

  /* -------------------------------------------- */

  /** @inheritDoc */
  async _prepareContext(options) {
    const context = {
      ...await super._prepareContext(options),
      concealDetails: !game.user.isGM && (this.item.system.identified === false),
      elements: this.options.elements,
      fields: this.item.system.schema.fields,
      isEmbedded: this.item.isEmbedded,
      isIdentifiable: "identified" in this.item.system,
      isIdentified: this.item.system.identified !== false,
      isPhysical: this.item.system.isPhysical,
      item: this.item,
      labels: this.item.labels,
      system: this.item.system,
      user: game.user
    };
    context.source = context.editable ? this.item.system._source : this.item.system;

    context.properties = {
      active: [],
      object: Object.fromEntries((context.system.properties ?? []).map(p => [p, true])),
      options: (this.item.system.validProperties ?? []).reduce((arr, k) => {
        const { label } = CONFIG.DND5E.itemProperties[k];
        arr.push({
          label,
          value: k,
          selected: context.source.properties?.includes?.(k) ?? context.source.properties?.has?.(k)
        });
        return arr;
      }, [])
    };
    if ( this.item.type !== "spell" ) {
      context.properties.options.sort((a, b) => a.label.localeCompare(b.label, game.i18n.lang));
    }
    if ( game.user.isGM || context.isIdentified ) {
      const usage = this.item.system.getUsageData?.() ?? {};
      context.properties.active.push(...PropertyField.getLabels([
        ...this.item.system.cardProperties ?? [],
        ...PropertyField.getUsageProperties(usage),
        ...this.item.system.equippableItemCardProperties ?? []
      ].filter(p => {
        return (p.type !== "duration") || (usage.duration.units !== "inst") || this.item.system.alwaysShowDuration;
      }), { ...usage, properties: this.item.system.properties }));
    }

    await this.item.system.getSheetData?.(context);

    return context;
  }

  /* -------------------------------------------- */

  /** @inheritDoc */
  async _preparePartContext(partId, context, options) {
    context = await super._preparePartContext(partId, context, options);
    switch ( partId ) {
      case "activities": context = await this._prepareActivitiesContext(context, options); break;
      case "advancement": context = await this._prepareAdvancementContext(context, options); break;
      case "description": context = await this._prepareDescriptionContext(context, options); break;
      case "details": context = await this._prepareDetailsContext(context, options); break;
      case "effects": context = await this._prepareEffectsContext(context, options); break;
      case "header": context = await this._prepareHeaderContext(context, options); break;
    }

    if ( context.properties?.active ) context.properties.active = context.properties.active.filter(_ => _);

    return context;
  }

  /* -------------------------------------------- */

  /**
   * Prepare rendering context for the activities tab.
   * @param {ApplicationRenderContext} context  Context being prepared.
   * @param {HandlebarsRenderOptions} options   Options which configure application rendering behavior.
   * @returns {ApplicationRenderContext}
   * @protected
   */
  async _prepareActivitiesContext(context, options) {
    const activityMap = {};
    const origins = {};
    const riders = [];
    context.activities = (this.item.system.activities ?? []).reduce((arr, activity) => {
      if ( activity.metadata.hasRiders ) {
        for ( const effect of activity.effects ?? [] ) {
          for ( const id of effect.riders.activity ) {
            origins[id] ??= [];
            origins[id].push(activity._id);
          }
        }
      }
      if ( !activity.canConfigure ) return arr;
      const { _id: id, name, img, labels, sort, uses } = activity.prepareSheetContext();
      const descriptor = activityMap[id] = {
        id, img, name, sort, uses,
        riders: new Set(),
        subtitle: labels?.activation ?? "",
        uuid: activity.uuid
      };
      if ( activity.isRider ) riders.push(descriptor);
      else arr.push(descriptor);
      return arr;
    }, []);
    context.activities.push(...riders.filter(r => {
      let unmatched = true;
      for ( const origin of origins[r.id] ?? [] ) {
        if ( origin in activityMap ) {
          activityMap[origin].riders.add(r);
          unmatched = false;
        }
      }
      r.isRider = true;
      if ( unmatched ) r.riderTooltip = true;
      return unmatched;
    }));
    // Flatten rider activities so that they each appear nested under the root activity.
    for ( const { riders } of context.activities ) {
      for ( const rider of riders ) rider.riders.forEach(r => riders.add(r));
    }
    return context;
  }

  /* -------------------------------------------- */

  /**
   * Prepare rendering context for the advancement tab.
   * @param {ApplicationRenderContext} context  Context being prepared.
   * @param {HandlebarsRenderOptions} options   Options which configure application rendering behavior.
   * @returns {ApplicationRenderContext}
   * @protected
   */
  async _prepareAdvancementContext(context, options) {
    context.advancement = await this._getAdvancement();
    return context;
  }

  /* -------------------------------------------- */

  /**
   * Prepare rendering context for the description tab.
   * @param {ApplicationRenderContext} context  Context being prepared.
   * @param {HandlebarsRenderOptions} options   Options which configure application rendering behavior.
   * @returns {ApplicationRenderContext}
   * @protected
   */
  async _prepareDescriptionContext(context, options) {
    context.expanded = this.expandedSections.entries().reduce((obj, [k, v]) => {
      obj[k] = v;
      return obj;
    }, {});

    const enrichmentOptions = {
      secrets: this.item.isOwner, relativeTo: this.item, rollData: this.item.getRollData()
    };
    context.enriched = {
      description: await TextEditor.enrichHTML(this.item.system.description.value, enrichmentOptions),
      unidentified: await TextEditor.enrichHTML(this.item.system.unidentified?.description, enrichmentOptions),
      chat: await TextEditor.enrichHTML(this.item.system.description.chat, enrichmentOptions),
      gmOnly: await TextEditor.enrichHTML(this.item.system.description.gmOnly, enrichmentOptions)
    };
    if ( this.editingDescriptionTarget ) context.editingDescription = {
      target: this.editingDescriptionTarget,
      value: foundry.utils.getProperty(this.item._source, this.editingDescriptionTarget)
    };

    return context;
  }

  /* -------------------------------------------- */

  /**
   * Prepare rendering context for the details tab.
   * @param {ApplicationRenderContext} context  Context being prepared.
   * @param {HandlebarsRenderOptions} options   Options which configure application rendering behavior.
   * @returns {ApplicationRenderContext}
   * @protected
   */
  async _prepareDetailsContext(context, options) {
    context.tab = context.tabs.details;
    context.parts ??= [];

    context.baseItemOptions = await this._getBaseItemOptions(context);
    context.coverOptions = Object.entries(CONFIG.DND5E.cover).map(([value, label]) => ({ value, label }));
    context.unitsOptions = Object.entries(CONFIG.DND5E.movementUnits).map(([value, { label }]) => ({ value, label }));

    // If using modern rules, do not show redundant artificer progression unless it is already selected.
    context.spellProgression = { ...CONFIG.DND5E.spellProgression };
    if ( (dnd5e.settings.rulesVersion === "modern")
      && (this.item.system.spellcasting?.progression !== "artificer") ) delete context.spellProgression.artificer;
    context.spellProgression = Object.entries(context.spellProgression).map(([value, config]) => {
      const group = CONFIG.DND5E.spellcasting[config.type]?.label ?? "";
      return { group, value, label: config.label };
    });
    const { progression } = this.item.system.spellcasting ?? {};
    if ( progression && !(progression in CONFIG.DND5E.spellProgression) ) {
      context.spellProgression.push({ value: progression, label: progression });
    }

    // Limited Uses
    context.data = { uses: context.source.uses };
    context.hasLimitedUses = this.item.system.hasLimitedUses;
    context.recoveryTypes = [
      { value: "recoverAll", label: "DND5E.USES.Recovery.Type.RecoverAll" },
      { value: "loseAll", label: "DND5E.USES.Recovery.Type.LoseAll" },
      { value: "formula", label: "DND5E.USES.Recovery.Type.Formula" }
    ];
    context.usesRecovery = (context.source.uses?.recovery ?? []).map((data, index) => ({
      data,
      fields: context.fields.uses.fields.recovery.element.fields,
      prefix: `system.uses.recovery.${index}.`,
      source: context.source.uses.recovery[index] ?? data,
      formulaOptions: data.period === "recharge" ? UsesField.rechargeOptions : null,
      periodOptions: UsesField.recoveryOptions(this.item, data.period)
    }));

    return context;
  }

  /* -------------------------------------------- */

  /**
   * Prepare rendering context for the effects tab.
   * @param {ApplicationRenderContext} context  Context being prepared.
   * @param {HandlebarsRenderOptions} options   Options which configure application rendering behavior.
   * @returns {ApplicationRenderContext}
   * @protected
   */
  async _prepareEffectsContext(context, options) {
    const effectMap = {};
    const riders = [];
    const riderIds = new Set(this.item.getFlag("dnd5e", "riders.effect") ?? []);
    context.tab = context.tabs.effects;
    const effects = Array.from(this.item.effects).sort((lhs, rhs) => lhs.sort - rhs.sort);
    context.effects = EffectsElement.prepareCategories(effects, { parent: this.item });
    const columns = [EffectsElement.COLUMNS.detail, EffectsElement.COLUMNS.controls];
    let origins = {};
    for ( const category of Object.values(context.effects) ) {
      category.columns = columns;
      category.effects = await category.effects.reduce(async (arr, effect) => {
        const isExpanded = this.expandedSections.get(`effects.${effect.id}`) === true;
        arr = await arr;
        const ctx = effectMap[effect.id] = {
          ...(await effect.getSheetContext({ maxKeyLength: 25 })), parent, isExpanded,
          expanded: isExpanded ? await effect.getPreviewContext({ secrets: effect.isOwner }) : null,
          hasTooltip: true,
          riders: []
        };
        if ( effect.system.trackRiders ) {
          for ( const uuid of effect.system.rider?.effects ?? [] ) {
            if ( !uuid.startsWith(".ActiveEffect.") ) continue;
            (origins[uuid.slice(14)] ??= []).push(effect.id);
          }
        }
        if ( riderIds.has(effect.id) ) riders.push(ctx);
        else arr.push(ctx);
        return arr;
      }, []);
    }
    origins = (this.item.system.activities ?? []).values().filter(a => a.metadata.hasRiders)
      .flatMap(a => a.effects)
      .reduce((obj, effects) => {
        const { _id, riders } = effects;
        for ( const id of riders.effect ) {
          obj[id] ??= [];
          obj[id].push(_id);
        }
        return obj;
      }, origins);
    riders.forEach(r => {
      for ( const origin of origins[r.id] ?? [] ) {
        if ( origin in effectMap ) effectMap[origin].riders.push(r);
      }
    });
    return context;
  }

  /* -------------------------------------------- */

  /**
   * Prepare rendering context for the header.
   * @param {ApplicationRenderContext} context  Context being prepared.
   * @param {HandlebarsRenderOptions} options   Options which configure application rendering behavior.
   * @returns {ApplicationRenderContext}
   * @protected
   */
  async _prepareHeaderContext(context, options) {
    if ( ("identified" in this.item.system) && !context.isIdentified ) context.name = {
      value: this.item.system.unidentified.name,
      editable: this.item.system._source.unidentified.name,
      field: this.item.system.schema.getField("unidentified.name")
    };
    else context.name = {
      value: this.item.name,
      editable: this.item._source.name,
      field: this.item.schema.getField("name")
    };
    context.img = {
      value: this.item.img,
      editable: this.item._source.img
    };

    return context;
  }

  /* -------------------------------------------- */

  /**
   * Get the display object used to show the advancement tab.
   * @returns {Promise<object>}  Object with advancement data grouped by levels.
   */
  async _getAdvancement() {
    if ( !this.item.system.advancement ) return {};

    const advancement = {};
    const configMode = !this.item.parent || this.isEditMode;
    const legacyDisplay = this.options.legacyDisplay;
    const maxLevel = this.item.parent ? (this.item.system.levels ?? this.item.class?.system.levels
      ?? this.item.parent.system.details?.level ?? -1) : -1;

    // Improperly configured advancements
    if ( this.item.advancement.needingConfiguration.length ) {
      advancement.unconfigured = {
        items: this.item.advancement.needingConfiguration.map(a => ({
          id: a.id,
          uuid: a.uuid,
          order: a.constructor.order,
          title: a.name,
          icon: a.img,
          classRestriction: a.classRestriction,
          configured: false,
          tags: this._getAdvancementTags(a)
        })),
        configured: "partial"
      };
    }

    // All other advancements by level
    for ( let [level, advancements] of Object.entries(this.item.advancement.byLevel) ) {
      if ( !configMode ) advancements = advancements.filter(a => a.appliesToClass);
      const items = await Promise.all(advancements.map(async advancement => ({
        id: advancement.id,
        uuid: advancement.uuid,
        order: advancement.sortingValueForLevel(level),
        title: advancement.titleForLevel(level, { configMode, legacyDisplay }),
        icon: advancement.img,
        classRestriction: advancement.classRestriction,
        summary: await advancement.summaryForLevel(level, { configMode, legacyDisplay }),
        configured: advancement.configuredForLevel(level),
        tags: this._getAdvancementTags(advancement),
        value: advancement.displayValueForLevel?.(level)
      })));
      if ( !items.length ) continue;
      advancement[level] = {
        items: items.sort((a, b) => a.order.localeCompare(b.order, game.i18n.lang)),
        configured: (level > maxLevel) ? false : items.some(a => !a.configured) ? "partial" : "full"
      };
    }
    return advancement;
  }

  /* -------------------------------------------- */

  /**
   * Prepare tags for an Advancement.
   * @param {Advancement} advancement  The Advancement.
   * @returns {{ label: string, icon: string }[]}
   * @protected
   */
  _getAdvancementTags(advancement) {
    if ( this.item.isEmbedded && !this.isEditMode ) return [];
    const tags = [];
    if ( advancement.classRestriction === "primary" ) {
      tags.push({
        label: "DND5E.ADVANCEMENT.FIELDS.classRestriction.primary",
        icon: "systems/dnd5e/icons/svg/original-class.svg"
      });
    } else if ( advancement.classRestriction === "secondary" ) {
      tags.push({
        label: "DND5E.ADVANCEMENT.FIELDS.classRestriction.secondary",
        icon: "systems/dnd5e/icons/svg/multiclass.svg"
      });
    }
    return tags;
  }

  /* -------------------------------------------- */

  /**
   * Get the base weapons and tools based on the selected type.
   * @param {ApplicationRenderContext} context  Context being prepared.
   * @returns {Promise<FormSelectOption[]|null>}
   * @protected
   */
  async _getBaseItemOptions(context) {
    const baseIds = this.item.type === "equipment" ? {
      ...CONFIG.DND5E.armorIds,
      ...CONFIG.DND5E.shieldIds
    } : CONFIG.DND5E[`${this.item.type}Ids`];
    if ( baseIds === undefined ) return null;

    const options = [];
    for ( const [value, id] of Object.entries(baseIds) ) {
      const baseItem = await Trait.getBaseItem(id);
      if ( context?.source.type.value !== baseItem?.system?.type?.value ) continue;
      options.push({ value, label: baseItem.name });
    }

    if ( !options.length ) return null;

    options.sort((lhs, rhs) => lhs.label.localeCompare(rhs.label, game.i18n.lang));
    const baseId = this.item.system._source.type.baseItem ?? this.item.system.type.baseItem;
    if ( baseId && !(baseId in baseIds) ) options.unshift({ value: baseId, label: baseId });
    options.unshift({ value: "", label: "" });
    return options;
  }

  /* -------------------------------------------- */

  /** @override */
  _renderChild(app, options={}) {
    if ( this.parent ) return this.parent.renderChild(app, options);
    if ( this.window?.windowId ) return app.render({
      force: true, window: { detached: true, windowId: this.window.windowId }, ...options
    });
    return app.render({ force: true, ...options });
  }

  /* -------------------------------------------- */

  /** @inheritDoc */
  async _renderFrame(options) {
    const html = await super._renderFrame(options);

    if ( this.isEditable ) {
      const classes = ["fa-solid", "icon"];
      const buttons = [];
      if ( "identified" in this.item.system ) buttons.push({
        id: "identified", property: "system.identified", classes: [...classes, "fa-wand-sparkles", "toggle-identified"]
      });
      if ( "equipped" in this.item.system ) buttons.push({
        id: "equipped", property: "system.equipped", classes: [...classes, "fa-shield-halved", "toggle-equipped"]
      });

      const sibling = html.querySelector('[data-action="copyUuid"], [data-action="close"]');
      for ( const { id, property, classes } of buttons ) {
        const button = document.createElement("button");
        button.type = "button";
        button.classList.add("header-control", "pseudo-header-control", "state-toggle", ...classes);
        Object.assign(button.dataset, { action: "toggleState", property, tooltipDirection: "DOWN" });
        sibling.before(button);
        this._headerToggles[id] = button;
      }
    }

    this._renderSourceFrame(html);
    return html;
  }

  /* -------------------------------------------- */
  /*  Life-Cycle Handlers                         */
  /* -------------------------------------------- */

  /** @inheritDoc */
  _attachFrameListeners() {
    super._attachFrameListeners();
    new ContextMenu5e(this.element, ".advancement-item[data-id]", [], {
      onOpen: target => dnd5e.documents.advancement.Advancement.onContextMenu(this.item, target), jQuery: false
    });
  }

  /* -------------------------------------------- */

  /** @inheritDoc */
  async _onRender(context, options) {
    await super._onRender(context, options);

    new CONFIG.ux.DragDrop({
      dragSelector: ":is(.advancement-item, [data-activity-id], [data-effect-id], [data-item-id])",
      dropSelector: null,
      callbacks: {
        dragstart: this._onDragStart.bind(this),
        dragover: this._onDragOver.bind(this),
        drop: this._onDrop.bind(this)
      }
    }).bind(this.element);

    if ( this._mode === this.constructor.MODES.PLAY ) this._disableFields();

    this.element.querySelectorAll(".editor-content[data-edit]").forEach(div => this._activateEditor(div));

    if ( this._headerToggles.identified ) {
      const isIdentified = this.item.system.identified;
      const label = isIdentified ? "DND5E.Identified" : "DND5E.Unidentified.Title";
      this._headerToggles.identified.setAttribute("aria-label", _loc(label));
      this._headerToggles.identified.dataset.tooltip = label;
      this._headerToggles.identified.classList.toggle("active", isIdentified);
    }

    if ( this._headerToggles.equipped ) {
      const isEquipped = this.item.system.equipped;
      const label = isEquipped ? "DND5E.Equipped" : "DND5E.Unequipped";
      this._headerToggles.equipped.setAttribute("aria-label", _loc(label));
      this._headerToggles.equipped.dataset.tooltip = label;
      this._headerToggles.equipped.classList.toggle("active", isEquipped);
    }

    if ( this.editingDescriptionTarget ) {
      this.element.querySelectorAll("prose-mirror").forEach(editor => editor.addEventListener("save", () => {
        this.editingDescriptionTarget = null;
        this.render();
      }));
    }

    this._renderSource();
  }

  /* -------------------------------------------- */
  /*  Event Listeners and Handlers                */
  /* -------------------------------------------- */

  /** @override */
  _addDocument() {
    if ( this.tabGroups.primary === "activities" ) {
      return dnd5e.documents.activity.UtilityActivity.createDialog({}, { parent: this.item }, { sheet: this });
    }

    if ( this.tabGroups.primary === "advancement" ) {
      return dnd5e.documents.advancement.Advancement.createDialog({}, { parent: this.item }, { sheet: this });
    }

    if ( this.tabGroups.primary === "effects" ) {
      return ActiveEffect.implementation.createDialog({
        name: this.document.name,
        img: this.document.img,
        system: {
          magical: this.document.system.properties?.has("mgc"),
          origin: {
            item: this.document.uuid
          }
        }
      }, { parent: this.document, renderSheet: true }, { sheet: this });
    }
  }

  /* -------------------------------------------- */

  /**
   * Handle adding a recovery option.
   * @this {ItemSheet5e}
   * @param {Event} event         Triggering click event.
   * @param {HTMLElement} target  Button that was clicked.
   * @returns {any}
   */
  static #addRecovery(event, target) {
    return this.submit({ updateData: { "system.uses.recovery": [...this.item.system.toObject().uses.recovery, {}] } });
  }

  /* -------------------------------------------- */

  /**
   * Handle adding a renown modifier.
   * @this {ItemSheet5e}
   * @returns {any}
   */
  static #addRenown() {
    return this.submit({ updateData: { "system.modifiers": [...this.item.system.toObject().modifiers, {}] } });
  }

  /* -------------------------------------------- */

  /**
   * Handle removing an document.
   * @this {ItemSheet5e}
   * @param {Event} event         Triggering click event.
   * @param {HTMLElement} target  Button that was clicked.
   */
  static async #deleteDocument(event, target) {
    const uuid = target.closest("[data-uuid]").dataset?.uuid;
    const doc = await fromUuid(uuid);
    doc?.deleteDialog({ sheet: this });
  }

  /* -------------------------------------------- */

  /**
   * Handle removing an item currently being crafted.
   * @this {ItemSheet5e}
   * @param {Event} event         Triggering click event.
   * @param {HTMLElement} target  Button that was clicked.
   */
  static #deleteCraft(event, target) {
    this.submit({ updateData: { "system.craft": null } });
  }

  /* -------------------------------------------- */

  /**
   * Handle removing a recovery option.
   * @this {ItemSheet5e}
   * @param {Event} event         Triggering click event.
   * @param {HTMLElement} target  Button that was clicked.
   */
  static #deleteRecovery(event, target) {
    const recovery = this.item.system.toObject().uses.recovery;
    recovery.splice(target.closest("[data-index]").dataset.index, 1);
    this.submit({ updateData: { "system.uses.recovery": recovery } });
  }

  /* -------------------------------------------- */

  /**
   * Handle removing a renown modifier.
   * @this {ItemSheet5e}
   * @param {Event} event         The triggering event.
   * @param {HTMLElement} target  The action target.
   */
  static #deleteRenown(event, target) {
    const modifiers = this.item.system.toObject().modifiers;
    modifiers.splice(target.closest("[data-index]").dataset.index, 1);
    this.submit({ updateData: { "system.modifiers": modifiers } });
  }

  /* -------------------------------------------- */

  /**
   * Handle expanding the description editor.
   * @this {ItemSheet5e}
   * @param {Event} event         Triggering click event.
   * @param {HTMLElement} target  Button that was clicked.
   */
  static #editDescription(event, target) {
    if ( target.ariaDisabled ) return;
    this.editingDescriptionTarget = target.dataset.target;
    this.render();
  }

  /* -------------------------------------------- */

  /**
   * Handle modifying the choices for an advancement level.
   * @this {ItemSheet5e}
   * @param {Event} event         Triggering click event.
   * @param {HTMLElement} target  Button that was clicked.
   */
  static #modifyAdvancementChoices(event, target) {
    const level = target.closest("[data-level]")?.dataset.level;
    const manager = AdvancementManager.forModifyChoices(this.actor, this.item.id, Number(level));
    if ( manager.steps.length ) this._renderChild(manager);
  }

  /* -------------------------------------------- */

  /**
   * Handle toggling the revealed state of the GM-only description.
   * @this {ItemSheet5e}
   * @param {Event} event         Triggering click event.
   * @param {HTMLElement} target  Button that was clicked.
   */
  static #revealDescription(event, target) {
    const revealed = this.document.system.description.revealed;
    this.document.update({ "system.description.revealed": !revealed });
  }

  /* -------------------------------------------- */

  /**
   * Handle opening a configuration application.
   * @this {ItemSheet5e}
   * @param {Event} event         Triggering click event.
   * @param {HTMLElement} target  Button that was clicked.
   * @returns {any}
   */
  static #showConfiguration(event, target) {
    switch ( target.dataset.config ) {
      case "movement":
      case "senses":
        return this._renderChild(new MovementSensesConfig({ document: this.item, type: target.dataset.config }));
      case "source":
        return this._renderChild(new SourceConfig({ document: this.item, keyPath: "system.source" }));
      case "starting-equipment":
        return this._renderChild(new StartingEquipmentConfig({ document: this.item }));
      case "type":
        return this._renderChild(new CreatureTypeConfig({ document: this.item, keyPath: "type" }));
    }
  }

  /* -------------------------------------------- */

  /**
   * Handle opening a document sheet.
   * @this {ItemSheet5e}
   * @param {Event} event         Triggering click event.
   * @param {HTMLElement} target  Button that was clicked.
   */
  static async #showDocument(event, target) {
    const uuid = target.closest("[data-uuid]")?.dataset.uuid;
    const doc = await fromUuid(uuid);
    if ( doc?.sheet ) this._renderChild(doc.sheet);
  }

  /* -------------------------------------------- */

  /**
   * Handle showing the Item's art.
   * @this {ItemSheet5e}
   * @param {Event} event         Triggering click event.
   * @param {HTMLElement} target  Button that was clicked.
   */
  static #showIcon(event, target) {
    const title = this.item.system.identified === false ? this.item.system.unidentified.name : this.item.name;
    new foundry.applications.apps.ImagePopout({
      src: this.item.img,
      uuid: this.item.uuid,
      window: { title }
    }).render({ force: true });
  }

  /* -------------------------------------------- */

  /**
   * Handle toggling Item state.
   * @this {ItemSheet5e}
   * @param {Event} event         Triggering click event.
   * @param {HTMLElement} target  Button that was clicked.
   */
  static #toggleState(event, target) {
    const state = target.classList.contains("active");
    this.submit({ updateData: { [target.dataset.property]: !state } });
  }

  /* -------------------------------------------- */
  /*  Form Handling                               */
  /* -------------------------------------------- */

  /** @inheritDoc */
  _processFormData(event, form, formData) {
    const submitData = super._processFormData(event, form, formData);

    // Handle properties
    if ( foundry.utils.hasProperty(submitData, "system.properties") ) {
      submitData.system.properties = filteredKeys(submitData.system.properties);
    }

    return submitData;
  }

  /* -------------------------------------------- */
  /*  Drag & Drop                                 */
  /* -------------------------------------------- */

  /** @override */
  _defaultDropBehavior(event, data) {
    const dropBehavior = super._defaultDropBehavior(event, data);
    if ( data?.effectType !== "enchantment" ) return dropBehavior;
    return dropBehavior === "copy" ? "link" : dropBehavior;
  }

  /* -------------------------------------------- */

  /**
   * Handle beginning drag events on the sheet.
   * @param {DragEvent} event  The initiating drag start event.
   * @protected
   */
  _onDragStart(event) {
    const li = event.currentTarget;
    if ( event.target.classList.contains("content-link") ) return;

    // Create drag data
    let dragData;

    // Active Effect
    if ( li.dataset.effectId ) {
      const effect = this.item.effects.get(li.dataset.effectId);
      dragData = effect.toDragData();
    }

    // Activity
    else if ( li.closest("[data-activity-id]") ) {
      const { activityId } = event.target.closest(".activity[data-activity-id]")?.dataset ?? {};
      const activity = this.item.system.activities?.get(activityId);
      dragData = activity.toDragData();
    }

    // Advancement
    else if ( li.classList.contains("advancement-item") ) {
      dragData = this.item.advancement.byId[li.dataset.id]?.toDragData();
    }

    if ( !dragData ) return;

    // Set data transfer
    event.dataTransfer.setData("text/plain", JSON.stringify(dragData));
  }

  /* -------------------------------------------- */

  /**
   * Handle dropping items onto the sheet.
   * @param {DragEvent} event  The concluding drag event.
   * @returns {any}
   * @protected
   */
  _onDrop(event) {
    event._behavior = this._dropBehavior(event);
    const data = TextEditor.getDragEventData(event);
    const item = this.item;

    /**
     * A hook event that fires when some useful data is dropped onto an ItemSheet5e.
     * @function dnd5e.dropItemSheetData
     * @memberof hookEvents
     * @param {Item5e} item                  The Item5e.
     * @param {ItemSheet5e} sheet            The ItemSheet5e application.
     * @param {object} data                  The data that has been dropped onto the sheet.
     * @returns {boolean}                    Explicitly return `false` to prevent normal drop handling.
     */
    const allowed = Hooks.call("dnd5e.dropItemSheetData", item, this, data);
    if ( allowed === false ) return;
    event.stopPropagation();

    switch ( data.type ) {
      case "ActiveEffect":
        return this._onDropActiveEffect(event, data);
      case "Activity":
        return this._onDropActivity(event, data);
      case "Item":
        return this._onDropItem(event, data);
      case "Advancement":
        return this._onDropAdvancement(event, data);
    }
  }

  /* -------------------------------------------- */

  /**
   * Handle the dropping of ActiveEffect data onto an Item Sheet
   * @param {DragEvent} event                  The concluding DragEvent which contains drop data
   * @param {object} data                      The data transfer extracted from the event
   * @returns {Promise<ActiveEffect|boolean>}  The created ActiveEffect object or false if it couldn't be created.
   * @protected
   */
  async _onDropActiveEffect(event, data) {
    const effect = await ActiveEffect.implementation.fromDropData(data);
    if ( !this.item.isOwner || !effect ) return false;
    const effectData = effect.toObject();
    const options = { parent: this.item, keepOrigin: false };

    if ( (event._behavior === "move") && (this.item.uuid === effect.parent?.uuid) ) {
      const result = await EffectsElement.sortActiveEffect(event, effect);
      return result?.length ? effect : null;
    }

    if ( effect.type === "enchantment" ) {
      if ( event._behavior === "link" ) {
        effectData.transfer = true;
        if ( effect.parent ) effectData.system.origin.item = effect.parent?.uuid;
      }
      options.keepOrigin = true;
      const activity = effect.parent?.system.activities?.get(data.activityId);
      effectData.system.origin.item ??= effect.parent?.uuid;
      if ( activity && effectData.transfer ) {
        effectData.system.origin.activity = activity.uuid;
        effectData.system.origin.profile = effect.id;
        const errors = activity.canEnchant(this.item);
        if ( errors?.length ) {
          errors.forEach(err => ui.notifications.error(err.message));
          return false;
        }
      }
    }

    const created = ActiveEffect.create(effectData, options);
    if ( (event._behavior === "move") && (this.item.uuid !== effect.item?.uuid) ) effect.delete();
    return created;
  }

  /* -------------------------------------------- */

  /**
   * Handle dropping an Activity onto the sheet.
   * @param {DragEvent} event   The concluding DragEvent which contains drop data.
   * @param {object} data       The data transfer extracted from the event.
   * @protected
   */
  async _onDropActivity(event, data) {
    const activity = await dnd5e.documents.activity.UtilityActivity.fromDropData(data);
    if ( !activity ) return;
    const source = this.item.system.activities.get(activity.id);
    const config = CONFIG.DND5E.activityTypes[activity.type] ?? {};

    // Reordering
    if ( activity.parent === source?.parent ) {
      const targetId = event.target.closest(".activity[data-activity-id]")?.dataset.activityId;
      const target = this.item.system.activities.get(targetId);
      if ( !target || (target === source) ) return;
      const siblings = this.item.system.activities.filter(a => a._id !== activity.id);
      const sortUpdates = foundry.utils.performIntegerSort(source, { target, siblings });
      const updateData = Object.fromEntries(sortUpdates.map(({ target, update }) => {
        return [target._id, { sort: update.sort }];
      }));
      this.item.update({ "system.activities": updateData });
    }

    // Copying
    else if ( (config?.configurable !== false) && config.documentClass.availableForItem(this.item) ) {
      const sourceData = activity.toObject();
      delete sourceData._id;
      this.item.createActivity(activity.type, sourceData, { renderSheet: false });
    }
  }

  /* -------------------------------------------- */

  /**
   * Handle the dropping of an advancement or item with advancements onto the advancements tab.
   * @param {DragEvent} event                  The concluding DragEvent which contains drop data.
   * @param {object} data                      The data transfer extracted from the event.
   * @returns {Promise}
   */
  async _onDropAdvancement(event, data) {
    if ( !this.item.system.advancement ) return;

    let advancements;
    let showDialog = false;
    if ( data.type === "Advancement" ) {
      advancements = [await fromUuid(data.uuid)];
    } else if ( data.type === "Item" ) {
      const item = await Item.implementation.fromDropData(data);
      if ( !item?.system.advancement ) return false;
      advancements = Object.values(item.advancement.byId);
      showDialog = true;
    } else {
      return false;
    }
    advancements = advancements.filter(a => {
      const validItemTypes = CONFIG.DND5E.advancementTypes[a.constructor.typeName]?.validItemTypes
        ?? a.metadata.validItemTypes;
      return !this.item.advancement.byId[a.id]
        && validItemTypes.has(this.item.type)
        && a.constructor.availableForItem(this.item);
    });

    // Display dialog prompting for which advancements to add
    if ( showDialog ) {
      try {
        advancements = await AdvancementMigrationDialog.createDialog(this.item, advancements);
      } catch {
        return false;
      }
    }

    if ( !advancements.length ) return false;
    if ( this.item.actor?.system.metadata?.supportsAdvancement && !game.settings.get("dnd5e", "disableAdvancements") ) {
      const manager = AdvancementManager.forNewAdvancement(this.item.actor, this.item.id, advancements);
      if ( manager.steps.length ) return this._renderChild(manager);
    }

    // If no advancements need to be applied, just add them to the item
    this.item.update({
      "system.advancement": advancements.reduce((obj, a) => {
        obj[a.id] = a.toObject();
        return obj;
      }, {})
    });
  }

  /* -------------------------------------------- */

  /**
   * Handle dropping another item onto this item.
   * @param {DragEvent} event  The drag event.
   * @param {object} data      The dropped data.
   */
  async _onDropItem(event, data) {
    const item = await Item.implementation.fromDropData(data);
    if ( (item?.type === "spell") && this.item.system.activities ) this._onDropSpell(event, item);
    else this._onDropAdvancement(event, data);
  }

  /* -------------------------------------------- */

  /**
   * Handle creating a "Cast" activity when dropping a spell.
   * @param {DragEvent} event  The drag event.
   * @param {Item5e} item      The dropped item.
   */
  _onDropSpell(event, item) {
    this.item.createActivity("cast", { spell: { uuid: item.uuid } });
  }

  /* -------------------------------------------- */
  /*  Filtering                                   */
  /* -------------------------------------------- */

  /**
   * Filter child documents based on the current set of filters.
   * @param {string} collection    The embedded collection name.
   * @param {Set<string>} filters  Filters to apply to the children.
   * @returns {Document[]}
   * @protected
   */
  _filterChildren(collection, filters) {
    if ( collection === "effects" ) return Array.from(this.item.effects);
    return [];
  }

  /* -------------------------------------------- */
  /*  Helpers                                     */
  /* -------------------------------------------- */

  /**
   * Determine whether an Item is considered identified.
   * @param {Item5e} item  The Item.
   * @returns {boolean}
   */
  static isItemIdentified(item) {
    return game.user.isGM || (item.system.identified !== false);
  }

  /* -------------------------------------------- */

  /**
   * Determine if an Item support Activities.
   * @param {Item5e} item  The Item.
   * @returns {boolean}
   */
  static itemHasActivities(item) {
    return this.isItemIdentified(item) && ("activities" in item.system);
  }

  /* -------------------------------------------- */

  /**
   * Determine if an Item support Advancement.
   * @param {Item5e} item  The Item.
   * @returns {boolean}
   */
  static itemHasAdvancement(item) {
    return "advancement" in item.system;
  }

  /* -------------------------------------------- */

  /**
   * Determine if an Item should show an effects tab.
   * @param {Item5e} item  The Item.
   * @returns {boolean}
   */
  static itemHasEffects(item) {
    if ( !this.isItemIdentified(item) ) return false;
    const { hasEffects } = item.system.constructor.metadata;
    if ( hasEffects === null ) return item.effects.size > 0;
    return hasEffects;
  }
}
