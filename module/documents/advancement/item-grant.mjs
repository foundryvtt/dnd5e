import ItemGrantConfig from "../../applications/advancement/item-grant-config.mjs";
import ItemGrantFlow from "../../applications/advancement/item-grant-flow-v2.mjs";
import ItemGrantConfigurationData from "../../data/advancement/item-grant-data.mjs";
import Advancement from "./advancement.mjs";

/**
 * @import {
 *   ItemGrantAdvancementApplicationData, ItemGrantAdvancementReversalOptions, ItemGrantRetainedData
 * } from "./_types.mjs";
 */

/**
 * Advancement that automatically grants one or more items to the player. Presents the player with the option of
 * skipping any or all of the items.
 */
export default class ItemGrantAdvancement extends Advancement {

  /** @inheritDoc */
  static get metadata() {
    return foundry.utils.mergeObject(super.metadata, {
      dataModels: {
        configuration: ItemGrantConfigurationData
      },
      order: 40,
      icon: "icons/sundries/books/book-open-purple.webp",
      typeIcon: "systems/dnd5e/icons/svg/item-grant.svg",
      title: _loc("DND5E.ADVANCEMENT.ItemGrant.Title"),
      hint: _loc("DND5E.ADVANCEMENT.ItemGrant.Hint"),
      apps: {
        config: ItemGrantConfig,
        flow: ItemGrantFlow
      }
    });
  }

  /* -------------------------------------------- */

  /**
   * The item types that are supported in Item Grant.
   * @type {Set<string>}
   */
  static VALID_TYPES = new Set(["feat", "spell", "consumable", "container", "equipment", "loot", "tool", "weapon"]);

  /* -------------------------------------------- */
  /*  Instance Properties                         */
  /* -------------------------------------------- */

  /** @inheritDoc */
  get _defaultTitle() {
    if ( this.item.type === "class" ) return _loc("DND5E.ADVANCEMENT.ItemGrant.DefaultTitle.ClassFeatures");
    if ( this.item.type === "subclass" ) return _loc("DND5E.ADVANCEMENT.ItemGrant.DefaultTitle.SubclassFeatures");
    return super._defaultTitle;
  }

  /* -------------------------------------------- */
  /*  Display Methods                             */
  /* -------------------------------------------- */

  /** @inheritDoc */
  configuredForLevel(level) {
    return !foundry.utils.isEmpty(this.value);
  }

  /* -------------------------------------------- */

  /** @inheritDoc */
  summaryForLevel(level, { configMode=false }={}) {
    // Link to compendium items
    if ( !this.value.added || configMode ) return this.configuration.items
      .map(i => [i, fromUuidSync(i.uuid)])
      .filter(([, _]) => _)
      .sort((lhs, rhs) => this.configuration.sorting === "m"
        ? lhs[0].sort - rhs[0].sort
        : lhs[1].name.localeCompare(rhs[1].name))
      .reduce((html, [i]) => html + dnd5e.utils.linkForUuid(i.uuid), "");

    // Link to items on the actor
    else {
      return Object.keys(this.value.added).map(id => {
        const item = this.actor.items.get(id);
        return item?.toAnchor({ classes: ["content-link"] }).outerHTML ?? "";
      }).join("");
    }
  }

  /* -------------------------------------------- */
  /*  Application Methods                         */
  /* -------------------------------------------- */

  /**
   * Location where the added items are stored for the specified level.
   * @param {number} level  Level being advanced.
   * @returns {string}
   */
  storagePath(level) {
    return "value.added";
  }

  /* -------------------------------------------- */

  /** @override */
  async apply(level, { ability, retainedData={}, selected, skipExisting=true }={}, options={}) {
    if ( options.initial ) {
      ability ??= retainedData.ability ?? this.value.ability ?? this.configuration.spell?.ability?.first();
      selected ??= this.configuration.items?.reduce((arr, { optional, uuid }) => {
        if ( !this.configuration.optional || !optional ) arr.push(uuid);
        return arr;
      }, []) ?? [];
    }
    selected ??= Object.keys(retainedData);

    const added = foundry.utils.getProperty(this, this.storagePath(level)) ?? {};
    if ( ability && (ability !== this.value?.ability) ) {
      for ( const id of Object.keys(added) ) {
        const item = this.actor.items.get(id);
        if ( item?.type === "spell" ) item.updateSource({ "system.ability": ability });
      }
    }

    const items = [];
    const itemUpdates = {};
    const existing = new Set(Object.values(added));
    for ( const uuid of selected ) {
      if ( existing.has(uuid) && skipExisting ) continue;
      let itemData = retainedData.items?.find(i => (i.flags?.dnd5e?.sourceId ?? i._stats?.compendiumSource) === uuid);
      if ( !itemData ) {
        itemData = await this.createItemData(uuid);
        if ( !itemData ) continue;
      }
      if ( itemData.type === "spell" ) this.configuration.spell?.applySpellChanges(itemData, {
        ability: ability ?? this.value?.ability
      });

      items.push(itemData);
      itemUpdates[itemData._id] = uuid;
      options.firstCreatedItem ??= itemData._id;
    }

    const updates = {};
    if ( ability ) updates["value.ability"] = ability;
    if ( items.length ) {
      this.actor.updateSource({ items });
      updates[this.storagePath(level)] = itemUpdates;
    }
    this.updateSource(updates);

    return updates;
  }

  /* -------------------------------------------- */

  /** @override */
  async automaticApplicationValue(level) {
    if ( this.configuration.optional
      || (this.configuration.spell?.ability?.size > 1)
      || this.configuration.items.some(i => i.optional) ) return false;
    return {
      ability: this.configuration.spell?.ability.first(),
      selected: this.configuration.items.map(({ uuid }) => uuid)
    };
  }

  /* -------------------------------------------- */

  /** @inheritDoc */
  restore(level, data, options={}) {
    const updates = {};
    for ( const item of data.items ?? [] ) {
      this.actor.updateSource({ items: [item] });
      updates[item._id] = item.flags.dnd5e.sourceId;
    }
    this.updateSource({
      "value.ability": data.ability,
      [this.storagePath(level)]: updates
    });
  }

  /* -------------------------------------------- */

  /** @inheritDoc */
  reverse(level, options={}) {
    const keyPath = this.storagePath(level);
    const added = foundry.utils.getProperty(this.toObject(), keyPath) ?? {};
    let ids = options.uuid ? [Object.entries(added).find(([, v]) => v === options.uuid)?.[0]]
      : Object.keys(added);
    if ( !ids.length ) return;

    const items = [];
    for ( const id of ids ) {
      const item = this.actor.items.get(id);
      if ( item ) {
        items.push(item.toObject());
        items[item.flags.dnd5e?.sourceId ?? item._stats.compendiumSource ?? item.uuid] = item.toObject();
      }
      this.actor.items.delete(id);
      added[id] = _del;
    }

    this.actor.reset();
    if ( options.uuid ) this.updateSource({ [keyPath]: added });
    else this.updateSource({ [keyPath]: _del });
    return { ability: this.value?.ability, items };
  }

  /* -------------------------------------------- */

  /**
   * Verify that the provided item can be used with this advancement based on the configuration.
   * @param {Item5e} item                   Item that needs to be tested.
   * @param {object} config
   * @param {boolean} [config.strict=true]  Should an error be thrown when an invalid type is encountered?
   * @returns {boolean}                     Is this type valid?
   * @throws {Error}                        An error if the item is invalid and strict is `true`.
   */
  _validateItemType(item, { strict=true }={}) {
    if ( !item ) return false;
    if ( this.constructor.VALID_TYPES.has(item.type) ) return true;
    const type = _loc(CONFIG.Item.typeLabels[item.type]);
    if ( strict ) throw new Error(_loc("DND5E.ADVANCEMENT.ItemGrant.Warning.Type", { type }));
    return false;
  }
}
