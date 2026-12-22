import SaveSheet from "../../applications/activity/save-sheet.mjs";
import BaseSaveActivityData from "../../data/activity/save-data.mjs";
import { getSceneTargets } from "../../utils.mjs";
import ActivityMixin from "./mixin.mjs";

/**
 * Activity for making saving throws and rolling damage.
 */
export default class SaveActivity extends ActivityMixin(BaseSaveActivityData) {
  /* -------------------------------------------- */
  /*  Model Configuration                         */
  /* -------------------------------------------- */

  /** @inheritDoc */
  static LOCALIZATION_PREFIXES = [...super.LOCALIZATION_PREFIXES, "DND5E.SAVE"];

  /* -------------------------------------------- */

  /** @inheritDoc */
  static metadata = Object.freeze(
    foundry.utils.mergeObject(super.metadata, {
      type: "save",
      img: "systems/dnd5e/icons/svg/activity/save.svg",
      title: "DND5E.SAVE.Title.one",
      hint: "DND5E.SAVE.Hint",
      sheetClass: SaveSheet,
      targetPhase: "pre",
      usage: {
        actions: {
          rollDamage: SaveActivity.#rollDamage,
          rollSave: SaveActivity.#rollSave
        }
      }
    }, { inplace: false })
  );

  /* -------------------------------------------- */
  /*  Properties                                  */
  /* -------------------------------------------- */

  /** @override */
  get hasOutcomes() {
    return Number.isFinite(this.save.dc.value);
  }

  /* -------------------------------------------- */
  /*  Activation                                  */
  /* -------------------------------------------- */

  /** @override */
  _usageChatButtons(message) {
    const buttons = [];
    const dc = this.save.dc.value;

    for ( const abilityId of this.save.ability ) {
      const ability = abilityId === "concentration"
        ? _loc("DND5E.Concentration") : CONFIG.DND5E.abilities[abilityId]?.label ?? "";
      const promptTitle = _loc("DND5E.SavePromptTitle", { ability });
      const button = {
        action: "rollSave",
        canGroup: true,
        dataset: { dc, ability: abilityId },
        icon: "fa-solid fa-shield-heart",
        label: {
          hidden: promptTitle,
          value: dc ? _loc("DND5E.SavingThrowDC", { ability, dc }) : promptTitle
        },
        skippable: true,
        visibility: this.save.visible ? "all" : undefined
      };
      if ( this.save.visible ) button.visibility = "all";
      buttons.push(button);
    }

    if ( this.damage.parts.length ) buttons.push({
      action: "rollDamage",
      icon: "fa-solid fa-burst",
      label: { short: "DND5E.Damage", value: "DND5E.Damage" },
      skippable: true
    });
    return buttons.concat(super._usageChatButtons(message));
  }

  /* -------------------------------------------- */
  /*  Rolling                                     */
  /* -------------------------------------------- */

  /** @inheritDoc */
  async rollDamage(config={}, dialog={}, message={}) {
    message = foundry.utils.mergeObject({
      "data.system.onSave": this.damage.onSave
    }, message);
    return super.rollDamage(config, dialog, message);
  }

  /* -------------------------------------------- */
  /*  Event Listeners and Handlers                */
  /* -------------------------------------------- */

  /**
   * Handle performing a damage roll.
   * @this {SaveActivity}
   * @param {PointerEvent} event     Triggering click event.
   * @param {HTMLElement} target     The capturing HTML element which defined a [data-action].
   * @param {ChatMessage5e} message  Message associated with the activation.
   */
  static #rollDamage(event, target, message) {
    this.rollDamage({ event }, {}, { data: { system: { targets: message.system.targets } } });
  }

  /* -------------------------------------------- */

  /**
   * Handle performing a saving throw.
   * @this {SaveActivity}
   * @param {PointerEvent} event     Triggering click event.
   * @param {HTMLElement} target     The capturing HTML element which defined a [data-action].
   * @param {ChatMessage5e} message  Message associated with the activation.
   */
  static async #rollSave(event, target, message) {
    const targets = message.system?.evaluatedTargets ?? getSceneTargets();
    if ( !targets.length && game.user.character ) targets.push(game.user.character);
    if ( !targets.length ) ui.notifications.warn("DND5E.ActionWarningNoToken", { localize: true });
    const { ability, dc } = message.system.getButton(target)?.dataset ?? {};
    const abilityId = ability ?? this.save.ability.first();
    const rollMethod = abilityId === "concentration" ? "rollConcentration" : "rollSavingThrow";
    const bonus = CONFIG.Dice.BasicRoll.replaceFormulaData(this.save.bonus ?? "", this.getRollData(), { missing: 0 });
    const bonusData = CONFIG.Dice.BasicRoll.constructParts({ activityBonus: bonus });
    for ( const token of targets ) {
      const actor = token instanceof Actor ? token : token.actor;
      const speaker = ChatMessage.getSpeaker({ actor, scene: canvas.scene, token: token.document });
      const rollData = {
        event,
        activity: this,
        item: this.item,
        target: Number.isFinite(dc) ? dc : this.save.dc.value
      };
      if ( abilityId !== "concentration" ) rollData.ability = abilityId;
      if ( bonusData.parts.length ) rollData.rolls = [bonusData];
      await actor[rollMethod](rollData, {}, {
        data: { speaker, system: { ...this.messageSources, origin: message.id } }
      });
    }
  }

  /* -------------------------------------------- */
  /*  Helpers                                     */
  /* -------------------------------------------- */

  /** @inheritDoc */
  async getFavoriteData() {
    return foundry.utils.mergeObject(await super.getFavoriteData(), { save: this.save });
  }
}
