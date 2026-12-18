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
    [CONST.REGION_EVENTS.TOKEN_ENTER]: this.#onTokenEvent,
    [CONST.REGION_EVENTS.TOKEN_EXIT]: this.#onTokenEvent
  };

  /* -------------------------------------------- */

  /**
   * Serialize visibility changes for each token across all antimagic regions.
   * @type {WeakMap<TokenDocument5e, foundry.utils.Semaphore>}
   */
  static #visibilityQueues = new WeakMap();

  /* -------------------------------------------- */

  /**
   * Suppress magical summons in addition to applying the normal antimagic effect.
   * @param {RegionTokenEnterEvent|RegionTokenExitEvent} event
   * @this {AntimagicRegionBehaviorType}
   * @returns {Promise<void>}
   */
  static async #onTokenEvent(event) {
    const { token, movement } = event.data;

    // Deleting an unlinked token also deletes its synthetic actor and all of its effects.
    if ( !token.actorLink && !token.parent.tokens.has(token.id) ) return;

    // Older unlinked summons store their origin in the delta. A shared actor cannot identify a specific token.
    let summon = token.getFlag("dnd5e", "summon");
    if ( !summon && !token.actorLink ) summon = token.delta?.getFlag("dnd5e", "summon");
    if ( !summon && !token.getFlag("dnd5e", "antimagicSuppressed") ) return super.events[event.name].call(this, event);

    const entering = event.name === CONST.REGION_EVENTS.TOKEN_ENTER;
    let magical = summon?.magical;

    // Resolve the original activity for summons created before the magical flag was recorded.
    if ( entering && (magical === undefined) && summon?.origin && summon.activity ) {
      const item = fromUuidSync(summon.origin, { strict: false });
      magical = item?.system?.activities?.get(summon.activity)?.isMagical;
    }

    // Stop magical summons before the inherited behavior can resume their movement.
    if ( entering && magical && movement && event.user.isSelf ) token.stopMovement();
    const effects = super.events[event.name].call(this, event);
    if ( !game.user.isActiveGM || (entering && !magical) ) return effects;
    const queues = AntimagicRegionBehaviorType.#visibilityQueues;
    if ( !queues.has(token) ) queues.set(token, new foundry.utils.Semaphore());
    const visibility = queues.get(token).add(AntimagicRegionBehaviorType.#updateVisibility, token, entering);
    await Promise.all([effects, visibility]);
  }

  /* -------------------------------------------- */

  /**
   * Only reveal a token hidden by antimagic, once it is outside every active antimagic region.
   * @param {TokenDocument5e} token
   * @param {boolean} entering  Is a magical summon entering the region?
   * @returns {Promise<void>}
   */
  static async #updateVisibility(token, entering) {
    if ( token.parent.tokens.get(token.id) !== token ) return;
    const suppressed = token.getFlag("dnd5e", "antimagicSuppressed");
    if ( !suppressed && (!entering || token.hidden) ) return;
    const inside = token.regions.values().some(region =>
      region.behaviors.some(b => b.active && (b.type === "dnd5e.antimagic"))
    );
    if ( inside && !suppressed ) await token.update({ hidden: true, "flags.dnd5e.antimagicSuppressed": true });
    else if ( !inside && suppressed ) await token.update({ hidden: false });
  }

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
