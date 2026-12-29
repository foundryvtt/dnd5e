import Proficiency from "../../../documents/actor/proficiency.mjs";
import AppliedRules from "../../../documents/applied-rules.mjs";
import { simplifyBonus } from "../../../utils.mjs";
import ActorDataModel from "../../abstract/actor-data-model.mjs";
import AdvantageModeField from "../../fields/advantage-mode-field.mjs";
import MappingField from "../../fields/mapping-field.mjs";
import CurrencyTemplate from "../../shared/currency.mjs";
import RollConfigField from "../../shared/roll-config-field.mjs";

const { NumberField, SchemaField } = foundry.data.fields;

/**
 * @import { ActorRollData } from "../../../documents/_types.mjs";
 * @import { CurrencyTemplateData } from "../../shared/_types.mjs";
 * @import { CommonTemplateData } from "./_types.mjs";
 */

/**
 * A template for all actors that share the common template.
 * @extends {ActorDataModel<CurrencyTemplate & CommonTemplateData>}
 * @mixes CurrencyTemplate
 * @mixes CommonTemplateData
 */
export default class CommonTemplate extends ActorDataModel.mixin(CurrencyTemplate) {

  /* -------------------------------------------- */
  /*  Model Configuration                         */
  /* -------------------------------------------- */

  /** @inheritDoc */
  static defineSchema() {
    return this.mergeSchema(super.defineSchema(), {
      abilities: new MappingField(new SchemaField({
        value: new NumberField({
          required: true, integer: true, min: 0, label: "DND5E.AbilityScore",
          labelFormatter: "DND5E.ABILITY.Formatter.Score"
        }),
        proficient: new NumberField({
          required: true, integer: true, min: 0, max: 1, initial: 0, label: "DND5E.ProficiencyLevel",
          labelFormatter: "DND5E.ABILITY.Formatter.Save.Proficiency"
        }),
        max: new NumberField({
          required: true, integer: true, nullable: true, min: 0, initial: null, label: "DND5E.AbilityScoreMax",
          labelFormatter: "DND5E.ABILITY.Formatter.Maximum"
        }),
        bonuses: new SchemaField({}, { label: "DND5E.AbilityBonuses", persisted: false }),
        attack: new RollConfigField({
          ability: false,
          value: new NumberField({ integer: true, persisted: false })
        }, {
          labelPrefix: "DND5E.ABILITY.FIELDS.abilities.element.attack.roll.",
          labelFormatterPrefix: "DND5E.ABILITY.Formatter.Attack."
        }),
        check: new RollConfigField({
          ability: false,
          value: new NumberField({ integer: true, persisted: false })
        }, {
          labelPrefix: "DND5E.ABILITY.FIELDS.abilities.element.check.roll.",
          labelFormatterPrefix: "DND5E.ABILITY.Formatter.Check."
        }),
        save: new RollConfigField({
          ability: false,
          value: new NumberField({ integer: true, persisted: false })
        }, {
          labelPrefix: "DND5E.ABILITY.FIELDS.abilities.element.save.roll.",
          labelFormatterPrefix: "DND5E.ABILITY.Formatter.Save."
        })
      }), {
        initialKeys: CONFIG.DND5E.abilities, initialValue: this._initialAbilityValue.bind(this),
        initialKeysOnly: true, label: "DND5E.Abilities", entryLabel: key => CONFIG.DND5E.abilities[key]?.label
      }),
      conditions: new MappingField(new NumberField({ integer: true, min: 1 }), { persisted: false })
    });
  }

  /* -------------------------------------------- */

  /**
   * Migrated paths for various bonuses.
   * @type {Array}
   */
  static #BONUS_FIELD_PATHS = [
    ["attributes.concentration.bonuses.save", "attributes.concentration.roll.bonus"],
    ["attributes.death.bonuses.save", "attributes.death.roll.bonus"],
    ["attributes.init.bonus", "attributes.init.roll.bonus"],
    ["bonuses.mwak.attack", "rolls.attack.mwak.bonus"],
    ["bonuses.mwak.damage", "rolls.damage.mwak.bonus"],
    ["bonuses.rwak.attack", "rolls.attack.rwak.bonus"],
    ["bonuses.rwak.damage", "rolls.damage.rwak.bonus"],
    ["bonuses.msak.attack", "rolls.attack.msak.bonus"],
    ["bonuses.msak.damage", "rolls.damage.msak.bonus"],
    ["bonuses.rsak.attack", "rolls.attack.rsak.bonus"],
    ["bonuses.rsak.damage", "rolls.damage.rsak.bonus"],
    ["bonuses.abilities.check", "rolls.ability.check.bonus"],
    ["bonuses.abilities.save", "rolls.ability.save.bonus"],
    ["bonuses.abilities.skill", "rolls.ability.skill.bonus"]
  ];

  /* -------------------------------------------- */

  /**
   * Migrated paths for abilities.
   * @type {Array}
   */
  static #ABILITY_BONUS_FIELD_PATHS = [
    ["bonuses.check", "check.roll.bonus"],
    ["bonuses.save", "save.roll.bonus"]
  ];

  /* -------------------------------------------- */

  /**
   * Migrated paths for skills & tools.
   * @type {Array}
   */
  static #SKILL_TOOL_BONUS_FIELD_PATHS = [
    ["bonuses.check", "roll.bonus"]
  ];

  /* -------------------------------------------- */

  /**
   * Moved paths for prepared ability data.
   * @type {Array}
   */
  static #ABILITY_ROLL_FIELD_PATHS = [
    ["checkBonus", "check.bonus"],
    ["checkProf", "check.prof"],
    ["saveBonus", "save.bonus"],
    ["saveProf", "save.prof"]
  ];

  /* -------------------------------------------- */

  /**
   * Populate the proper initial value for abilities.
   * @param {string} key       Key for which the initial data will be created.
   * @param {object} initial   The initial skill object created by SkillData.
   * @param {object} existing  Any existing mapping data.
   * @returns {object}         Initial ability object.
   * @private
   */
  static _initialAbilityValue(key, initial, existing) {
    const config = CONFIG.DND5E.abilities[key];
    if ( config ) {
      let defaultValue = config.defaults?.[this._systemType] ?? initial.value;
      if ( typeof defaultValue === "string" ) defaultValue = existing?.[defaultValue]?.value ?? initial.value;
      initial.value = defaultValue;
    }
    return initial;
  }

  /* -------------------------------------------- */
  /*  Data Migration                              */
  /* -------------------------------------------- */

  /** @inheritDoc */
  static _migrateData(source) {
    super._migrateData(source);
    CommonTemplate.#migrateACData(source);
    CommonTemplate.#migrateBonusData(source);
    CommonTemplate.#migrateMovementData(source);
    return source;
  }

  /* -------------------------------------------- */

  /**
   * Migrate the actor ac.value to new ac.flat override field.
   * @param {object} source  The candidate source data from which the model will be constructed.
   */
  static #migrateACData(source) {
    if ( !source.attributes?.ac ) return;
    const ac = source.attributes.ac;

    // If the actor has a numeric ac.value, then their AC has not been migrated to the auto-calculation schema yet.
    if ( Number.isNumeric(ac.value) ) {
      ac.flat = parseInt(ac.value);
      ac.calc = this._systemType === "npc" ? "natural" : "flat";
      return;
    }

    // Migrate ac.base in custom formulas to ac.armor
    if ( (typeof ac.formula === "string") && ac.formula.includes("@attributes.ac.base") ) {
      ac.formula = ac.formula.replaceAll("@attributes.ac.base", "@attributes.ac.armor");
    }
  }

  /* -------------------------------------------- */

  /**
   * Migrate roll bonus data from `bonuses` to `roll` as well as various other bonuses into roll fields.
   * @param {object} source       The candidate source data from which the model will be constructed.
   * @param {string[][]} [paths]  Field re-mappings.
   */
  static #migrateBonusData(source, paths) {
    for ( const [original, updated] of paths ?? CommonTemplate.#BONUS_FIELD_PATHS ) {
      if ( foundry.utils.hasProperty(source, updated) ) continue;
      const value = foundry.utils.getProperty(source, original);
      if ( !value ) continue;
      foundry.utils.setProperty(source, updated, value);
    }
    if ( paths ) return;
    for ( const value of foundry.utils.objectValues(source.abilities ?? {}) ) {
      CommonTemplate.#migrateBonusData(value, CommonTemplate.#ABILITY_BONUS_FIELD_PATHS);
    }
    for ( const value of foundry.utils.objectValues(source.skills ?? {}) ) {
      CommonTemplate.#migrateBonusData(value, CommonTemplate.#SKILL_TOOL_BONUS_FIELD_PATHS);
    }
    for ( const value of foundry.utils.objectValues(source.tools ?? {}) ) {
      CommonTemplate.#migrateBonusData(value, CommonTemplate.#SKILL_TOOL_BONUS_FIELD_PATHS);
    }
  }

  /* -------------------------------------------- */

  /**
   * Migrate the actor speed string to movement object.
   * @param {object} source  The candidate source data from which the model will be constructed.
   */
  static #migrateMovementData(source) {
    const original = source.attributes?.speed?.value ?? source.attributes?.speed;
    if ( (typeof original !== "string") || (source.attributes.movement?.walk !== undefined)
      || (source.attributes.movement?.speeds?.walk !== undefined) ) return;
    source.attributes.movement ??= {};
    source.attributes.movement.speeds ??= {};
    const s = original.split(" ");
    if ( s.length > 0 ) source.attributes.movement.speeds.walk = Number.isNumeric(s[0]) ? parseInt(s[0]) : 0;
  }

  /* -------------------------------------------- */
  /*  Data Shims                                  */
  /* -------------------------------------------- */

  /**
   * Apply shims for the old bonus locations.
   * @param {object} [data]       Base data model to shim.
   * @param {string[][]} [paths]  Field re-mappings.
   * @param {string} [prefix]     Path prefix for the deprecation warnings.
   */
  shimBonusData(data=this, paths=null, prefix="") {
    for ( const [original, updated] of paths ?? CommonTemplate.#BONUS_FIELD_PATHS ) {
      const parts = original.split(".");
      const key = parts.pop();
      const objectPath = parts.join(".");
      const container = foundry.utils.getProperty(data, objectPath);
      if ( !container ) continue;
      Object.defineProperty(container, key, {
        get: () => {
          foundry.utils.logCompatibilityWarning(`${prefix}${original} has moved to "${prefix}${updated}".`, {
            since: "DnD5e 6.0", until: "DnD5e 7.0", once: true
          });
          return foundry.utils.getProperty(data, updated) ?? "";
        }
      });
    }
    if ( paths ) return;
    for ( const [key, value] of foundry.utils.objectEntries(this.abilities ?? {}) ) {
      this.shimBonusData(value, CommonTemplate.#ABILITY_BONUS_FIELD_PATHS, `abilities.${key}.`);
    }
    for ( const [key, value] of foundry.utils.objectEntries(this.skills ?? {}) ) {
      this.shimBonusData(value, CommonTemplate.#SKILL_TOOL_BONUS_FIELD_PATHS, `skills.${key}.`);
    }
    for ( const [key, value] of foundry.utils.objectEntries(this.tools ?? {}) ) {
      this.shimBonusData(value, CommonTemplate.#SKILL_TOOL_BONUS_FIELD_PATHS, `tools.${key}.`);
    }
  }

  /* -------------------------------------------- */

  /**
   * Apply shims for prepared ability data that has moved.
   * @param {AbilityData} ability  Prepared ability data to shim.
   * @param {string} id            Key of the ability being shimmed.
   */
  static shimAbilityData(ability, id) {
    for ( const [original, updated] of CommonTemplate.#ABILITY_ROLL_FIELD_PATHS ) {
      Object.defineProperty(ability, original, {
        get() {
          foundry.utils.logCompatibilityWarning(
            `abilities.${id}.${original} has moved to "abilities.${id}.${updated}".`,
            { since: "DnD5e 6.0", until: "DnD5e 6.2", once: true }
          );
          return foundry.utils.getProperty(this, updated);
        },
        configurable: true,
        enumerable: false
      });
    }

    Object.defineProperty(ability.attack, "toString", {
      value() {
        foundry.utils.logCompatibilityWarning(
          `abilities.${id}.attack has moved to "abilities.${id}.attack.value".`,
          { since: "DnD5e 6.0", until: "DnD5e 6.2", once: true }
        );
        return String(this.value);
      },
      configurable: true
    });
  }

  /* -------------------------------------------- */
  /*  Data Preparation                            */
  /* -------------------------------------------- */

  /**
   * Set the validity of each ability score.
   */
  prepareBaseAbilities() {
    foundry.utils.objectValues(this.abilities).forEach(a => a.valid = a.value !== null);
  }

  /* -------------------------------------------- */

  /**
   * Prepare modifiers and other values for abilities.
   * @param {object} [options={}]
   * @param {ActorRollData} [options.rollData={}]  Roll data used to calculate bonuses.
   * @param {object} [options.originalSaves]       Original ability data for transformed actors.
   */
  prepareAbilities({ rollData={}, originalSaves }={}) {
    for ( const abl of foundry.utils.objectValues(this.abilities) ) {
      if ( !abl.valid ) abl.value = null;
      abl.mod = abl.valid ? Math.floor((abl.value - 10) / 2) : 0;
    }

    const flags = this.parent.flags.dnd5e ?? {};
    const { prof=0, ac } = this.attributes ?? {};
    const checkBonus = simplifyBonus(this.rolls?.ability?.check?.bonus, rollData);
    const saveBonus = simplifyBonus(this.rolls?.ability?.save?.bonus, rollData);
    const dcBonus = simplifyBonus(this.bonuses?.spell?.dc, rollData);
    const attackBonus = simplifyBonus(this.rolls?.attack?.bonus, rollData);
    const rollReduction = this.parent.conditionRollReduction;

    // Adjust attack rolling mode
    if ( this.parent.hasConditionEffect("attackDisadvantage") && this.rolls?.attack ) {
      AdvantageModeField.setMode(this, "rolls.attack.mode", -1);
    }

    for ( const [id, abl] of foundry.utils.objectEntries(this.abilities) ) {
      if ( flags.diamondSoul ) abl.proficient = 1;  // Diamond Soul is proficient in all saves
      abl.proficient = Math.max(abl.proficient, this.rolls?.ability?.save?.proficiency ?? -Infinity);
      const originalAbility = originalSaves?.[id];
      if ( originalAbility?.proficient ) {
        abl.merged = true;
        abl.proficient = originalAbility?.proficient;
      }

      const calculatedProf = this.calculateAbilityCheckProficiency(0, id);
      abl.check.prof = originalAbility?.check?.prof?.multiplier > calculatedProf.multiplier
        ? originalAbility.check.prof.clone() : calculatedProf;
      abl.save.prof = abl.merged ? originalAbility.save.prof.clone() : new Proficiency(prof, abl.proficient);

      rollData = { ...rollData };
      rollData.roll = { ability: id, proficient: true, type: "attack" };

      const attackBonusAbl = simplifyBonus(abl.attack?.roll?.bonus, rollData);
      const attackBonusRules = simplifyBonus(
        AppliedRules.collect("attack:bonus", this.parent).filterWith(rollData).toFormula(), rollData
      );
      abl.attack.bonus = attackBonusAbl + attackBonusRules + attackBonus;
      abl.attack.value = abl.mod + prof + abl.attack.bonus + rollReduction;

      const checkBonusAbl = simplifyBonus(abl.check?.roll?.bonus, rollData);
      rollData.roll.proficient = abl.check.prof.multiplier >= 1;
      rollData.roll.type = "ability";
      const checkBonusRules = simplifyBonus(
        AppliedRules.collect("check:bonus", this.parent).filterWith(rollData).toFormula(), rollData
      );
      abl.check.bonus = checkBonusAbl + checkBonusRules + checkBonus;
      abl.check.value = abl.mod + abl.check.bonus + rollReduction;
      if ( Number.isNumeric(abl.check.prof.term) ) abl.check.value += abl.check.prof.flat;

      const saveBonusAbl = simplifyBonus(abl.save?.roll?.bonus, rollData);
      const cover = id === "dex" ? Math.max(ac?.cover ?? 0, this.parent.coverBonus) : 0;
      rollData.roll.proficient = abl.save.prof.multiplier >= 1;
      const saveBonusRules = simplifyBonus(
        AppliedRules.collect("save:bonus", this.parent).filterWith(rollData).toFormula(), rollData
      );
      abl.save.bonus = saveBonusAbl + saveBonusRules + saveBonus + cover;
      abl.save.value = abl.mod + abl.save.bonus + rollReduction;
      if ( Number.isNumeric(abl.save.prof.term) ) abl.save.value += abl.save.prof.flat;

      abl.dc = this.calculateAbilityDC(id, { bonus: dcBonus });
      if ( !Number.isFinite(abl.max) ) abl.max = CONFIG.DND5E.maxAbilityScore;

      // Adjust rolling mode
      const isPhysicalAbility = CONFIG.DND5E.abilities[id]?.type === "physical";
      if ( isPhysicalAbility && this.parent.hasConditionEffect("physicalAttackDisadvantage") ) {
        AdvantageModeField.setMode(this, `abilities.${id}.attack.roll.mode`, -1);
      }
      if ( this.parent.hasConditionEffect("abilityCheckDisadvantage")
        || (isPhysicalAbility && this.parent.hasConditionEffect("physicalCheckDisadvantage")) ) {
        AdvantageModeField.setMode(this, `abilities.${id}.check.roll.mode`, -1);
      }
      if ( (id === "dex") && this.parent.hasConditionEffect("dexteritySaveAdvantage") ) {
        AdvantageModeField.setMode(this, `abilities.${id}.save.roll.mode`, 1);
      }
      if ( this.parent.hasConditionEffect("abilitySaveDisadvantage")
        || (isPhysicalAbility && this.parent.hasConditionEffect("physicalSaveDisadvantage"))
        || ((id === "dex") && this.parent.hasConditionEffect("dexteritySaveDisadvantage")) ) {
        AdvantageModeField.setMode(this, `abilities.${id}.save.roll.mode`, -1);
      }

      CommonTemplate.shimAbilityData(abl, id);
    }
  }

  /* -------------------------------------------- */
  /*  Helpers                                     */
  /* -------------------------------------------- */

  /**
   * Calculate an ability DC, optionally overriding the ability modifier.
   * @param {string} ability          ID of the ability.
   * @param {object} [options={}]
   * @param {number} [options.mod]    Ability modifier to use.
   * @param {number} [options.bonus]  Pre-calculated DC bonus.
   * @returns {number|undefined}
   */
  calculateAbilityDC(ability, { mod=this.abilities[ability]?.mod, bonus }={}) {
    if ( mod == null ) return;
    if ( (bonus == null) && this.bonuses?.spell?.dc ) {
      bonus = simplifyBonus(this.bonuses.spell.dc, this.parent.getRollData({ deterministic: true }));
    }
    return 8 + mod + (this.attributes?.prof ?? 0) + (bonus ?? 0);
  }

  /* -------------------------------------------- */

  /**
   * Create the proficiency object for an ability, skill, or tool, taking remarkable athlete and Jack of All Trades
   * into account.
   * @param {number} multiplier       Multiplier stored on the actor.
   * @param {string} ability          Ability associated with this proficiency.
   * @param {object} [options={}]
   * @param {string} [options.skill]  Skill associated with this proficiency.
   * @param {string} [options.tool]   Tool associated with this proficiency.
   * @returns {Proficiency}
   */
  calculateAbilityCheckProficiency(multiplier, ability, options={}) {
    let roundDown = true;
    multiplier = Math.max(multiplier, this.rolls?.ability?.check?.proficiency ?? -Infinity);
    if ( options.skill ) multiplier = Math.max(multiplier, this.rolls?.ability?.skill?.proficiency ?? -Infinity);
    if ( (multiplier < 1) && ((dnd5e.settings.rulesVersion === "legacy") || options.skill) ) {
      if ( this.parent._isRemarkableAthlete(ability) ) {
        multiplier = .5;
        roundDown = false;
      }
      else if ( this.parent.flags.dnd5e?.jackOfAllTrades ) multiplier = .5;
    }
    return new Proficiency(this.attributes.prof, multiplier, roundDown);
  }

  /* -------------------------------------------- */

  /**
   * Calculate proficiency, applying specific logic for tools.
   * @param {number} multiplier       Multiplier stored on the actor.
   * @param {string} ability          Ability associated with this proficiency.
   * @param {object} [options={}]
   * @param {string} [options.skill]  Skill associated with this proficiency.
   * @param {string} [options.tool]   Tool associated with this proficiency.
   * @returns {Proficiency}
   */
  calculateToolProficiency(multiplier, ability, options={}) {
    multiplier = Math.max(multiplier, this.rolls?.ability?.tool?.proficiency ?? -Infinity);
    if ( (multiplier === 1) && this.parent.flags.dnd5e?.toolExpertise ) {
      return new Proficiency(this.attributes.prof, 2, true);
    }
    return this.calculateAbilityCheckProficiency(multiplier, ability, options);
  }

  /* -------------------------------------------- */

  /**
   * Calculate proficiency for a given actor using either a skill, a tool, or both.
   * @param {Actor5e} actor           The actor.
   * @param {string} abilityId        The ability used with the check.
   * @param {object} [options]
   * @param {string} [options.skill]  The skill.
   * @param {string} [options.tool]   The tool.
   * @returns {Proficiency|null}
   */
  static calculateSkillToolProficiency(actor, abilityId, options={}) {
    if ( !actor ) return null;
    const skill = actor.system.skills?.[options.skill];
    const tool = actor.system.tools?.[options.tool];
    const multiplier = Math.max(skill?.effectValue ?? 0, tool?.effectValue ?? 0);
    const calc = options.tool ? actor.system.calculateToolProficiency : actor.system.calculateAbilityCheckProficiency;
    return calc.call(actor.system, multiplier, abilityId, options);
  }
}
