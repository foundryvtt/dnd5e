import CreateDocumentDialog from "../create-document-dialog.mjs";
import { ConsumptionTargetData } from "../../data/activity/fields/consumption-targets-field.mjs";
import BaseActivityBehavior from "../../data/region-behavior/base-activity-behavior.mjs";
import UsesField from "../../data/shared/uses-field.mjs";
import PseudoDocumentSheet from "../api/pseudo-document-sheet.mjs";

const TextEditor = foundry.applications.ux.TextEditor.implementation;

/**
 * Default sheet for activities.
 */
export default class ActivitySheet extends PseudoDocumentSheet {
  /** @inheritDoc */
  static DEFAULT_OPTIONS = {
    classes: ["activity"],
    window: {
      icon: "fa-solid fa-gauge"
    },
    actions: {
      addBehavior: ActivitySheet.#addBehavior,
      addConsumption: ActivitySheet.#addConsumption,
      addDamagePart: ActivitySheet.#addDamagePart,
      addEffect: ActivitySheet.#addEffect,
      addRecovery: ActivitySheet.#addRecovery,
      deleteBehavior: ActivitySheet.#deleteBehavior,
      deleteConsumption: ActivitySheet.#deleteConsumption,
      deleteDamagePart: ActivitySheet.#deleteDamagePart,
      deleteEffect: ActivitySheet.#deleteEffect,
      deleteRecovery: ActivitySheet.#deleteRecovery,
      dissociateEffect: ActivitySheet.#dissociateEffect
    },
    position: {
      width: 500,
      height: "auto"
    }
  };

  /* -------------------------------------------- */

  /** @override */
  static PARTS = {
    tabs: {
      template: "templates/generic/tab-navigation.hbs"
    },
    identity: {
      template: "systems/dnd5e/templates/activity/identity.hbs",
      templates: [
        "systems/dnd5e/templates/activity/parts/activity-identity.hbs",
        "systems/dnd5e/templates/activity/parts/activity-visibility.hbs"
      ]
    },
    activation: {
      template: "systems/dnd5e/templates/activity/activation.hbs",
      templates: [
        "systems/dnd5e/templates/activity/parts/activity-time.hbs",
        "systems/dnd5e/templates/activity/parts/activity-targeting.hbs",
        "systems/dnd5e/templates/activity/parts/activity-consumption.hbs"
      ]
    },
    effect: {
      template: "systems/dnd5e/templates/activity/effect.hbs",
      templates: [
        "systems/dnd5e/templates/activity/parts/activity-behaviors.hbs",
        "systems/dnd5e/templates/activity/parts/activity-behavior-level-limit.hbs",
        "systems/dnd5e/templates/activity/parts/activity-behavior-settings.hbs",
        "systems/dnd5e/templates/activity/parts/activity-effects.hbs",
        "systems/dnd5e/templates/activity/parts/activity-effect-level-limit.hbs",
        "systems/dnd5e/templates/activity/parts/activity-effect-settings.hbs"
      ]
    }
  };

  /* -------------------------------------------- */

  /**
   * Key paths to the parts of the submit data stored in arrays that will need special handling on submission.
   * @type {string[]}
   */
  static CLEAN_ARRAYS = ["consumption.targets", "damage.parts", "effects", "uses.recovery"];

  /* -------------------------------------------- */

  /** @override */
  tabGroups = {
    sheet: "identity",
    activation: "time"
  };

  /* -------------------------------------------- */
  /*  Properties                                  */
  /* -------------------------------------------- */

  /**
   * The Activity associated with this application.
   * @type {Activity}
   */
  get activity() {
    return this.document;
  }

  /* -------------------------------------------- */

  /** @override */
  get title() {
    return this.activity.name;
  }

  /* -------------------------------------------- */
  /*  Rendering                                   */
  /* -------------------------------------------- */

  /** @inheritDoc */
  async _prepareContext(options) {
    return {
      ...await super._prepareContext(options),
      activity: this.activity,
      fields: this.activity.schema.fields,
      inferred: this.activity._inferredSource,
      source: this.activity.toObject(),
      tabs: this._getTabs()
    };
  }

  /* -------------------------------------------- */

  /** @override */
  async _preparePartContext(partId, context, options) {
    context = await super._preparePartContext(partId, context, options);
    switch ( partId ) {
      case "activation": return this._prepareActivationContext(context, options);
      case "effect": return this._prepareEffectContext(context, options);
      case "identity": return this._prepareIdentityContext(context, options);
    }
    return context;
  }

  /* -------------------------------------------- */

  /**
   * Prepare rendering context for the activation tab.
   * @param {ApplicationRenderContext} context  Context being prepared.
   * @param {HandlebarsRenderOptions} options   Options which configure application rendering behavior.
   * @returns {ApplicationRenderContext}
   * @protected
   */
  async _prepareActivationContext(context, options) {
    context.tab = context.tabs.activation;

    context.data = {};
    context.disabled = {};
    for ( const field of ["activation", "duration", "range", "target", "uses"] ) {
      if ( !this.activity[field] ) continue;
      context.data[field] = this.activity._source[field].override ? context.source[field] : context.inferred[field];
      context.disabled[field] = this.activity[field].canOverride && !this.activity._source[field].override
        && !this.activity.isRider;
    }

    context.activationTypes = [
      ...Object.entries(CONFIG.DND5E.activityActivationTypes).map(([value, config]) => ({
        value,
        label: _loc(config.label),
        group: _loc(config.group)
      })),
      { value: "", label: _loc("DND5E.NoneActionLabel") }
    ];
    context.affectsPlaceholder = _loc(
      `DND5E.TARGET.Count.${context.data.target?.template?.type ? "Every" : "Any"}`
    );
    context.durationUnits = [
      { value: "inst", label: _loc("DND5E.TimeInst") },
      ...Object.entries(CONFIG.DND5E.scalarTimePeriods).map(([value, label]) => ({
        value, label, group: _loc("DND5E.DurationTime")
      })),
      ...Object.entries(CONFIG.DND5E.permanentTimePeriods).map(([value, label]) => ({
        value, label, group: _loc("DND5E.DurationPermanent")
      })),
      { value: "spec", label: _loc("DND5E.Special") }
    ];
    context.rangeUnits = [
      ...Object.entries(CONFIG.DND5E.rangeTypes).map(([value, label]) => ({ value, label })),
      ...Object.entries(CONFIG.DND5E.movementUnits).map(([value, { label }]) => ({
        value, label, group: _loc("DND5E.RangeDistance")
      }))
    ];
    context.expiryOptions = ActiveEffect.implementation.expiryOptions;

    // Consumption targets
    const canScale = this.activity.canConfigureScaling;
    const consumptionTypeOptions = Array.from(this.activity.validConsumptionTypes).map(value => ({
      value,
      label: CONFIG.DND5E.activityConsumptionTypes[value].label
    }));
    context.consumptionTargets = context.source.consumption.targets.map((data, index) => {
      const typeConfig = CONFIG.DND5E.activityConsumptionTypes[data.type] ?? {};
      const showTextTarget = typeConfig.targetRequiresEmbedded && !this.item.isEmbedded;
      const target = new ConsumptionTargetData(data, { parent: this.activity });
      const validTargets = showTextTarget ? null : target.validTargets;
      const itemTarget = (data.type === "itemUses") || (data.type === "material");
      if ( validTargets && data.target && itemTarget ) {
        const id = this.activity._remapConsumptionTarget(data.target);
        const option = validTargets.find(o => o.value === id);
        // Restore the raw value as the option value, otherwise saving the activity will rewrite the reference from its
        // original form to an item ID and lose portability.
        if ( option ) option.value = data.target;
        else validTargets.push({ value: data.target, label: this.item.actor?.items.get(id)?.name ?? data.target });
      }
      return {
        data, validTargets,
        fields: this.activity.schema.fields.consumption.fields.targets.element.fields,
        prefix: `consumption.targets.${index}.`,
        source: context.source.consumption.targets[index] ?? data,
        targetHint: this.item.isEmbedded ? undefined : typeConfig.nonEmbeddedHint,
        typeOptions: consumptionTypeOptions,
        scalingModes: canScale ? [
          { value: "", label: _loc("DND5E.CONSUMPTION.Scaling.None") },
          { value: "amount", label: _loc("DND5E.CONSUMPTION.Scaling.Amount") },
          ...(typeConfig.scalingModes ?? []).map(({ value, label }) => ({ value, label: _loc(label) }))
        ] : null,
        showTargets: "validTargets" in typeConfig,
        selectedTarget: data.target,
        targetPlaceholder: data.type === "itemUses" ? _loc("DND5E.CONSUMPTION.Target.ThisItem") : ""
      };
    });
    context.showConsumeSpellSlot = (this.activity.isSpell || this.activity.isRider) && (this.item.system.level !== 0);
    context.showScaling = !this.activity.isSpell || this.activity.isRider;
    context.showScalingLabels = true;

    // Uses recovery
    context.recoveryTypes = [
      { value: "recoverAll", label: _loc("DND5E.USES.Recovery.Type.RecoverAll") },
      { value: "loseAll", label: _loc("DND5E.USES.Recovery.Type.LoseAll") },
      { value: "formula", label: _loc("DND5E.USES.Recovery.Type.Formula") }
    ];
    context.usesRecovery = context.source.uses.recovery.map((data, index) => ({
      data,
      fields: this.activity.schema.fields.uses.fields.recovery.element.fields,
      prefix: `uses.recovery.${index}.`,
      source: context.source.uses.recovery[index] ?? data,
      formulaOptions: data.period === "recharge" ? UsesField.rechargeOptions : null,
      periodOptions: UsesField.recoveryOptions(this.item, data.period)
    }));

    // Template dimensions
    context.dimensions = context.activity.target?.template?.dimensions;

    return context;
  }

  /* -------------------------------------------- */

  /**
   * Prepare a specific applied behavior if present in the activity data.
   * @param {ApplicationRenderContext} context  Context being prepared.
   * @param {object} behavior                   Applied behavior context being prepared.
   * @returns {object}
   * @protected
   */
  _prepareAppliedBehaviorContext(context, behavior) {
    return behavior;
  }

  /* -------------------------------------------- */

  /**
   * Prepare a specific applied effect if present in the activity data.
   * @param {ApplicationRenderContext} context  Context being prepared.
   * @param {object} effect                     Applied effect context being prepared.
   * @returns {object}
   * @protected
   */
  _prepareAppliedEffectContext(context, effect) {
    return effect;
  }

  /* -------------------------------------------- */

  /**
   * Prepare a specific damage part if present in the activity data.
   * @param {ApplicationRenderContext} context  Context being prepared.
   * @param {object} part                       Damage part context being prepared.
   * @returns {object}
   * @protected
   */
  _prepareDamagePartContext(context, part) {
    return part;
  }

  /* -------------------------------------------- */

  /**
   * Prepare rendering context for the effect tab.
   * @param {ApplicationRenderContext} context  Context being prepared.
   * @param {HandlebarsRenderOptions} options   Options which configure application rendering behavior.
   * @returns {ApplicationRenderContext}
   * @protected
   */
  async _prepareEffectContext(context, options) {
    context.tab = context.tabs.effect;

    if ( context.activity.behaviors && (context.activity.target?.template?.type || this.activity.isRider) ) {
      context.appliedBehaviors = context.activity.behaviors.values()
        .filter(d => d.type in CONFIG.DND5E.activityBehaviorTypes)
        .map(data => {
          const source = context.source.behaviors[data._index];
          if ( !source ) return null;
          const ctx = {
            data, source,
            additionalFields: data.config.generateFields(source.config, { prefix: `behaviors.${data._index}.config.` }),
            additionalSettings: "systems/dnd5e/templates/activity/parts/activity-behavior-settings.hbs",
            collapsed: this.expandedSections.get(`behaviors.${data._id}`) ? "" : "collapsed",
            config: CONFIG.DND5E.activityBehaviorTypes[data.type],
            fields: this.activity.schema.fields.behaviors.element.fields,
            prefix: `behaviors.${data._index}.`
          };
          return this._prepareAppliedBehaviorContext(context, ctx);
        })
        .filter(_ => _)
        .toArray();
    }

    if ( context.activity.effects ) {
      const appliedEffects = new Set(context.activity.effects?.map(e => e._id) ?? []);
      const supportedTypes = this.activity.schema.getField("effects.element").supportedTypes;
      context.allEffects = this.item.effects
        .filter(e => supportedTypes.has(e.type))
        .map(effect => ({
          value: effect.id, label: effect.name, selected: appliedEffects.has(effect.id)
        }));
      context.appliedEffects = (await Promise.all(context.activity.effects.map(async data => {
        const effectDocument = await data.getEffect();
        return effectDocument ? this._prepareAppliedEffectContext(context, {
          data,
          collapsed: this.expandedSections.get(`effects.${data._id}`) ? "" : "collapsed",
          effect: effectDocument,
          fields: this.activity.schema.fields.effects.element.fields,
          prefix: `effects.${data._index}.`,
          source: context.source.effects[data._index] ?? data,
          contentLink: effectDocument.toAnchor().outerHTML,
          additionalSettings: "systems/dnd5e/templates/activity/parts/activity-effect-settings.hbs"
        }) : null;
      }))).filter(_ => _);
    }

    context.denominationOptions = [
      { value: "", label: "" },
      ...CONFIG.DND5E.dieSteps.map(value => ({ value, label: `d${value}` }))
    ];
    if ( context.activity.damage?.parts ) {
      const scaleKey = (this.item.type === "spell") && (this.item.system.level === 0) ? "labelCantrip" : "label";
      const scalingOptions = [
        { value: "", label: _loc("DND5E.DAMAGE.Scaling.None") },
        ...Object.entries(CONFIG.DND5E.damageScalingModes).map(([value, { [scaleKey]: label }]) => ({ value, label }))
      ];
      let typeOptions = Object.entries(CONFIG.DND5E.damageTypes).map(([value, config]) => ({ ...config, value }));
      const [other, physical] = typeOptions.partition(config => !!config.isPhysical);
      typeOptions = [
        ...physical, { rule: true }, ...other, { rule: true },
        { value: "maximum", label: "DND5E.HEAL.Type.Maximum" }
      ];
      const makePart = (data, index) => this._prepareDamagePartContext(context, {
        data, index, scalingOptions, typeOptions,
        locked: data.locked || (index === undefined),
        canScale: this.activity.canScaleDamage,
        fields: this.activity.schema.fields.damage.fields.parts.element.fields,
        prefix: index !== undefined ? `damage.parts.${index}.` : "_.",
        source: data
      });
      context.damageParts = [
        ...context.activity.damage.parts
          .filter(p => p._index === undefined)
          .map((data, index) => makePart(data)),
        ...context.source.damage.parts.map((data, index) => makePart(data, index))
      ];
    }

    return context;
  }

  /* -------------------------------------------- */

  /**
   * Prepare rendering context for the identity tab.
   * @param {ApplicationRenderContext} context  Context being prepared.
   * @param {HandlebarsRenderOptions} options   Options which configure application rendering behavior.
   * @returns {ApplicationRenderContext}
   * @protected
   */
  async _prepareIdentityContext(context, options) {
    context.tab = context.tabs.identity;
    context.behaviorFields = [];
    if ( context.fields.target?.fields?.prompt ) context.behaviorFields.push({
      field: context.fields.target.fields.prompt,
      value: context.source.target.prompt,
      input: context.inputs.createCheckboxInput
    });
    context.enriched = await TextEditor.enrichHTML(this.activity.description.value, {
      relativeTo: this.activity.item, rollData: this.activity.getRollData(), secrets: this.activity.item.isOwner
    });
    context.placeholder = {
      name: _loc(this.activity.metadata.title),
      img: this.activity.metadata.img
    };

    const addField = (name, lockedValue) => name in context.fields.visibility.fields ? {
      disabled: lockedValue !== undefined,
      field: context.fields.visibility.fields[name],
      input: context.inputs.createCheckboxInput,
      value: lockedValue ?? context.source.visibility[name]
    } : null;
    const itemSystem = this.activity.item.system;
    const isRider = this.activity.isRider;
    context.visibilityFields = [
      // Only show "Require Attunement" if item has an attunement option
      ["required", "optional"].includes(itemSystem.attunement) || isRider ? addField("requireAttunement",
        // If item requires attunement, then the "Require Attunement" option is locked to the "Require Magic" option
        !isRider && (itemSystem.attunement === "required")
          ? context.source.visibility.requireMagic : undefined
      ) : null,
      // Only show "Require Magic" if item is magical or doesn't support the magical property
      (!this.activity.isSpell && (itemSystem.properties?.has("mgc") || !itemSystem.validProperties.has("mgc")))
        || isRider ? addField("requireMagic") : null,
      // Only show "Require Identification" if item can be identified
      "identified" in this.activity.item.system || isRider ? addField("requireIdentification") : null
    ].filter(_ => _);

    return context;
  }

  /* -------------------------------------------- */

  /**
   * Prepare the tab information for the sheet.
   * @returns {Record<string, Partial<ApplicationTab>>}
   * @protected
   */
  _getTabs() {
    return this._markTabs({
      identity: {
        id: "identity", group: "sheet", icon: "fa-solid fa-tag",
        label: "DND5E.ACTIVITY.SECTIONS.Identity"
      },
      activation: {
        id: "activation", group: "sheet", icon: "fa-solid fa-clapperboard",
        label: "DND5E.ACTIVITY.SECTIONS.Activation",
        tabs: {
          time: {
            id: "time", group: "activation", icon: "fa-solid fa-clock",
            label: "DND5E.ACTIVITY.SECTIONS.Time"
          },
          consumption: {
            id: "consumption", group: "activation", icon: "fa-solid fa-boxes-stacked",
            label: "DND5E.CONSUMPTION.FIELDS.consumption.label"
          },
          targeting: {
            id: "activation-targeting", group: "activation", icon: "fa-solid fa-bullseye",
            label: "DND5E.TARGET.FIELDS.target.label"
          }
        }
      },
      effect: {
        id: "effect", group: "sheet", icon: "fa-solid fa-sun",
        label: "DND5E.ACTIVITY.SECTIONS.Effect"
      }
    });
  }

  /* -------------------------------------------- */

  /**
   * Helper to mark the tabs data structure with the appropriate CSS class if it is active.
   * @param {Record<string, Partial<ApplicationTab>>} tabs  Tabs definition to modify.
   * @returns {Record<string, Partial<ApplicationTab>>}
   * @internal
   */
  _markTabs(tabs) {
    for ( const v of Object.values(tabs) ) {
      v.active = this.tabGroups[v.group] === v.id;
      v.cssClass = v.active ? "active" : "";
      if ( "tabs" in v ) this._markTabs(v.tabs);
    }
    return tabs;
  }

  /* -------------------------------------------- */
  /*  Life-Cycle Handlers                         */
  /* -------------------------------------------- */

  /** @inheritDoc */
  async _onRender(context, options) {
    await super._onRender(context, options);
    this.#toggleNestedTabs();
  }

  /* -------------------------------------------- */
  /*  Event Listeners and Handlers                */
  /* -------------------------------------------- */

  /** @inheritDoc */
  changeTab(tab, group, options={}) {
    super.changeTab(tab, group, options);
    if ( group !== "sheet" ) return;
    this.#toggleNestedTabs();
  }

  /* -------------------------------------------- */

  /**
   * Apply nested tab classes.
   */
  #toggleNestedTabs() {
    const primary = this.element.querySelector('.window-content > [data-application-part="tabs"]');
    const active = this.element.querySelector('.tab.active[data-group="sheet"]');
    if ( !primary || !active ) return;
    primary.classList.toggle("nested-tabs", active.querySelector(":scope > .sheet-tabs"));
  }

  /* -------------------------------------------- */

  /**
   * Handle adding a new entry to the behaviors list.
   * @this {ActivitySheet}
   * @param {Event} event         Triggering click event.
   * @param {HTMLElement} target  Button that was clicked.
   */
  static async #addBehavior(event, target) {
    if ( !this.activity.behaviors ) return;
    const createData = await CreateDocumentDialog.prompt(BaseActivityBehavior, {}, { parent: this.activity });
    if ( !createData?.type ) return;
    this.activity.update({ behaviors: [...this.activity.toObject().behaviors, createData] });
  }

  /* -------------------------------------------- */

  /**
   * Handle adding a new entry to the consumption list.
   * @this {ActivitySheet}
   * @param {Event} event         Triggering click event.
   * @param {HTMLElement} target  Button that was clicked.
   */
  static #addConsumption(event, target) {
    const types = this.activity.validConsumptionTypes;
    const existingTypes = new Set(this.activity.consumption.targets.map(t => t.type));
    const filteredTypes = types.difference(existingTypes);
    let type = filteredTypes.first() ?? types.first();
    if ( (type === "activityUses") && !this.activity._source.uses.max && this.activity.item.system._source.uses.max
      && filteredTypes.has("itemUses") ) type="itemUses";
    this.activity.update({
      "consumption.targets": [
        ...this.activity.toObject().consumption.targets,
        { type }
      ]
    });
  }

  /* -------------------------------------------- */

  /**
   * Handle adding a new entry to the damage parts list.
   * @this {ActivitySheet}
   * @param {Event} event         Triggering click event.
   * @param {HTMLElement} target  Button that was clicked.
   */
  static #addDamagePart(event, target) {
    if ( !this.activity.damage?.parts ) return;
    this.activity.update({ "damage.parts": [...this.activity.toObject().damage.parts, {}] });
  }

  /* -------------------------------------------- */

  /**
   * Handle creating a new active effect and adding it to the applied effects list.
   * @this {ActivitySheet}
   * @param {Event} event         Triggering click event.
   * @param {HTMLElement} target  Button that was clicked.
   */
  static async #addEffect(event, target) {
    if ( !this.activity.effects ) return;
    const effectData = this._addEffectData();
    const [created] = await this.item.createEmbeddedDocuments("ActiveEffect", [effectData], { render: false });
    this.activity.update({ effects: [...this.activity.toObject().effects, { _id: created.id }] });
  }

  /* -------------------------------------------- */

  /**
   * The data for a newly created applied effect.
   * @returns {object}
   * @protected
   */
  _addEffectData() {
    const { name, img } = this.activity._source;
    return {
      name: name || this.item.name,
      img: img || this.item.img,
      system: {
        origin: {
          item: this.item.uuid
        }
      },
      transfer: false
    };
  }

  /* -------------------------------------------- */

  /**
   * Handle adding a new entry to the uses recovery list.
   * @this {ActivitySheet}
   * @param {Event} event         Triggering click event.
   * @param {HTMLElement} target  Button that was clicked.
   */
  static #addRecovery(event, target) {
    const periods = new Set(
      Object.entries(CONFIG.DND5E.limitedUsePeriods).filter(([, config]) => !config.deprecated).map(([k]) => k)
    );
    const existingPeriods = new Set(this.activity.uses.recovery.map(t => t.period));
    const filteredPeriods = periods.difference(existingPeriods);
    this.activity.update({
      "uses.recovery": [
        ...this.activity.toObject().uses.recovery,
        { period: filteredPeriods.first() ?? periods.first() }
      ]
    });
  }

  /* -------------------------------------------- */

  /**
   * Handle removing an entry from the behaviors list.
   * @this {ActivitySheet}
   * @param {Event} event         Triggering click event.
   * @param {HTMLElement} target  Button that was clicked.
   */
  static #deleteBehavior(event, target) {
    if ( !this.activity.behaviors ) return;
    const behaviors = this.activity.toObject().behaviors;
    this.activity.update({ behaviors: behaviors.toSpliced(target.closest("[data-index]").dataset.index, 1) });
  }

  /* -------------------------------------------- */

  /**
   * Handle removing an entry from the consumption targets list.
   * @this {ActivitySheet}
   * @param {Event} event         Triggering click event.
   * @param {HTMLElement} target  Button that was clicked.
   */
  static #deleteConsumption(event, target) {
    const consumption = this.activity.toObject().consumption.targets;
    consumption.splice(target.closest("[data-index]").dataset.index, 1);
    this.activity.update({ "consumption.targets": consumption });
  }

  /* -------------------------------------------- */

  /**
   * Handle removing an entry from the damage parts list.
   * @this {ActivitySheet}
   * @param {Event} event         Triggering click event.
   * @param {HTMLElement} target  Button that was clicked.
   */
  static #deleteDamagePart(event, target) {
    if ( !this.activity.damage?.parts ) return;
    const parts = this.activity.toObject().damage.parts;
    parts.splice(target.closest("[data-index]").dataset.index, 1);
    this.activity.update({ "damage.parts": parts });
  }

  /* -------------------------------------------- */

  /**
   * Handle deleting an active effect and removing it from the applied effects list.
   * @this {ActivitySheet}
   * @param {Event} event         Triggering click event.
   * @param {HTMLElement} target  Button that was clicked.
   */
  static async #deleteEffect(event, target) {
    if ( !this.activity.effects ) return;
    const { effectId } = target.closest("[data-effect-id]")?.dataset ?? {};
    const result = await this.item.effects.get(effectId)?.deleteDialog({}, { render: false });
    if ( result instanceof ActiveEffect ) {
      const effects = this.activity.toObject().effects.filter(e => e._id !== effectId);
      this.activity.update({ effects });
    }
  }

  /* -------------------------------------------- */

  /**
   * Handle removing an entry from the uses recovery list.
   * @this {ActivitySheet}
   * @param {Event} event         Triggering click event.
   * @param {HTMLElement} target  Button that was clicked.
   */
  static #deleteRecovery(event, target) {
    const recovery = this.activity.toObject().uses.recovery;
    recovery.splice(target.closest("[data-index]").dataset.index, 1);
    this.activity.update({ "uses.recovery": recovery });
  }

  /* -------------------------------------------- */

  /**
   * Handle dissociating an Active Effect from this Activity.
   * @this {ActivitySheet}
   * @param {PointerEvent} event  The triggering click event.
   * @param {HTMLElement} target  The button that was clicked.
   */
  static #dissociateEffect(event, target) {
    const { profileId } = target.closest("[data-profile-id]")?.dataset ?? {};
    if ( !this.activity.effects || !profileId ) return;
    const effects = this.activity.toObject().effects.filter(e => e._id !== profileId);
    this.activity.update({ effects });
  }

  /* -------------------------------------------- */
  /*  Form Handling                               */
  /* -------------------------------------------- */

  /** @inheritDoc */
  _prepareSubmitData(event, formData) {
    const submitData = super._prepareSubmitData(event, formData);
    for ( const keyPath of this.constructor.CLEAN_ARRAYS ) {
      const data = foundry.utils.getProperty(submitData, keyPath);
      if ( data ) foundry.utils.setProperty(submitData, keyPath, Object.values(data));
    }
    if ( foundry.utils.hasProperty(submitData, "appliedLocalEffects")
      || foundry.utils.hasProperty(submitData, "appliedRemoteEffects") ) {
      submitData.effects ??= this.activity.toObject().effects;
      const supportedTypes = this.activity.schema.getField("effects.element").supportedTypes;
      for ( const _id of submitData.appliedLocalEffects ?? [] ) {
        if ( submitData.effects.find(e => e._id === _id) ) continue;
        submitData.effects.push({ _id });
      }
      for ( const uuid of submitData.appliedRemoteEffects ?? [] ) {
        const effect = fromUuidSync(uuid, { strict: false });
        if ( !supportedTypes.has(effect?.type) || submitData.effects.find(e => e.uuid === uuid) ) continue;
        submitData.effects.push({ _id: `${foundry.utils.randomID(10)}REMOTE`, uuid });
      }
      delete submitData.appliedLocalEffects;
      delete submitData.appliedRemoteEffects;
    }
    return submitData;
  }
}
