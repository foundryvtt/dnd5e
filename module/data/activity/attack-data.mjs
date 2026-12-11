import simplifyRollFormula from "../../dice/simplify-roll-formula.mjs";
import { convertLength, formatLength, formatNumber, simplifyBonus } from "../../utils.mjs";
import FormulaField from "../fields/formula-field.mjs";
import D20RollModificationField from "../shared/d20-roll-modification-field.mjs";
import DamageField from "../shared/damage-field.mjs";
import BaseActivityData from "./base-activity.mjs";

const { ArrayField, BooleanField, NumberField, SchemaField, SetField, StringField } = foundry.data.fields;

/**
 * @import { AttackActivityData } from "./_types.mjs";
 */

/**
 * Data model for an attack activity.
 * @extends {BaseActivityData<AttackActivityData>}
 * @mixes AttackActivityData
 */
export default class BaseAttackActivityData extends BaseActivityData {
  /** @inheritDoc */
  static defineSchema() {
    return {
      ...super.defineSchema(),
      attack: new SchemaField({
        ability: new StringField(),
        abilities: new SetField(new StringField(), { persisted: false }),
        bonus: new FormulaField(),
        critical: new SchemaField({
          threshold: new NumberField({ integer: true, positive: true })
        }),
        flat: new BooleanField(),
        type: new SchemaField({
          value: new StringField(),
          classification: new StringField()
        })
      }),
      damage: new SchemaField({
        critical: new SchemaField({
          bonus: new FormulaField()
        }),
        includeBase: new BooleanField({ initial: true }),
        parts: new ArrayField(new DamageField())
      })
    };
  }

  /* -------------------------------------------- */
  /*  Properties                                  */
  /* -------------------------------------------- */

  /** @override */
  get ability() {
    if ( this.attack.ability === "none" ) return null;

    if ( !this.attack.abilities?.size ) return null;
    if ( this.attack.abilities?.size === 1 ) return this.attack.abilities.first();
    const abilities = this.actor?.system.abilities ?? {};
    return this.attack.abilities.reduce((largest, ability) =>
      (abilities[ability]?.mod ?? -Infinity) > (abilities[largest]?.mod ?? -Infinity) ? ability : largest,
    this.attack.abilities.first());
  }

  /* -------------------------------------------- */

  /** @override */
  get actionType() {
    const type = this.attack.type;
    return `${type.value === "ranged" ? "r" : "m"}${type.classification === "spell" ? "sak" : "wak"}`;
  }

  /* -------------------------------------------- */

  /** @inheritDoc */
  get activationLabels() {
    const labels = super.activationLabels;
    if ( labels && (this.item.type === "weapon") && !this.range.override ) {
      labels.range = this.item.labels?.range ? this.item.labels.range : null;
      if ( this.item.labels?.reach ) labels.reach = this.item.labels.reach;
    }
    return labels;
  }

  /* -------------------------------------------- */

  /** @inheritDoc */
  getUsageData() {
    const usage = super.getUsageData();
    if ( (this.item.type === "weapon") && !this.range.override ) usage.range = this.item.system.range;
    return usage;
  }

  /* -------------------------------------------- */

  /**
   * Abilities that could potentially be used with this attack. Unless a specific ability is specified then
   * whichever ability has the highest modifier will be selected when making an attack.
   * @type {Set<string>}
   */
  get availableAbilities() {
    // Defer to item if available and matching attack classification
    if ( this.item.system.availableAbilities && (this.item.type === this.attack.type.classification) ) {
      return this.item.system.availableAbilities;
    }

    // Natural weapons also defer to the item if using any classification other than spell.
    if ( this.item.system.availableAbilities && (this.item.system.type?.value === "natural")
      && (this.attack.type.classification !== "spell") ) {
      return this.item.system.availableAbilities;
    }

    // Spell attack not associated with a single class, use highest spellcasting ability on actor
    if ( this.attack.type.classification === "spell" ) return new Set(
      this.actor?.system.attributes?.spellcasting
        ? [this.actor.system.attributes.spellcasting]
        : Object.values(this.actor?.spellcastingClasses ?? {}).map(c => c.spellcasting.ability)
    );

    // Weapon & unarmed attacks uses melee or ranged ability depending on type, or both if actor is an NPC
    const melee = CONFIG.DND5E.defaultAbilities.meleeAttack;
    const ranged = CONFIG.DND5E.defaultAbilities.rangedAttack;
    return new Set([this.attack.type.value === "melee" ? melee : ranged]);
  }

  /* -------------------------------------------- */

  /**
   * Critical threshold for attacks with this activity.
   * @type {number}
   */
  get criticalThreshold() {
    let ammoThreshold;
    // TODO: Fetch threshold from ammo
    const threshold = Math.min(
      this.attack.critical.threshold ?? Infinity,
      this.item.system.criticalThreshold ?? Infinity,
      ammoThreshold ?? Infinity
    );
    return threshold < Infinity ? threshold : 20;
  }

  /* -------------------------------------------- */

  /**
   * Potential attack types when attacking with this activity.
   * @type {Set<string>}
   */
  get validAttackTypes() {
    const sourceType = this._source.attack.type.value;
    if ( sourceType ) return new Set([sourceType]);
    return this.item.system.validAttackTypes ?? new Set();
  }

  /* -------------------------------------------- */
  /*  Data Migration                              */
  /* -------------------------------------------- */

  /** @override */
  static transformTypeData(source, activityData, options) {
    // For weapons and ammunition, separate the first part from the rest to be used as the base damage and keep the rest
    let damageParts = source.system.damage?.parts ?? [];
    const itemType = foundry.data.operators.DataFieldOperator.get(source.type);
    const hasBase = (itemType === "weapon")
      || ((itemType === "consumable") && (source.system?.type?.value === "ammo"));
    if ( hasBase && damageParts.length && !source.system.damage?.base ) {
      const [base, ...rest] = damageParts;
      source.system.damage.parts = [base];
      damageParts = rest;
    }

    return foundry.utils.mergeObject(activityData, {
      attack: {
        ability: source.system.ability ?? "",
        bonus: source.system.attack?.bonus ?? "",
        critical: {
          threshold: source.system.critical?.threshold
        },
        flat: source.system.attack?.flat ?? false,
        type: {
          value: source.system.actionType.startsWith("m") ? "melee" : "ranged",
          classification: source.system.actionType.endsWith("wak") ? "weapon" : "spell"
        }
      },
      damage: {
        critical: {
          bonus: source.system.critical?.damage
        },
        includeBase: true,
        parts: damageParts.map(part => this.transformDamagePartData(source, part)) ?? []
      }
    });
  }

  /* -------------------------------------------- */
  /*  Data Preparation                            */
  /* -------------------------------------------- */

  /** @inheritDoc */
  prepareData() {
    super.prepareData();
    this.attack.type.value ||= this.item.system.attackType ?? "melee";
    this.attack.type.classification ||= this.item.system.attackClassification ?? "weapon";
  }

  /* -------------------------------------------- */

  /** @inheritDoc */
  prepareFinalData(rollData) {
    if ( this.attack.ability in CONFIG.DND5E.abilities ) this.attack.abilities.add(this.attack.ability);
    else if ( (this.attack.ability === "spellcasting") && this.spellcastingAbility ) {
      this.attack.abilities.add(this.spellcastingAbility);
    } else if ( !this.attack.ability ) {
      for ( const ability of this.availableAbilities ) this.attack.abilities.add(ability);
    }

    if ( this.damage.includeBase && this.item.system.offersBaseDamage && this.item.system.damage.base.formula ) {
      const basePart = this.item.system.damage.base.clone(this.item.system.damage.base.toObject(false));
      basePart.base = true;
      basePart.locked = true;
      this.damage.parts.unshift(basePart);
    }

    rollData ??= this.getRollData({ deterministic: true });
    super.prepareFinalData(rollData);
    this.prepareDamageLabel(rollData);

    const { data, parts } = this.getAttackData();
    const roll = Roll.create(parts.join("+"), data);
    this.labels.modifier = simplifyRollFormula(roll.formula, { deterministic: true }).replaceAll(" ", "") || "0";
    const formula = simplifyRollFormula(roll.formula).trim() || "0";
    this.labels.toHit = !/^[+-]/.test(formula) ? `+${formula}` : formula;
  }

  /* -------------------------------------------- */
  /*  Helpers                                     */
  /* -------------------------------------------- */

  /**
   * The game term label for this attack.
   * @param {string} [attackMode]  The mode the attack was made with.
   * @returns {string[]}
   */
  getActionLabel(attackMode) {
    let attackModeLabel;
    if ( attackMode ) {
      const key = attackMode.split("-").map(s => s.capitalize()).join("");
      attackModeLabel = _loc(`DND5E.ATTACK.Mode.${key}`);
    }
    const actionType = this.getActionType(attackMode);
    let actionTypeLabel = _loc(`DND5E.Action${actionType.toUpperCase()}`);
    const isLegacy = dnd5e.settings.rulesVersion === "legacy";
    const isUnarmed = this.attack.type.classification === "unarmed";
    if ( isUnarmed ) attackModeLabel = _loc("DND5E.ATTACK.Classification.Unarmed");
    const isSpell = (actionType === "rsak") || (actionType === "msak");
    if ( isLegacy || isSpell ) return [actionTypeLabel, attackModeLabel].filter(_ => _);
    actionTypeLabel = _loc(`DND5E.ATTACK.Attack.${actionType}`);
    if ( isUnarmed ) return [actionTypeLabel, attackModeLabel].filter(_ => _);
    const weaponType = CONFIG.DND5E.weaponTypeMap[this.item.system.type?.value];
    const weaponTypeLabel = weaponType
      ? _loc(`DND5E.ATTACK.Weapon.${weaponType.capitalize()}`)
      : CONFIG.DND5E.weaponTypes[this.item.system.type?.value];
    return [actionTypeLabel, weaponTypeLabel, attackModeLabel].filter(_ => _);
  }

  /* -------------------------------------------- */

  /**
   * Get the roll parts used to create the attack roll.
   * @param {object} [config={}]
   * @param {string} [config.ability]
   * @param {string} [config.ammunition]
   * @param {string} [config.attackMode]
   * @param {string} [config.situational]
   * @param {boolean} [config.labelBonuses=false]  Include source labels for the attack roll.
   * @returns {{ data: object, parts: string[], attribution?: object }}
   */
  getAttackData({ ability, ammunition, attackMode, situational, labelBonuses=false }={}) {
    const rollData = this.getRollData({ roll: { ability, attackMode } });
    if ( this.attack.flat ) {
      const config = CONFIG.Dice.BasicRoll.constructParts({ toHit: this.attack.bonus }, rollData);
      if ( labelBonuses ) config.attribution = { bonuses: [{ formula: "@toHit", label: _loc("DND5E.ToHit") }] };
      return config;
    }

    const weapon = this.item.system;
    const ammoItem = this.actor?.items.get(ammunition);
    const ammo = ammoItem?.system;
    const { bonus, bonusSources } = this.actor ? D20RollModificationField.combineFields(this.actor.system, [
      `abilities.${rollData.roll.ability}.attack.roll`,
      "rolls.attack", `rolls.attack.${this.getActionType(attackMode)}`
    ], { rules: { category: "attack", actor: this.actor, item: this.item, rollData }, labelBonuses }) : {};
    const { parts, data } = CONFIG.Dice.BasicRoll.constructParts({
      mod: rollData.roll.ability ? rollData.mod : null,
      prof: weapon.prof?.term,
      bonus: this.attack.bonus,
      weaponMagic: weapon.magicAvailable ? weapon.magicalBonus : null,
      ammoMagic: ammo?.magicAvailable ? ammo.magicalBonus : null,
      ruleBonus: bonus,
      situational
    }, rollData);

    // Add exhaustion reduction
    this.actor?.addConditionRollReduction(parts, data);

    const config = { data, parts };
    if ( labelBonuses ) {
      const abilityConfig = CONFIG.DND5E.abilities[rollData.roll.ability];
      config.attribution = {
        ruleBonuses: bonusSources,
        bonuses: [
          { formula: "@mod", label: abilityConfig
            ? _loc("DND5E.ROLL.AbilityModifier", { ability: _loc(abilityConfig.label) })
            : _loc("DND5E.AbilityModifier") },
          { formula: "@prof", label: _loc("DND5E.ProficiencyBonus") },
          { formula: "@bonus", label: _loc("DND5E.ItemAttackBonus") },
          { formula: "@weaponMagic", label: _loc("DND5E.MagicalBonus") },
          { formula: "@ammoMagic", label: ammoItem?.name }
        ]
      };
    }
    return config;
  }

  /* -------------------------------------------- */

  /** @inheritDoc */
  getDamageConfig(config={}, options={}) {
    // Copy properties from selected ammunition
    const ammo = config.ammunition?.system;
    if ( ammo ) {
      const properties = Array.from(ammo.properties).filter(p => CONFIG.DND5E.itemProperties[p]?.isPhysical);
      if ( this.item.system.properties?.has("mgc") && !properties.includes("mgc") ) properties.push("mgc");
      config.properties ??= [];
      for ( const property of properties ) {
        if ( !config.properties.includes(property) ) config.properties.push(property);
      }
    }

    const rollConfig = super.getDamageConfig(config, options);

    if ( this.damage.critical.bonus && rollConfig.rolls[0] && !rollConfig.rolls[0].options?.critical?.bonusDamage ) {
      foundry.utils.setProperty(rollConfig.rolls[0], "options.critical.bonusDamage", this.damage.critical.bonus);
    }

    return rollConfig;
  }

  /* -------------------------------------------- */

  /** @inheritDoc */
  _getDamageParts(config={}) {
    const ammo = config.ammunition?.system;
    const parts = super._getDamageParts(config);
    if ( !ammo?.damage.base.formula ) return parts;

    const basePartIndex = parts.findIndex(i => i.base);
    const damage = ammo.damage.base.clone(ammo.damage.base);

    // If mode is "replace" and base part is present, replace the base part
    if ( ammo.damage.replace & (basePartIndex !== -1) ) {
      damage.base = true;
      parts.splice(basePartIndex, 1, damage);
    }

    // Otherwise stick the ammo damage after base part (or as first part)
    else {
      damage.ammo = true;
      parts.splice(basePartIndex + 1, 0, damage);
    }

    return parts;
  }

  /* -------------------------------------------- */

  /**
   * Create a label based on this activity's settings and, if contained in a weapon, additional details from the weapon.
   * @returns {string}
   */
  getRangeLabel() {
    if ( this.item.type !== "weapon" ) return this.labels?.range ?? "";

    const parts = [];

    // Add reach for melee weapons, unless the activity is explicitly specified as a ranged attack
    if ( this.validAttackTypes.has("melee") ) {
      let { reach, units } = this.item.system.range;
      if ( !reach ) reach = convertLength(5, "ft", { to: units, legacy: false }).value;
      parts.push(_loc("DND5E.RANGE.Formatted.Reach", {
        reach: formatLength(reach, units, { strict: false })
      }));
    }

    // Add range for ranged or thrown weapons, unless the activity is explicitly specified as melee
    if ( this.validAttackTypes.has("ranged") ) {
      let range;
      if ( this.range.override ) range = `${this.range.value} ${this.range.units ?? ""}`;
      else {
        const { value, long, units } = this.item.system.range;
        range = !long || (long === value) ? formatLength(value, units)
          : `${formatNumber(value)}/${formatLength(long, units)}`;
      }
      if ( range ) parts.push(_loc("DND5E.RANGE.Formatted.Range", { range }));
    }

    return game.i18n.getListFormatter({ type: "disjunction" }).format(parts.filter(_ => _));
  }

  /* -------------------------------------------- */

  /** @inheritDoc */
  getRollData(options={}) {
    const rollData = super.getRollData(options);
    if ( options.roll ) {
      const ability = options.roll.ability ?? this.ability;
      rollData.roll ??= {};
      rollData.roll.ability = ability === "none" ? null : ability;
      rollData.roll.attack ??= {};
      rollData.roll.attack.classification = this.attack.type.classification;
      rollData.roll.attack.mode = options.roll.attackMode;
      rollData.roll.attack.type = options.roll.attackMode?.includes("thrown") || (options.roll.attackMode === "ranged")
        ? "ranged" : this.attack.type.value;
      rollData.roll.type = "attack";
    }
    return rollData;
  }

  /* -------------------------------------------- */

  /** @inheritDoc */
  _processDamagePart(damage, rollConfig, rollData, index=0, options={}) {
    if ( !damage.base ) return super._processDamagePart(damage, rollConfig, rollData, index, options);

    // Swap base damage for versatile if two-handed attack is made on versatile weapon
    if ( this.item.system.isVersatile && (rollConfig.attackMode === "twoHanded") ) {
      const versatile = this.item.system.damage.versatile.clone(this.item.system.damage.versatile);
      versatile.base = true;
      versatile.denomination ||= damage.steppedDenomination();
      versatile.number ||= damage.number;
      versatile.types = damage.types;
      damage = versatile;
    }

    const roll = super._processDamagePart(damage, rollConfig, rollData, index, options);
    roll.base = true;

    if ( this.item.type === "weapon" ) {
      // Ensure `@mod` is present in damage unless it is positive and an off-hand attack or damage is a flat value
      const isDeterministic = new Roll(roll.parts[0]).isDeterministic;
      const includeMod = (!rollConfig.attackMode?.endsWith("offhand") || (roll.data.mod < 0)) && !isDeterministic
        && !((this.attack.type.classification === "spell") && (this.item.system.type.value === "natural"));
      if ( includeMod && !roll.parts.some(p => p.includes("@mod")) ) {
        const ability = CONFIG.DND5E.abilities[roll.data.roll.ability];
        const label = ability ? _loc("DND5E.ROLL.AbilityModifier", { ability: _loc(ability.label) })
          : _loc("DND5E.AbilityModifier");
        roll.options.attribution.bonuses.push({ formula: "@mod", label });
        roll.parts.push("@mod");
      }

      // Add magical bonus
      const magicalBonus = simplifyBonus(this.item.system.magicalBonus, rollData);
      if ( magicalBonus && this.item.system.magicAvailable ) {
        roll.options.attribution.bonuses.push({ formula: "@magicalBonus", label: _loc("DND5E.MagicalBonus") });
        roll.parts.push("@magicalBonus");
        roll.data.magicalBonus = magicalBonus;
      }

      // Add ammunition bonus
      const ammo = rollConfig.ammunition?.system;
      const ammoMagicalBonus = simplifyBonus(ammo?.magicalBonus, rollData);
      if ( ammo?.magicAvailable && ammoMagicalBonus ) {
        roll.options.attribution.bonuses.push({ formula: "@ammoBonus", label: rollConfig.ammunition.name });
        roll.parts.push("@ammoBonus");
        roll.data.ammoBonus = ammoMagicalBonus;
      }
    }

    const criticalBonusDice = this.actor?.getFlag("dnd5e", "meleeCriticalDamageDice") ?? 0;
    if ( (this.getActionType(rollConfig.attackMode) === "mwak") && (parseInt(criticalBonusDice) !== 0) ) {
      foundry.utils.setProperty(roll, "options.critical.bonusDice", criticalBonusDice);
    }

    return roll;
  }
}
