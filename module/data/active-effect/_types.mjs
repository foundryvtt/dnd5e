/**
 * @import { SharedActiveEffectSystemData } from "../abstract/_types.mjs";
 */

/**
 * @typedef {SharedActiveEffectSystemData} BaseActiveEffectSystemData
 * @property {Filter} conditions           Conditions that determine whether the whole AE will be applied.
 * @property {boolean} magical             Does this effect originate from a magical source?
 * @property {object} rider
 * @property {Set<string>} rider.statuses  Additional status effects that are separately applied when effect is applied.
 */

/* -------------------------------------------- */

/**
 * @typedef {Omit<SharedActiveEffectSystemData, "origin">} ConditionActiveEffectSystemData
 * @property {number} level  Level of the condition if condition has multiple levels.
 * @property {string} type   ID of the condition as defined in `CONFIG.DND5E.conditionTypes`.
 */

/* -------------------------------------------- */

/**
 * @typedef {SharedActiveEffectSystemData} EnchantmentActiveEffectSystemData
 * @property {boolean} magical               Does this effect originate from a magical source?
 * @property {object} rider
 * @property {Set<string>} rider.activities  Additional activities to add when enchantment is applied.
 * @property {Set<string>} rider.effects     Additional effects to add when enchantment is applied.
 * @property {Set<string>} rider.items       Additional items to add when enchantment is applied to item on actor.
 */
