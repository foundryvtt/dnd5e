/**
 * @import { InventorySectionDescriptor } from "../../applications/components/_types.mjs";
 */

/**
 * @typedef {EffectChangeData} EffectChangeData5e
 * @property {string} _id                        Unique ID for the change.
 * @property {Filter} conditions                 Conditions that determine whether this change will be applied.
 * @property {""|"origin"|"target"} replacement  Method used to handle formula data replacement for change.
 */

/**
 * @typedef EffectOriginData5e
 * @property {string} [activity]  UUID of an Activity.
 * @property {string} [actor]     UUID of an Actor.
 * @property {string} [behavior]  Non-relative UUID of a Region Behavior.
 * @property {string} [effect]    UUID of an Active Effect.
 * @property {string} [item]      UUID of an Item.
 * @property {string} [message]   Non-relative UUID of a Chat Message.
 * @property {string} [profile]   ID of a application profile on an Activity.
 */

/**
 * @typedef SharedActiveEffectSystemData
 * @property {EffectChangeData5e[]} changes  Changes to apply.
 * @property {Set<string>} earlyExpiry       Events that trigger an early expiry of the AE.
 * @property {EffectOriginData5e} origin     Origin of the AE.
 */

/* -------------------------------------------- */

/**
 * @typedef {SystemDataModelMetadata} ActorDataModelMetadata
 * @property {boolean} supportsAdvancement  Can advancement be performed for this actor type?
 */

/**
 * @typedef ChatMessageDataModelMetadata
 * @property {Record<string, ApplicationClickAction>} actions  Default click actions for buttons on the message.
 * @property {string} summaryTemplate                          Template to use when rendering the message as a summary
 *                                                             in a different message.
 * @property {string} template                                 Template to use when rendering this message.
 */

/**
 * @typedef {SystemDataModelMetadata} ItemDataModelMetadata
 * @property {boolean} compendiumGearSource            Only for physical items. When fetching item as gear from a NPC,
 *                                                     prefer the compendium source over the embedded version.
 * @property {boolean} enchantable                     Can this item be modified by enchantment effects?
 * @property {boolean|null} hasEffects                 Display the effects tab on this item's sheet.
 *                                                     If null, only displayed if the item has one or more effects.
 * @property {boolean} singleton                       Should only a single item of this type be allowed on an actor?
 * @property {InventorySectionDescriptor} [inventory]  Configuration for displaying this item type in its own section
 *                                                     in creature inventories.
 */

/**
 * @typedef FavoriteData5e
 * @property {string} img                  The icon path.
 * @property {string} title                The title.
 * @property {string|string[]} [subtitle]  An optional subtitle or several subtitle parts.
 * @property {number} [value]              A single value to display.
 * @property {number} [quantity]           The item's quantity.
 * @property {string|number} [modifier]    A modifier associated with the item.
 * @property {number} [passive]            A passive score associated with the item.
 * @property {object} [range]              The item's range.
 * @property {number} [range.value]        The first range increment.
 * @property {number|null} [range.long]    The second range increment.
 * @property {string} [range.units]        The range units.
 * @property {object} [save]               The item's saving throw.
 * @property {string} [save.ability]       The saving throw ability.
 * @property {number} [save.dc]            The saving throw DC.
 * @property {object} [uses]               Data on an item's uses.
 * @property {number} [uses.value]         The current available uses.
 * @property {number} [uses.max]           The maximum available uses.
 * @property {string} [uses.name]          The property to update on the item. If none is provided, the property will
 *                                         not be updatable.
 * @property {boolean} [toggle]            The effect's toggle state.
 * @property {boolean} [suppressed]        Whether the favorite is suppressed.
 */

/**
 * @typedef SystemDataModelMetadata
 * @property {typeof DataModel} [systemFlagsModel]  Model that represents flags data within the dnd5e namespace.
 */
