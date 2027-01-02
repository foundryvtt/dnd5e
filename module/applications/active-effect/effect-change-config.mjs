import { formatNumber } from "../../utils.mjs";
import DocumentSheet5e from "../api/document-sheet.mjs";

const { StringField } = foundry.data.fields;

const INTERNAL_RENDER = Symbol("internalRender");

/**
 * Application for editing a single active effect change.
 */
export default class EffectChangeConfig extends DocumentSheet5e {
  constructor(options) {
    super(options);

    this.change = this.effect.system.toObject().changes.find(c => c._id === this.options.changeId);
  }

  /* -------------------------------------------- */

  /** @inheritDoc */
  static DEFAULT_OPTIONS = {
    canImport: false,
    changeId: null,
    classes: ["standard-form", "titlebar"],
    form: {
      closeOnSubmit: true,
      handler: EffectChangeConfig.#handleFormSubmission
    },
    ownershipConfig: false,
    position: {
      width: 500
    },
    sheetConfig: false,
    tag: "form"
  };

  /* -------------------------------------------- */

  /** @override */
  static PARTS = {
    config: {
      template: "systems/dnd5e/templates/effects/change-config.hbs"
    },
    footer: {
      template: "templates/generic/form-footer.hbs"
    }
  };

  /* -------------------------------------------- */
  /*  Properties                                  */
  /* -------------------------------------------- */

  /**
   * The change's source data.
   * @type {object}
   */
  change;

  /* -------------------------------------------- */

  /**
   * Active effect to which this change belongs.
   * @type {ActiveEffect5e}
   */
  get effect() {
    return this.options.document;
  }

  /* -------------------------------------------- */

  /** @override */
  get title() {
    const number = formatNumber(this.effect.system.changes.findIndex(c => c._id === this.options.changeId) + 1);
    return _loc("DND5E.EFFECT.Change.Title", { effect: this.effect.name, number });
  }

  /* -------------------------------------------- */
  /*  Rendering                                   */
  /* -------------------------------------------- */

  /** @override */
  _canRender(options) {
    if ( !this.rendered || options[INTERNAL_RENDER] ) return;
    if ( !this.effect.system.changes.find(c => c._id === this.options.changeId) ) this.close();
    return false;
  }

  /* -------------------------------------------- */

  /** @inheritDoc */
  _initializeApplicationOptions(options) {
    options = super._initializeApplicationOptions(options);
    options.uniqueId = `${options.uniqueId}-Change-${options.changeId}`;
    return options;
  }

  /* -------------------------------------------- */

  /** @inheritDoc */
  async _preparePartContext(partId, context, options) {
    context = await super._preparePartContext(partId, context, options);
    switch ( partId ) {
      case "config": return this._prepareConfigContext(context, options);
      case "footer": return this._prepareFooterContext(context, options);
    }
    return context;
  }

  /* -------------------------------------------- */

  /**
   * Prepare rendering context for the config section.
   * @param {ApplicationRenderContext} context  Context being prepared.
   * @param {HandlebarsRenderOptions} options   Options which configure application rendering behavior.
   * @returns {ApplicationRenderContext}
   * @protected
   */
  async _prepareConfigContext(context, options) {
    context.source = this.change;
    if ( context.source.evaluate ) context.source.replacement ||= "target";
    context.defaultPriority = ActiveEffect.CHANGE_TYPES[context.source?.type]?.defaultPriority;
    context.fields = this.effect.system.schema.fields.changes.element.fields;

    const changeTypeConfig = CONFIG.ActiveEffect.changeTypes[context.source.type];
    context.keyOptions = changeTypeConfig?.keyOptions;
    if ( changeTypeConfig?.makeValueFields ) context.valueFields = changeTypeConfig.makeValueFields(context);

    context.hintText = _loc("DND5E.EFFECT.AttributeKeyTooltip", {
      url: this.effect.type === "enchantment"
        ? "https://github.com/foundryvtt/dnd5e/wiki/Enchantment"
        : "https://github.com/foundryvtt/dnd5e/wiki/Active-Effect-Guide"
    });

    context.typeOptions = Object.entries(ActiveEffect.CHANGE_TYPES)
      .map(([value, { group, label, hint }]) => ({
        value,
        label: _loc(label),
        hint: _loc(CONFIG.ActiveEffect.changeTypes[value]?.hint),
        group: _loc(
          CONFIG.ActiveEffect.changeTypes[value]?.group
            ?? `DND5E.EFFECT.Change.Group.${value in CONST.ACTIVE_EFFECT_CHANGE_TYPES ? "Standard" : "Custom"}`
        )
      }))
      .sort((a, b) => a.label.localeCompare(b.label, game.i18n.lang));

    return context;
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
    context.buttons = [{ type: "submit", icon: "fa-solid fa-floppy-disk", label: "EFFECT.Submit" }];
    return context;
  }

  /* -------------------------------------------- */
  /*  Form Handling                               */
  /* -------------------------------------------- */

  /** @inheritDoc */
  _onChangeForm(formConfig, event) {
    super._onChangeForm(formConfig, event);
    if ( !["evaluate", "type"].includes(event.target.name) ) return;

    const form = event.currentTarget;
    const formData = new foundry.applications.ux.FormDataExtended(form);
    foundry.utils.mergeObject(this.change, formData.object);
    this.render({ [INTERNAL_RENDER]: true });
  }

  /* -------------------------------------------- */

  /**
   * Handle submission of the application.
   * @this {EffectChangeConfig}
   * @param {Event|SubmitEvent} event    The form submission event.
   * @param {HTMLFormElement} form       The submitted form.
   * @param {FormDataExtended} formData  Data from the dialog.
   */
  static #handleFormSubmission(event, form, formData) {
    const changes = this.effect.system.toObject().changes;
    const change = changes.find(c => c._id === this.options.changeId);
    if ( !change ) return;
    foundry.utils.mergeObject(change, foundry.utils.expandObject(formData.object));
    try {
      if ( typeof change.value === "string" ) change.value &&= JSON.parse(change.value);
    } catch {}
    this.effect.update({ "system.changes": changes });
  }

  /* -------------------------------------------- */
  /*  Helpers                                     */
  /* -------------------------------------------- */

  /**
   * Create the value fields for the Advantage Mode change type.
   * @type {ActiveEffectChangeTypeValueFieldCreator}
   */
  static makeAdvantageModeFields(context) {
    return [{
      field: new StringField({ blank: false, required: true }),
      label: context.fields.value.label,
      name: "value",
      options: [
        { value: "+1", label: _loc("DND5E.EFFECT.Change.Type.Advantage.Value.Advantage") },
        { value: "-1", label: _loc("DND5E.EFFECT.Change.Type.Advantage.Value.Disadvantage") },
        { value: "=+1", label: _loc("DND5E.EFFECT.Change.Type.Advantage.Value.ForceAdvantage") },
        { value: "=-1", label: _loc("DND5E.EFFECT.Change.Type.Advantage.Value.ForceDisadvantage") },
        { value: ">=0", label: _loc("DND5E.EFFECT.Change.Type.Advantage.Value.PreventAdvantage") },
        { value: "<=0", label: _loc("DND5E.EFFECT.Change.Type.Advantage.Value.PreventDisadvantage") }
      ],
      value: context.source.value
    }];
  }

  /* -------------------------------------------- */

  /**
   * Create the value fields for the Damage Application Options change types.
   * @type {ActiveEffectChangeTypeValueFieldCreator}
   */
  static makeDamageApplicationOptionsFields(context) {
    let options;
    if ( context.source.key === "healing" ) options = [
      ...Object.entries(CONFIG.DND5E.healingTypes).map(([value, { label }]) => ({ value, label })),
      { rule: true },
      ...Object.entries(CONFIG.DND5E.healingResistanceTypes).map(([value, { label }]) => ({ value, label }))
    ];
    else options = [
      ...Object.entries(CONFIG.DND5E.damageTypes).map(([value, { label }]) => ({ value, label })),
      { rule: true },
      ...Object.entries(CONFIG.DND5E.damageResistanceTypes).map(([value, { label }]) => ({ value, label }))
    ];

    return [{
      field: new StringField({ blank: false, required: true }),
      label: context.fields.value.label,
      localize: true,
      name: "value",
      options,
      value: context.source.value
    }];
  }
}
