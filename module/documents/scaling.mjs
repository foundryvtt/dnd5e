/**
 * @import { ScalingData } from "./_types.mjs";
 */

/**
 * Lightweight class containing scaling information for an item that is used in roll data to ensure it is available
 * in the correct format in roll formulas: `@scaling` is the scaling value, and `@scaling.increase` as the scaling
 * steps above baseline.
 */
export default class Scaling {
  /**
   * @param {ScalingData} [data]  Scaling increase and configuration data.
   */
  constructor(data={}) {
    this.#config = foundry.utils.mergeObject(
      { base: 1, increase: 0, step: 1 },
      Number.isNumeric(data) ? { increase: data } : data,
      { insertKeys: false }
    );
  }

  /* -------------------------------------------- */

  /**
   * Configuration information for the scaling.
   * @param {ScalingData}
   */
  #config;

  /* -------------------------------------------- */

  get increase() {
    return this.#config.increase;
  }

  /* -------------------------------------------- */

  /**
   * Value of the scaling starting 1.
   * @type {string}
   */
  get value() {
    return (this.increase * (this.#config.step ?? 1)) + (this.#config.base ?? 1);
  }

  /* -------------------------------------------- */

  /** @override */
  toString() {
    return this.value;
  }
}
