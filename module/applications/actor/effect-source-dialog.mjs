import Dialog5e from "../api/dialog.mjs";

const { StringField } = foundry.data.fields;

/**
 * @import ActiveEffect5e from "../../documents/active-effect.mjs";
 * @import Actor5e from "../../documents/actor/actor.mjs";
 * @import { EffectSourceDialogOptions } from "./_types.mjs";
 */

/**
 * A dialog that handles UX around ending statuses that have multiple sources.
 * @extends Dialog5e<ApplicationConfiguration & EffectSourceDialogOptions>
 */
export default class EffectSourceDialog extends Dialog5e {
  constructor(options={}) {
    super(options);
    this.actor = options.document;
    for ( const effect of options.effects ) {
      if ( effect.parent === this.actor ) this.#effects.push(effect);
      else this.#items.set(effect.parent, { concealed: effect.isConcealed });
    }
  }

  /* -------------------------------------------- */

  /** @override */
  static DEFAULT_OPTIONS = {
    classes: ["effect-source-dialog"],
    document: null,
    effects: [],
    form: {
      closeOnSubmit: true,
      handler: EffectSourceDialog.#handleFormSubmission
    },
    hint: "DND5E.EFFECT.Status.DeleteDialog.hint",
    position: {
      width: 400
    },
    status: null,
    window: {
      title: "DND5E.EFFECT.Status.DeleteDialog.title"
    }
  };

  /* -------------------------------------------- */

  /** @override */
  static PARTS = {
    ...super.PARTS,
    content: {
      template: "systems/dnd5e/templates/apps/effect-source-dialog.hbs"
    }
  };

  /* -------------------------------------------- */
  /*  Properties                                  */
  /* -------------------------------------------- */

  /**
   * The target actor.
   * @type {Actor5e}
   */
  actor;

  /* -------------------------------------------- */

  /**
   * The effect sources.
   * @type {ActiveEffect5e[]}
   */
  #effects = [];

  /* -------------------------------------------- */

  /**
   * The item sources.
   * @type {Map<Item5e, { concealed: boolean }>}
   */
  #items = new Map();

  /* -------------------------------------------- */

  /**
   * The chosen sources to end.
   * @type {ActiveEffect5e[]|null}
   */
  get selected() {
    return this.#selected;
  }

  #selected = null;

  /* -------------------------------------------- */
  /*  Rendering                                   */
  /* -------------------------------------------- */

  /** @inheritDoc */
  async _prepareContentContext(context, options) {
    context = await super._prepareContentContext(context, options);
    context.formSections = [];
    if ( this.#effects.length ) {
      const choices = this.#effects
        .map(effect => ({ label: this._getEffectLabel(effect), value: effect.id }))
        .sort((a, b) => a.label.localeCompare(b.label, game.i18n.lang));
      if ( choices.length > 1 ) {
        choices.unshift({ label: _loc("DND5E.EFFECT.Action.RemoveStatus.all"), rule: true, value: "" });
      }
      context.formSections.push({
        legend: "DND5E.EFFECT.Tab",
        fields: [{
          field: new StringField({
            required: true, blank: false,
            label: _loc("DND5E.EFFECT.Action.RemoveStatus.label"),
            hint: _loc(this.options.hint)
          }),
          name: "source",
          options: choices,
          value: choices[0].value
        }]
      });
    }
    context.items = Array.from(this.#items.entries(), ([item, { concealed }]) => {
      return { contentLink: concealed ? null : item.toAnchor().outerHTML };
    });
    return context;
  }

  /* -------------------------------------------- */

  /** @inheritDoc */
  async _prepareFooterContext(context, options) {
    context.buttons = [this.#effects.length
      ? { default: true, icon: "fa-solid fa-check", label: "DND5E.Confirm", type: "submit" }
      : {
        action: "close", default: true, icon: "fa-solid fa-xmark", label: "APPLICATION.ACTIONS.Close", type: "button"
      }
    ];
    return context;
  }

  /* -------------------------------------------- */

  /**
   * Construct a label for an effect source.
   * @param {ActiveEffect5e} effect  The effect source.
   * @returns {string}
   * @protected
   */
  _getEffectLabel(effect) {
    const { status } = this.options;
    if ( status === CONFIG.specialStatusEffects.CONCENTRATING ) {
      const item = effect.getFlag("dnd5e", "item");
      return item?.data?.name ?? this.actor.items.get(item?.id)?.name ?? _loc("DND5E.CONCENTRATION.NoSource");
    }

    const name = effect.isConcealed ? _loc("DND5E.EFFECT.Status.DeleteDialog.unknownItem") : effect.name;
    const statuses = effect.statuses.values()
      .filter(id => (id !== status) && (id !== effect.system.type) && this.actor.statuses.has(id))
      .map(id => CONFIG.statusEffects[id]?.name)
      .filter(_ => _)
      .toArray();
    if ( !statuses.length ) return name;
    return _loc("DND5E.EFFECT.Status.DeleteDialog.choice", {
      name, statuses: game.i18n.getListFormatter({ type: "unit" }).format(statuses)
    });
  }

  /* -------------------------------------------- */
  /*  Form Handling                               */
  /* -------------------------------------------- */

  /**
   * Handle form submission.
   * @this {EffectSourceDialog}
   * @param {Event|SubmitEvent} event    The submission event.
   * @param {HTMLFormElement} form       The target form.
   * @param {FormDataExtended} formData  The submitted form data.
   */
  static async #handleFormSubmission(event, form, formData) {
    const { source } = formData.object;
    this.#selected = source ? this.#effects.filter(effect => effect.id === source) : this.#effects;
  }

  /* -------------------------------------------- */
  /*  Factory Methods                             */
  /* -------------------------------------------- */

  /**
   * Prompt to remove a status or concentration effect that has multiple sources.
   * @param {Actor5e} actor                     The target actor.
   * @param {Iterable<ActiveEffect5e>} effects  The effect sources.
   * @param {Partial<ApplicationConfiguration & EffectSourceDialogOptions>} [options={}]
   * @param {ApplicationV2} [options.sheet]     The sheet that triggered this prompt.
   * @returns {Promise<ActiveEffect5e[]|null>}
   */
  static async prompt(actor, effects, { sheet, ...options }={}) {
    const app = new this({ ...options, effects, document: actor });
    if ( !app.#effects.length && !app.#items.size ) return null;
    const { promise, resolve } = Promise.withResolvers();
    app.addEventListener("close", () => resolve(app.selected), { once: true });
    if ( sheet ) sheet._renderChild(app);
    else app.render({ force: true });
    return promise;
  }
}
