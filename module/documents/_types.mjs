/**
 * @import { SpellScrollValues } from "../_types.mjs";
 * @import { WeaponAttackMode } from "../dice/_types.mjs";
 */

/**
 * @typedef ActorUpdatesDescription
 * @property {object} actor       Updates applied to the actor.
 * @property {object[]} [create]  Full data for Items to create (with IDs maintained).
 * @property {string[]} [delete]  IDs of items to be deleted from the actor.
 * @property {object[]} item      Updates applied to items on the actor.
 */

/* -------------------------------------------- */

/**
 * @typedef BastionTurnResult
 * @property {string} [order]             The order that was completed, if any.
 * @property {number} [gold]              Gold generated.
 * @property {BastionTurnItem[]} [items]  Items created.
 * @property {object} updates             Updates applied to the facility.
 */

/**
 * @typedef BastionTurnItem
 * @property {boolean} claimed  Whether the Item has been claimed.
 * @property {string} uuid      The UUID of the generated Item.
 * @property {number} quantity  The quantity of items generated.
 */

/* -------------------------------------------- */

/**
 * @typedef ChatMessageEnrichmentOptions
 * @property {boolean} [avatar=true]  Whether to inject an avatar image.
 */

/* -------------------------------------------- */

/**
 * @typedef {ActorUpdatesDescription} CombatRecoveryResults
 * @property {BasicRoll[]} rolls  Any recovery rolls performed.
 */

/* -------------------------------------------- */

/**
 * Description of a source of damage.
 *
 * @typedef DamageDescription
 * @property {number} value                          Amount of damage.
 * @property {string} type                           Type of damage.
 * @property {Set<string>} [properties]              Properties that affect damage application.
 * @property {DamageChangesDescription} [active]     Active damage changes after application options.
 * @property {DamageChangesDescription} [potential]  Potential damage changes before application options.
 */

/**
 * @typedef DamageChangesDescription
 * @property {{ [modification]: boolean }} [all]  Did modification for all types affect this total?
 * @property {number} [multiplier]            Final calculated multiplier.
 * @property {Record<string, DamageAffectDescription>} [special]  How special resistance/etc. targeting this
 *                                            damage affect the total (e.g. falling resistance).
 * @property {boolean} [threshold]            Did threshold affect this description?
 * @property {DamageAffectDescription} [type] How resistance/etc. targeting this type affected this total.
 */

/**
 * @typedef DamageAffectDescription
 * @property {boolean} [modification]   Did modification affect this description?
 * @property {boolean} [resistance]     Did resistance affect this description?
 * @property {boolean} [vulnerability]  Did vulnerability affect this description?
 * @property {boolean} [immunity]       Did immunity affect this description?
 */

/**
 * @typedef {"modification"|"resistance"|"vulnerability"|"immunity"} DamageAffectCategory
 */

/**
 * Options for damage application.
 *
 * @typedef DamageApplicationOptions
 * @property {boolean|Set<string>} [downgrade]  Should this actor's resistances and immunities be downgraded by one
 *                                              step? A set of damage types to be downgraded or `true` to downgrade
 *                                              all damage types.
 * @property {number} [multiplier=1]         Amount by which to multiply all damage.
 * @property {object|boolean} [ignore]       Set to `true` to ignore all damage modifiers. If set to an object, then
 *                                           values can either be `true` to indicate that the all modifications of
 *                                           that type should be ignored, or a set of specific damage types for which
 *                                           it should be ignored.
 * @property {boolean|Set<string>} [ignore.immunity]       Should this actor's damage immunity be ignored?
 * @property {boolean|Set<string>} [ignore.resistance]     Should this actor's damage resistance be ignored?
 * @property {boolean|Set<string>} [ignore.vulnerability]  Should this actor's damage vulnerability be ignored?
 * @property {boolean|Set<string>} [ignore.modification]   Should this actor's damage modification be ignored?
 * @property {boolean} [ignore.threshold]                  Should this actor's damage threshold be ignored?
 * @property {boolean} [invertHealing=true]  Automatically invert healing types to it heals, rather than damages.
 * @property {"damage"|"healing"} [only]     Apply only damage or healing parts. Untyped rolls will always be applied.
 * @property {ChatMessage5e} [originatingMessage]  Chat message that holds the damage being applied.
 * @property {boolean} [isDelta]             Whether the damage is coming from a relative change.
 */

/**
 * @typedef DamageCalc
 * @property {Record<string, Set<string>>} active     Active damage adjustment toggles.
 * @property {Record<string, Set<string>>} potential  Potential damage adjustment toggles.
 * @property {number} temp                            Temporary HP total.
 * @property {number} tempMax                         Temporary maximum HP total.
 * @property {number} total                           Total HP delta.
 */

/**
 * @typedef {Array<DamageDescription>} DamageSummary
 * @property {number} amount   Total amount of damage/healing across all damage types.
 * @property {number} temp     Total amount of temp HP across all damage types.
 * @property {number} tempMax  Total amount of temp max HP across all damage types.
 */

/**
 * @typedef {"death"|"revive"|"stable"|null} DeathSaveOutcome
 */

/**
 * @typedef {DeathSaveOutcome|"broken"} SaveOutcome
 */

/* -------------------------------------------- */

/**
 * @callback ItemContentsTransformer
 * @param {Item5e|object} item        Data for the item to transform.
 * @param {object} options
 * @param {string} options.container  ID of the container to create the items.
 * @param {number} options.depth      Current depth of the item being created.
 * @returns {Item5e|object|void}
 */

/* -------------------------------------------- */

/**
 * Configuration options for a rest.
 *
 * @typedef RestConfiguration
 * @property {string} type                          Type of rest to perform.
 * @property {boolean} dialog                       Present a dialog window which allows for rolling hit dice
 *                                                  as part of the rest and selecting whether a new day has occurred.
 * @property {typeof BaseRestDialog} [dialogClass]  A class for the dialog window.
 * @property {boolean} chat                         Should a chat message be created to summarize the results
 *                                                  of the rest?
 * @property {number} duration                      Amount of time passed during the rest in minutes.
 * @property {boolean} newDay                       Does this rest carry over to a new day?
 * @property {boolean} [advanceBastionTurn]         Should a bastion turn be advanced for all players?
 * @property {boolean} [advanceTime]                Should the game clock be advanced by the rest duration?
 * @property {boolean} [autoHD]                     Should hit dice be spent automatically during the rest?
 * @property {number} [autoHDThreshold]             How many hit points should be missing before hit dice are
 *                                                  automatically spent during the rest.
 * @property {boolean} [recoverTemp]                Reset temp HP to zero.
 * @property {boolean} [recoverTempMax]             Reset temp max HP to zero.
 * @property {number} [exhaustionDelta]             A delta exhaustion to apply to creatures undergoing this rest.
 * @property {ChatMessage5e} [request]              Rest request chat message for which this rest was performed.
 */

/**
 * Results from a rest operation.
 *
 * @typedef RestResult
 * @property {string} type              Type of rest performed.
 * @property {Actor5e} clone            Clone of the actor before rest is performed.
 * @property {string[]} deleteItems     IDs of items to be deleted from the actor.
 * @property {object} deltas
 * @property {number} deltas.hitPoints  Hit points recovered during the rest.
 * @property {number} deltas.hitDice    Hit dice recovered or spent during the rest.
 * @property {ChatMessage5e} [message]  The created chat message.
 * @property {boolean} newDay           Whether a new day occurred during the rest.
 * @property {Roll[]} rolls             Any rolls that occurred during the rest process, not including hit dice.
 * @property {object} updateData        Updates applied to the actor.
 * @property {object[]} updateItems     Updates applied to actor's items.
 */

/* -------------------------------------------- */

/**
 * @typedef {ItemRollData & Maybe<ActorRollData>} ActivityRollData
 * @property {object} activity         Object containing the activity's data.
 * @property {object} [consumed]       Information on what resources the activity's activation consumed.
 * @property {number} mod              The ability modifier value used by the activity.
 */

/**
 * @typedef {RollData} ActorRollData
 * @property {object} flags                     Flags set on the actor.
 * @property {string} name                      Name of the actor.
 * @property {Proficiency} prof                 Actor's proficiency data.
 * @property {Record<string, number>} statuses  Status effects applied to the actor with a value of 1 if the effect is
 *                                              applied (or a higher number of statuses that have numeric value).
 */

/**
 * @typedef {RollData & Maybe<ActorRollData> & Maybe<ItemRollData>} EffectRollData
 * @property {object} effect        Object containing the effect's system data.
 * @property {object} effect.flags  Flags set on the effect.
 * @property {string} effect.name   Name of the effect.
 */

/**
 * @typedef {RollData & Maybe<ActorRollData>} ItemRollData
 * @property {object} item        Object containing the item's system data.
 * @property {object} item.flags  Flags set on the item.
 * @property {string} item.name   Name of the item.
 * @property {object} labels      Human-readable labels generated by the item.
 * @property {Scaling} scaling    Scaling data.
 */

/**
 * @typedef {RollData} JournalEntryPageRollData
 * @property {object} flags       Flags set on the journal entry.
 * @property {string} name        Name of the journal entry.
 * @property {object} page        Object containing the page's system data.
 * @property {object} page.flags  Flags set on the page.
 * @property {string} page.name   Name of the page.
 */

/**
 * @typedef RollData
 * @property {RollDescription} [roll]  Data describing a specific roll being performed.
 */

/**
 * @typedef RollDescription
 * @property {string} [ability]                Ability associated with a D20 roll.
 * @property {object} [activity]               Activity associated with the roll.
 * @property {object} [attack]
 * @property {"spell"|"unarmed"|"weapon"} [attack.classification]  Source of the attack.
 * @property {WeaponAttackMode} [attack.mode]  Selected weapon attack mode.
 * @property {"melee"|"ranged"} [attack.type]  Whether this is a melee or ranged attack.
 * @property {object} [damage]
 * @property {string} [damage.type]            Type of damage being applied for a single damage part.
 * @property {number} [hitDie]                 Die denomination being rolled for hit die or hit points.
 * @property {object} [item]                   The item used for the roll.
 * @property {boolean} [proficient]            Whether proficiency was added to the roll.
 * @property {Scaling} [scaling]               Any scaling applied to the item used for the roll.
 * @property {string} [skill]                  ID of skill associated with the roll.
 * @property {string} [tool]                   ID of tool associated with the roll.
 * @property {string} type                     Type of roll being performed (e.g. "attack", "skill", "tool", etc.).
 */

/**
 * @typedef RollDataOptions
 * @property {boolean} [deterministic]             Whether to force deterministic values for data properties that
 *                                                 could be either a die term or a flat term.
 * @property {boolean|RollDataRollOptions} [roll]  Options describing the roll being performed, or true to indicate the
 *                                                 data is for a roll without any further configuration.
 */

/**
 * Roll-specific options that roll data preparation can respond to.
 *
 * @typedef RollDataRollOptions
 * @property {string} [ability]               Ability used to calculate the roll modifier.
 * @property {WeaponAttackMode} [attackMode]  Selected weapon attack mode.
 */

/* -------------------------------------------- */

/**
 * @typedef ScalingData
 * @property {number} base      Base scaling value.
 * @property {number} increase  Number of steps away from base.
 * @property {number} step      Amount scaling value increases per step.
 */

/* -------------------------------------------- */

/**
 * Object representing a nested set of choices to be displayed in a grouped select list or a trait selector.
 *
 * @typedef SelectChoicesEntry
 * @property {string} label              Label, either pre- or post-localized.
 * @property {boolean} [chosen]          Has this choice been selected?
 * @property {boolean} [sorting=true]    Should this value be sorted? If there are a mixture of this value at
 *                                       a level, unsorted values are listed first followed by sorted values.
 * @property {SelectChoices} [children]  Nested choices. If wildcard filtering support is desired, then trait keys
 *                                       should be provided prefixed for children (e.g. `parent:child`, rather than
 *                                       just `child`).
 */

/* -------------------------------------------- */

/**
 * Spellcasting details for a class or subclass.
 *
 * @typedef SpellcastingDescription
 * @property {string} type              Spellcasting method as defined in `CONFIG.DND5E.spellcasting`.
 * @property {string|null} progression  Progression within the specified spellcasting type if supported.
 * @property {string} ability           Ability used when casting spells from this class or subclass.
 * @property {number|null} levels       Number of levels of this class or subclass's class if embedded.
 */

/* -------------------------------------------- */

/**
 * Configuration options for spell scroll creation.
 *
 * @typedef SpellScrollConfiguration
 * @property {boolean} [dialog=true]                           Present scroll creation dialog?
 * @property {"full"|"reference"|"none"} [explanation="full"]  Length of spell scroll rules text to include.
 * @property {number} [level]                                  Level at which the spell should be cast.
 * @property {Partial<SpellScrollValues>} [values]             Spell scroll DC and attack bonus.
 */
