import ApplyActiveEffect5eRegionBehaviorType from "./apply-active-effect.mjs";
import BaseActivityBehavior from "./base-activity-behavior.mjs";

/**
 * The data model for a region behavior that represents an area of antimagic.
 */
export default class AntimagicRegionBehaviorType extends ApplyActiveEffect5eRegionBehaviorType {

  /** @override */
  static defineSchema() {
    return {};
  }

  /* -------------------------------------------- */
  /*  Methods                                     */
  /* -------------------------------------------- */

  /** @override */
  static events = {
    ...super.events,
    [CONST.REGION_EVENTS.TOKEN_EXIT](event) {
      const { token } = event.data;
      if ( !token.actorLink && !token.parent.tokens.has(token.id) ) return;

      // Ending a reciprocal overlap can suppress the former source without changing its effects.
      const source = event.region.attachment.token;
      if ( source && (source !== token) ) source._syncAntimagic();
      return ApplyActiveEffect5eRegionBehaviorType.events[event.name].call(this, event);
    }
  };

  /* -------------------------------------------- */

  /** @override */
  _evaluateConditions(token) {
    return true;
  }

  /* -------------------------------------------- */

  /** @override */
  async _getEffectsToCreate(actor, effects) {
    const effect = await ActiveEffect.implementation.fromStatusEffect("antimagic");
    effect.updateSource({ origin: this.behavior.uuid });
    return [effect];
  }
}

/* -------------------------------------------- */

/**
 * Data model representing the antimagic activity behavior configuration.
 */
export class AntimagicActivityBehavior extends BaseActivityBehavior {

  /** @override */
  static defineSchema() {
    return {};
  }

  /* -------------------------------------------- */
  /*  Methods                                     */
  /* -------------------------------------------- */

  /** @override */
  createBehaviorData(activity, options={}) {
    return {
      type: "dnd5e.antimagic"
    };
  }
}
