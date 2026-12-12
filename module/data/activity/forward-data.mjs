import BaseActivityData from "./base-activity.mjs";

const { SchemaField, StringField } = foundry.data.fields;

/**
 * @import { ForwardActivityData } from "./_types.mjs";
 */

/**
 * Data model for a Forward activity.
 * @extends {BaseActivityData<ForwardActivityData>}
 * @mixes ForwardActivityData
 */
export default class BaseForwardActivityData extends BaseActivityData {
  /** @inheritDoc */
  static defineSchema() {
    const schema = super.defineSchema();
    delete schema.duration;
    delete schema.effects;
    delete schema.range;
    delete schema.target;
    return {
      ...schema,
      forward: new SchemaField({
        item: new StringField(),
        activity: new StringField({
          validate: value => dnd5e.utils.validators.isValidIdentifier(value),
          validationError: "must be an activity ID or identifier"
        })
      })
    };
  }

  /* -------------------------------------------- */

  /**
   * Activation labels that are inherited from the forwarded activity if not overridden.
   * @type {string[]}
   */
  static #ACTIVATION_LABELS = ["activation", "legacyActivation", "ritualActivation"];

  /* -------------------------------------------- */
  /*  Data Migration                              */
  /* -------------------------------------------- */

  /** @inheritDoc */
  static migrateData(source) {
    super.migrateData(source);
    if ( source.activity?.id && !foundry.utils.hasProperty(source, "forward.activity") ) {
      foundry.utils.setProperty(source, "forward.activity", source.activity.id);
      delete source.activity;
    }
    return source;
  }

  /* -------------------------------------------- */
  /*  Data Preparation                            */
  /* -------------------------------------------- */

  /** @inheritDoc */
  prepareFinalData(rollData) {
    const { item: itemRef, activity: activityRef } = this._source.forward;
    const item = itemRef ? this.actor?.items.get(this._remapConsumptionTarget(itemRef)) : this.item;
    const activity = activityRef ? item?.system.activities?.get(activityRef) : null;
    this.forward.item = item ?? null;
    this.forward.activity = activity ?? null;

    if ( this.actor && itemRef && !item ) {
      const message = _loc("DND5E.FORWARD.Warning.ItemNotFound", { target: itemRef });
      this.actor._preparationWarnings.push({ message, link: this.uuid, type: "warning" });
    } else if ( this.actor && activityRef && !activity ) {
      const message = _loc("DND5E.FORWARD.Warning.InvalidActivity", {
        activity: this.name,
        item: this.item.name,
        targetActivity: activityRef,
        targetItem: item.name
      });
      this.actor._preparationWarnings.push({ message, link: this.uuid, type: "warning" });
    }

    super.prepareFinalData(rollData);
    if ( this._source.activation.override || this.isRider ) return;

    const { activation } = this;
    Object.defineProperty(this, "activation", {
      get: () => this.forward.activity?.activation ?? activation,
      configurable: true,
      enumerable: true
    });
    for ( const key of BaseForwardActivityData.#ACTIVATION_LABELS ) {
      const label = this.labels[key];
      Object.defineProperty(this.labels, key, {
        get: () => this.forward.activity?.labels[key] ?? label,
        configurable: true,
        enumerable: true
      });
    }
  }
}
