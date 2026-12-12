import { getHumanReadableAttributeLabel, staticID } from "../../utils.mjs";
import FiltersField from "../fields/filters-field.mjs";

const { BooleanField, DocumentIdField, DocumentUUIDField, SchemaField, StringField } = foundry.data.fields;

/**
 * @import { SharedActiveEffectSystemData } from "./_types.mjs";
 */

/**
 * Abstract base class to add some shared functionality to all of the system's custom active effect types.
 * @extends {ActiveEffectTypeDataModel<SharedActiveEffectSystemData>}
 * @mixes SharedActiveEffectSystemData
 * @abstract
 */
export default class ActiveEffectDataModel extends foundry.data.ActiveEffectTypeDataModel {
  /* -------------------------------------------- */
  /*  Model Configuration                         */
  /* -------------------------------------------- */

  /** @override */
  static LOCALIZATION_PREFIXES = ["DND5E.EFFECT.BASE"];

  /* -------------------------------------------- */

  /** @inheritDoc */
  static defineSchema() {
    const schema = {
      ...super.defineSchema(),
      origin: new SchemaField({
        activity: new StringField({ required: false }),
        actor: new DocumentUUIDField({ relative: true, required: false, type: "Actor" }),
        behavior: new DocumentUUIDField({ required: false, type: "RegionBehavior" }),
        effect: new DocumentUUIDField({ relative: true, required: false, type: "ActiveEffect" }),
        item: new DocumentUUIDField({ relative: true, required: false, type: "Item" }),
        message: new DocumentUUIDField({ required: false, type: "ChatMessage" }),
        profile: new DocumentIdField({ readonly: false, required: false })
      })
    };
    schema.changes.element.extendFields({
      _id: new DocumentIdField({ initial: () => foundry.utils.randomID() }),
      conditions: new FiltersField(),
      evaluateOnApplication: new BooleanField({ initial: false }),
      replacement: new StringField({
        required: true,
        blank: true,
        choices: {
          origin: "DND5E.EFFECT.Replacement.Origin",
          target: "DND5E.EFFECT.Replacement.Target"
        }
      })
    });
    return schema;
  }

  /* -------------------------------------------- */
  /*  Data Preparation                            */
  /* -------------------------------------------- */

  /** @inheritDoc */
  prepareBaseData() {
    this.#conditionSuppressed = null;
    super.prepareBaseData();
    if ( this.isOnActivity ) this.parent.transfer = this.parent.disabled = false;
  }

  /* -------------------------------------------- */
  /*  Properties                                  */
  /* -------------------------------------------- */

  /**
   * Actor within which this effect is embedded.
   * @type {Actor5e|void}
   */
  get actor() {
    return this.item ? this.item.actor : this.parent.parent instanceof Actor ? this.parent.parent : undefined;
  }

  /* -------------------------------------------- */

  /**
   * Document type to which this active effect should apply its changes.
   * @type {string}
   */
  get applicableType() {
    return "Actor";
  }

  /* -------------------------------------------- */

  /**
   * Cached evaluation of effect's condition during the initial application phase.
   * @type {boolean|null}
   */
  #conditionSuppressed = null;

  /* -------------------------------------------- */

  /**
   * Should this status effect be hidden from the current user? Concealed effects are still applied, but won't be
   * visible on the actor's token or in the effects list on sheets.
   * @type {boolean}
   */
  get isConcealed() {
    return false;
  }

  /* -------------------------------------------- */

  /**
   * Is this effect selected by any activity on its parent item?
   * @type {boolean}
   */
  get isOnActivity() {
    return !!this.item
      && (this.item.system.activities?.contents ?? []).some(a => a.effects?.some(e => e._id === this.parent._id));
  }

  /* -------------------------------------------- */

  /**
   * Is there some system logic that makes this Active Effect ineligible for application?
   * @type {boolean|void}  Returns a boolean to indicate explicit suppression status, otherwise defers to the base
   *                       ActiveEffect suppression logic.
   */
  get isSuppressed() {
    return this.#conditionSuppressed || undefined;
  }

  /* -------------------------------------------- */

  /**
   * Item within which this effect is contained, if any.
   * @type {Item5e|void}
   */
  get item() {
    return this.parent.parent instanceof Item ? this.parent.parent : undefined;
  }

  /* -------------------------------------------- */

  /**
   * Does this active effect have rider activities or effects that should be tracked on the item.
   * @type {boolean}
   */
  get trackRiders() {
    return false;
  }

  /* -------------------------------------------- */
  /*  Event Listeners and Handlers                */
  /* -------------------------------------------- */

  /**
   * Add modifications to the core ActiveEffect config.
   * @param {ActiveEffectConfig} app            The ActiveEffect config.
   * @param {HTMLElement} html                  The ActiveEffect config element.
   * @param {ApplicationRenderContext} context  The app's rendering context.
   */
  onRenderActiveEffectConfig(app, html, context) {}

  /* -------------------------------------------- */
  /*  Helpers                                     */
  /* -------------------------------------------- */

  /**
   * Apply rider operations to actor & item in-memory.
   * @param {DatabaseWriteOperation[]} operations  Database operations to apply.
   */
  applyRidersSource(operations) {
    for ( const operation of operations ) {
      const collectionName = getDocumentClass(operation.documentName)?.metadata.collection;
      if ( operation.action === "create" ) {
        if ( !operation.parent ) throw new Error("In-memory rider updates cannot create world documents.");
        operation.data.forEach(d => d._id ??= foundry.utils.randomID());
        operation.parent.updateSource({ [collectionName]: operation.data });
      } else if ( operation.action === "update" ) {
        const collection = operation.parent ? operation.parent[collectionName] : game[collectionName];
        for ( const updateData of operation.updates ) {
          const { _id, ...update } = updateData;
          collection.get(_id)?.updateSource(update);
        }
      } else if ( operation.action === "delete" ) {
        throw new Error("Delete operations not permitted for in-memory rider updates.");
      }
    }
  }

  /* -------------------------------------------- */

  /**
   * Handle creating rider documents when this active effect is created.
   * @param {DatabaseOperation} [options={}]       Options passed to the create or update operation.
   * @returns {Promise<DatabaseWriteOperation[]>}  Batch entries suitable for `foundry.documents.modifyBatch`.
   */
  async collectRiders(options={}) {
    if ( !(this.parent.target instanceof Actor) ) return [];

    const riders = new Set(this.rider?.statuses ?? []);

    for ( const status of this.parent.statuses ) {
      const r = CONFIG.statusEffects[status]?.riders ?? [];
      for ( const p of r ) riders.add(p);
    }

    if ( !riders.size ) return [];

    const createRider = async id => {
      if ( this.parent.actor.effects.has(staticID(`dnd5e${id}`)) ) return;
      const effect = await ActiveEffect.implementation.fromStatusEffect(id);
      return effect.toObject();
    };

    const data = (await Promise.all(Array.from(riders).map(createRider))).filter(_ => _);
    if ( !data.length ) return [];
    return [{ action: "create", documentName: "ActiveEffect", data, parent: this.parent.actor, keepId: true }];
  }

  /* -------------------------------------------- */

  /**
   * Evaluate the effect's conditions and store the result.
   * @param {RollData} [baseData]
   */
  evaluateCondition(baseData) {
    if ( this.#conditionSuppressed !== null ) return;
    baseData ??= this.parent.target?.getRollData() ?? {};
    this.#conditionSuppressed = this.conditions?.check(this.parent.getReplacementData(baseData)) === false;
  }

  /* -------------------------------------------- */

  /**
   * Prepare the context for individual changes to display on actor, item, or active effect sheets.
   * @param {object} change     Change to prepare.
   * @param {object} [options]  Options forwarded to getHumanReadableAttributeLabel.
   * @returns {object}          An object of chat data to render.
   */
  async getSheetChangeContext(change, options) {
    options ??= { actor: this.actor, prefixItemName: false };
    if ( CONFIG.ActiveEffect.changeTypes[change.type]?.keyOptions ) {
      const name = CONFIG.ActiveEffect.changeTypes[change.type].keyOptions.find(k => k.value === change.key)?.label;
      return { name: name ? _loc(name) : change.key };
    }
    return { name: getHumanReadableAttributeLabel(change.key, options) };
  }

  /* -------------------------------------------- */

  /**
   * Prepare type-specific data for the Active Effect config sheet.
   * @param {ApplicationRenderContext} context  Sheet context data.
   * @returns {Promise<void>}
   */
  async getSheetData(context) {}
}
