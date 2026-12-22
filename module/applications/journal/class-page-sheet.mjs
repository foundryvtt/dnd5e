import { bulkFromUuid, formatNumber, linkForUuid } from "../../utils.mjs";
import Actor5e from "../../documents/actor/actor.mjs";
import Proficiency from "../../documents/actor/proficiency.mjs";
import * as Trait from "../../documents/actor/trait.mjs";
import JournalEditor from "./journal-editor.mjs";

const { JournalEntryPageHandlebarsSheet } = foundry.applications.sheets.journal;
const TextEditor = foundry.applications.ux.TextEditor.implementation;

/**
 * @import { SpellcastingDescription } from "../../documents/_types.mjs";
 */

/**
 * Journal entry page that displays an automatically generated summary of a class along with additional description.
 */
export default class JournalClassPageSheet extends JournalEntryPageHandlebarsSheet {

  /** @inheritDoc */
  static DEFAULT_OPTIONS = {
    actions: {
      deleteItem: JournalClassPageSheet.#onDeleteItem,
      launchTextEditor: JournalClassPageSheet.#onLaunchTextEditor
    },
    classes: ["class"],
    includeTOC: true,
    position: {
      width: 600
    }
  };

  /* -------------------------------------------- */

  /** @override */
  static EDIT_PARTS = {
    header: super.EDIT_PARTS.header,
    config: {
      classes: ["standard-form"],
      template: "systems/dnd5e/templates/journal/page-{type}-edit.hbs"
    }
  };

  /* -------------------------------------------- */

  /** @override */
  static VIEW_PARTS = {
    content: {
      root: true,
      template: "systems/dnd5e/templates/journal/page-{type}-view.hbs"
    }
  };

  /* -------------------------------------------- */
  /*  Properties                                  */
  /* -------------------------------------------- */

  /**
   * Whether this page represents a class or subclass.
   * @type {string}
   */
  get type() {
    return this.document.type;
  }

  /* -------------------------------------------- */
  /*  Rendering                                   */
  /* -------------------------------------------- */

  /** @inheritDoc */
  _configureRenderParts(options) {
    const parts = super._configureRenderParts(options);
    Object.values(parts).forEach(p => p.template = p.template.replace("{type}", this.type));
    return parts;
  }

  /* -------------------------------------------- */

  /** @inheritDoc */
  async _onRender(context, options) {
    await super._onRender(context, options);
    new CONFIG.ux.DragDrop({
      permissions: { drop: this._canDragDrop.bind(this) },
      callbacks: { drop: this._onDrop.bind(this) }
    }).bind(this.element);
  }

  /* -------------------------------------------- */

  /** @inheritDoc */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    context.system = context.document.system;
    context.systemFields = this.document.system.schema.fields;

    context.styleOptions = [
      { value: "", label: _loc("JOURNALENTRYPAGE.DND5E.Class.Style.Inferred") },
      { rule: true },
      { value: "2024", label: _loc("JOURNALENTRYPAGE.DND5E.Class.Style.Modern") },
      { value: "2014", label: _loc("JOURNALENTRYPAGE.DND5E.Class.Style.Legacy") }
    ];

    context.title = {
      ...context.title,
      ...Object.fromEntries(Array.fromRange(4, 1).map(n => [`level${n}`, context.title.level + n - 1]))
    };
    context.type = this.type;

    const linked = await fromUuid(this.document.system.item);
    context.subclasses = this.type === "class" ? await this._getSubclasses(this.document.system.subclassItems) : null;

    if ( !linked ) return context;
    context.linked = {
      document: linked,
      name: linked.name,
      lowercaseName: linked.name.toLowerCase()
    };
    const modernStyle = context.modernStyle = (context.system.style || linked.system.source.rules) === "2024";

    context.advancement = this._getAdvancement(linked, { modernStyle });
    context.enriched = await this._getDescriptions(context.document);
    context.table = await this._getTable(linked, { modernStyle });
    context.optionalTable = await this._getOptionalTable(linked, { modernStyle });
    context.features = await this._getFeatures(linked, { modernStyle });
    context.optionalFeatures = await this._getFeatures(linked, { modernStyle, optional: true });

    if ( context.subclasses?.length ) {
      for ( const subclass of context.subclasses ) {
        const initialLevel = parseInt(Object.entries(subclass.document.advancement.byLevel)
          .find(([lvl, d]) => d.length)?.[0] ?? 1);
        subclass.table = await this._getTable(subclass.document, { initialLevel, modernStyle });
        subclass.features = await this._getFeatures(subclass.document, { modernStyle });
      }
      context.subclasses.sort((lhs, rhs) => lhs.name.localeCompare(rhs.name, game.i18n.lang));
    }

    if ( linked.system.primaryAbility ) {
      context.primaryAbility = game.i18n.getListFormatter(
        { type: linked.system.primaryAbility.all ? "conjunction" : "disjunction" }
      ).format(Array.from(linked.system.primaryAbility.value).map(v => CONFIG.DND5E.abilities[v]?.label));
    }

    return context;
  }

  /* -------------------------------------------- */

  /**
   * Prepare features granted by various advancement types.
   * @param {Item5e} item                  Class item belonging to this journal.
   * @param {object} options
   * @param {boolean} options.modernStyle  Is the modern style being displayed?
   * @returns {object}                     Prepared advancement section.
   * @protected
   */
  _getAdvancement(item, { modernStyle }) {
    const advancement = {};

    const hp = item.advancement.byType.HitPoints?.[0];
    if ( hp ) {
      advancement.hp = {
        hitDice: modernStyle ? hp.hitDie.toUpperCase() : `1${hp.hitDie}`,
        max: hp.hitDieValue,
        average: Math.floor(hp.hitDieValue / 2) + 1
      };
    }

    const traits = item.advancement.byType.Trait ?? [];
    const makeTrait = type => {
      const advancement = traits.find(a => {
        const rep = a.representedTraits();
        if ( (rep.size > 1) || (rep.first() !== type) ) return false;
        return (a.classRestriction !== "secondary") && (a.level === 1) && (a.configuration.mode === "default");
      });
      if ( !advancement ) return _loc("COMMON.None");
      return advancement.hint || Trait.localizedList(advancement.configuration);
    };
    if ( traits.length ) {
      advancement.traits = {
        armor: makeTrait("armor"),
        weapons: makeTrait("weapon"),
        tools: makeTrait("tool"),
        saves: makeTrait("saves"),
        skills: makeTrait("skills")
      };
    }

    if ( item.type === "class" ) advancement.equipment = item.system.getStartingEquipmentDescription({ modernStyle });

    return advancement;
  }

  /* -------------------------------------------- */

  /**
   * Enrich all of the entries within the descriptions object on the sheet's system data.
   * @param {JournalEntryPage} page  Journal page being enriched.
   * @returns {Promise<object>}      Object with enriched descriptions.
   * @protected
   */
  async _getDescriptions(page) {
    const descriptions = await Promise.all(Object.entries(page.system.description ?? {})
      .map(async ([id, text]) => {
        const enriched = await TextEditor.enrichHTML(text, {
          relativeTo: this.document,
          secrets: this.document.isOwner
        });
        return [id, enriched];
      })
    );
    return Object.fromEntries(descriptions);
  }

  /* -------------------------------------------- */

  /**
   * Prepare table based on non-optional GrantItem advancement & ScaleValue advancement.
   * @param {Item5e} item                      Class item belonging to this journal.
   * @param {object} options
   * @param {number} [options.initialLevel=1]  Level at which the table begins.
   * @param {boolean} options.modernStyle      Is the modern style being displayed?
   * @returns {object}                         Prepared table.
   * @protected
   */
  async _getTable(item, { initialLevel=1, modernStyle }={}) {
    const hasFeatures = !!item.advancement.byType.ItemGrant;
    const scaleValues = (item.advancement.byType.ScaleValue ?? []);
    const spellProgression = await this._getSpellProgression(item);

    const headers = [[{ content: _loc("DND5E.Level") }]];
    if ( item.type === "class" ) headers[0].push({ content: _loc("DND5E.ProficiencyBonus") });
    if ( hasFeatures ) headers[0].push({ content: _loc("DND5E.Features") });
    headers[0].push(...scaleValues.map(a => ({ content: a.name })));
    if ( spellProgression?.headers?.length > 1 ) {
      headers[0].forEach(h => h.rowSpan = 2);
      headers[0].push(...spellProgression.headers[0]);
      headers[1] = spellProgression.headers[1];
    } else if ( spellProgression?.headers?.length ) {
      headers[0].push(...spellProgression.headers[0]);
    }

    const cols = [{ class: "level", span: 1 }];
    if ( item.type === "class" ) cols.push({ class: "prof", span: 1 });
    if ( hasFeatures ) cols.push({ class: "features", span: 1 });
    if ( scaleValues.length ) cols.push({ class: "scale", span: scaleValues.length });
    if ( spellProgression?.cols?.length ) cols.push(...spellProgression.cols);

    const rows = [];
    for ( const level of Array.fromRange((CONFIG.DND5E.maxLevel - (initialLevel - 1)), initialLevel) ) {
      let features = [];
      for ( const advancement of item.advancement.byLevel[level] ) {
        switch ( advancement.constructor.typeName ) {
          case "AbilityScoreImprovement":
            features.push(advancement._defaultTitle);
            continue;
          case "ItemGrant":
            if ( advancement.configuration.optional ) continue;
            features.push(...advancement.configuration.items
              .map(data => {
                const index = fromUuidSync(data.uuid);
                if ( index?.type !== "feat" ) return null;
                return { link: linkForUuid(data.uuid), name: index.name, sort: data.sort };
              })
              .filter(_ => _)
              .sort((lhs, rhs) => advancement.configuration.sorting === "m"
                ? lhs.sort - rhs.sort
                : lhs.name.localeCompare(rhs.name))
              .map(f => f.link)
            );
            break;
        }
      }

      // Level & proficiency bonus
      const cells = [{ class: "level", content: modernStyle ? level : level.ordinalString() }];
      if ( item.type === "class" ) cells.push({ class: "prof", content: `+${Proficiency.calculateMod(level)}` });
      if ( hasFeatures ) cells.push({ class: "features", content: features.join(", ") });
      scaleValues.forEach(s => cells.push({ class: "scale", content: s.valueForLevel(level)?.display }));
      const spellCells = spellProgression?.rows?.[level - 1];
      if ( spellCells ) cells.push(...spellCells);

      // Skip empty rows on subclasses
      if ( item.type === "subclass" ) {
        let displayRow = features.length || spellCells;
        if ( rows.length ) displayRow ||= rows.at(-1).some((cell, index) =>
          (cell.class === "scale") && (cell.content !== cells[index].content)
        );
        else if ( scaleValues.length ) displayRow ||= cells.filter(c => (c.class === "scale") && c.content).length;
        if ( !displayRow ) continue;
      }

      rows.push(cells);
    }

    return { headers, cols, rows };
  }

  /* -------------------------------------------- */

  /**
   * Build out the spell progression data.
   * @param {Item5e} item    Class item belonging to this journal.
   * @returns {object|null}  Prepared spell progression table.
   * @protected
   */
  async _getSpellProgression(item) {
    const spellcasting = foundry.utils.deepClone(item.spellcasting);
    if ( !spellcasting || (spellcasting.progression === "none") ) return null;

    const spellcastingModel = CONFIG.DND5E.spellcasting[spellcasting.type];
    const table = {};

    if ( spellcastingModel?.isSingleLevel ) {
      const spellSlotKey = spellcastingModel.getSpellSlotKey();
      const spells = { [spellSlotKey]: {} };

      table.headers = [[
        { content: _loc("JOURNALENTRYPAGE.DND5E.Class.SpellSlots") },
        { content: _loc("JOURNALENTRYPAGE.DND5E.Class.SpellSlotLevel") }
      ]];
      table.cols = [{ class: "spellcasting", span: 2 }];

      // Loop through each level, gathering "Spell Slots" & "Slot Level" for each one
      table.rows = [];
      for ( const level of Array.fromRange(CONFIG.DND5E.maxLevel, 1) ) {
        const progression = { [spellSlotKey]: 0 };
        spellcasting.levels = level;
        Actor5e.computeClassProgression(progression, item, { spellcasting });
        Actor5e.prepareSpellcastingSlots(spells, spellcasting.type, progression);
        table.rows.push(spells[spellSlotKey].max ? [
          { class: "spell-slots", content: spells[spellSlotKey].max },
          { class: "slot-level", content: spells[spellSlotKey].level.ordinalString() }
        ] : null);
      }
    } else if ( spellcastingModel?.slots ) {
      const maxSpellLevel = Object.keys(CONFIG.DND5E.spellLevels).length - 1;
      const spells = Object.fromEntries(Array.fromRange(maxSpellLevel, 1).map(l => {
        return [spellcastingModel.getSpellSlotKey(l), {}];
      }));

      let largestSlot;
      table.rows = [];
      for ( const level of Array.fromRange(CONFIG.DND5E.maxLevel, 1).reverse() ) {
        const progression = { [spellcasting.type]: 0 };
        spellcasting.levels = level;
        Actor5e.computeClassProgression(progression, item, { spellcasting });
        Actor5e.prepareSpellcastingSlots(spells, spellcasting.type, progression);

        if ( !largestSlot ) largestSlot = Object.values(spells).reduce((slot, { max, level }) => {
          if ( !max ) return slot;
          return Math.max(slot, level || -1);
        }, -1);

        const hasSlots = Object.values(spells).some(slot => slot.max > 0);
        const row = hasSlots ? Array.fromRange(largestSlot, 1).map(spellLevel => ({
          class: "spell-slots",
          content: spells[spellcastingModel.getSpellSlotKey(spellLevel)]?.max || "&mdash;"
        })) : null;

        table.rows.push(row);
      }

      // Prepare headers & columns
      table.headers = [
        [{ content: _loc("JOURNALENTRYPAGE.DND5E.Class.SpellSlotsPerSpellLevel"), colSpan: largestSlot }],
        Array.fromRange(largestSlot, 1).map(spellLevel => ({ content: spellLevel.ordinalString() }))
      ];
      table.cols = [{ class: "spellcasting", span: largestSlot }];
      table.rows.reverse();
    }

    /**
     * A hook event that fires to generate the table for spellcasting types.
     * The actual hook names include the spellcasting type (e.g. `dnd5e.buildPsionicSpellcastingTable`).
     * @param {object} table                          Table definition being built. *Will be mutated.*
     * @param {Item5e} item                           Class for which the spellcasting table is being built.
     * @param {SpellcastingDescription} spellcasting  Spellcasting descriptive object.
     * @function dnd5e.buildSpellcastingTable
     * @memberof hookEvents
     */
    Hooks.callAll(`dnd5e.build${spellcasting.type.capitalize()}SpellcastingTable`, table, item, spellcasting);

    return foundry.utils.isEmpty(table) ? null : table;
  }

  /* -------------------------------------------- */

  /**
   * Prepare options table based on optional GrantItem advancement.
   * @param {Item5e} item                  Class item belonging to this journal.
   * @param {object} options
   * @param {boolean} options.modernStyle  Is the modern style being displayed?
   * @returns {object|null}                Prepared optional features table.
   * @protected
   */
  async _getOptionalTable(item, { modernStyle }) {
    const headers = [[
      { content: _loc("DND5E.Level") },
      { content: _loc("DND5E.Features") }
    ]];

    const cols = [
      { class: "level", span: 1 },
      { class: "features", span: 1 }
    ];

    const rows = [];
    for ( const level of Array.fromRange(CONFIG.DND5E.maxLevel, 1) ) {
      let features = [];
      for ( const advancement of item.advancement.byLevel[level] ) {
        switch ( advancement.constructor.typeName ) {
          case "ItemGrant":
            if ( !advancement.configuration.optional ) continue;
            features.push(...advancement.configuration.items
              .map(data => {
                const index = fromUuidSync(data.uuid);
                if ( index?.type !== "feat" ) return null;
                return { link: linkForUuid(data.uuid), name: index.name, sort: data.sort };
              })
              .filter(_ => _)
              .sort((lhs, rhs) => advancement.configuration.sorting === "m"
                ? lhs.sort - rhs.sort
                : lhs.name.localeCompare(rhs.name))
              .map(f => f.link)
            );
            break;
        }
      }
      if ( !features.length ) continue;

      // Level & proficiency bonus
      const cells = [
        { class: "level", content: modernStyle ? level : level.ordinalString() },
        { class: "features", content: features.join(", ") }
      ];
      rows.push(cells);
    }
    if ( !rows.length ) return null;

    return { headers, cols, rows };
  }

  /* -------------------------------------------- */

  /**
   * Fetch data for each class feature listed.
   * @param {Item5e} item                       Class or subclass item belonging to this journal.
   * @param {object} options
   * @param {boolean} options.modernStyle       Is the modern style being displayed?
   * @param {boolean} [options.optional=false]  Should optional features be fetched rather than required features?
   * @returns {object[]}   Prepared features.
   * @protected
   */
  async _getFeatures(item, { modernStyle, optional=false }) {
    const itemGrants = Array.from(item.advancement.byType.ItemGrant ?? [])
      .filter(a => a.configuration.optional === optional);
    const uuids = itemGrants.flatMap(a => a.configuration.items.map(i => i.uuid));
    const docs = await bulkFromUuid(uuids);

    const prepareFeature = (f, level) => {
      const feature = docs.get(f.uuid);
      if ( feature?.type !== "feat" ) return null;
      return {
        level,
        description: TextEditor.enrichHTML(feature.system.description.value, {
          relativeTo: feature, secrets: false
        }),
        document: feature,
        name: modernStyle ? _loc("JOURNALENTRYPAGE.DND5E.Class.Features.Name", {
          name: feature.name, level: formatNumber(level)
        }) : feature.name,
        sort: f.sort
      };
    };

    let features = [];
    for ( const advancement of itemGrants ) {
      const newFeatures = advancement.configuration.items
        .map(f => prepareFeature(f, advancement.level))
        .filter(_ => _)
        .sort((lhs, rhs) => advancement.configuration.sorting === "m"
          ? lhs.sort - rhs.sort
          : lhs.document.name.localeCompare(rhs.document.name));
      features.push(...newFeatures);
    }

    if ( !optional ) features.push(...await this._getSpecialAdvancementFeatures(item, { modernStyle }));

    features = await Promise.all(features.map(async f => ({ ...f, description: await f.description })));
    return features.filter(_ => _).sort((lhs, rhs) => lhs.level - rhs.level);
  }

  /* -------------------------------------------- */

  /**
   * Get descriptions for special feature entries added by advancement.
   * @param {Item5e} item                       Class or subclass item belonging to this journal.
   * @param {object} options
   * @param {boolean} options.modernStyle       Is the modern style being displayed?
   * @returns {object[]}   Prepared features.
   * @protected
   */
  async _getSpecialAdvancementFeatures(item, { modernStyle }) {
    const features = [];

    const asi = (item.advancement.byType.AbilityScoreImprovement ?? []).reduce((obj, advancement) => {
      if ( advancement.isEpicBoon ) obj.boons.push(advancement);
      else obj.levels.push(advancement.level);
      return obj;
    }, { levels: [], boons: [] });
    if ( asi.levels.length ) {
      const [firstLevel, ...otherLevels] = asi.levels.sort((a, b) => a - b);
      const name = _loc("DND5E.ADVANCEMENT.AbilityScoreImprovement.Journal.Name");
      features.push({
        description: _loc(
          `DND5E.ADVANCEMENT.AbilityScoreImprovement.Journal.Description${modernStyle ? "Modern" : "Legacy"}`,
          {
            class: item.name,
            firstLevel: formatNumber(firstLevel),
            firstLevelOrdinal: formatNumber(firstLevel, { ordinal: true }),
            maxAbilityScore: formatNumber(CONFIG.DND5E.maxAbilityScore),
            otherLevels: game.i18n.getListFormatter({ style: "long" }).format(otherLevels.map(l => formatNumber(l))),
            otherLevelsOrdinal: game.i18n.getListFormatter({ style: "long" })
              .format(otherLevels.map(l => formatNumber(l, { ordinal: true })))
          }
        ),
        level: asi.levels[0],
        name: modernStyle ? _loc("JOURNALENTRYPAGE.DND5E.Class.Features.Name", {
          name: name, level: formatNumber(firstLevel)
        }) : name
      });
    }
    for ( const advancement of asi.boons ) {
      const recommendation = await fromUuid(advancement.configuration.recommendation);
      features.push({
        description: _loc(
          `DND5E.ADVANCEMENT.AbilityScoreImprovement.Journal.DescriptionEpic${recommendation ? "Recommendation" : ""}`,
          { recommendation: recommendation?.toAnchor().outerHTML }
        ),
        level: advancement.level,
        name: _loc("JOURNALENTRYPAGE.DND5E.Class.Features.Name", {
          name: advancement._defaultTitle, level: formatNumber(advancement.level)
        })
      });
    }

    return features;
  }

  /* -------------------------------------------- */

  /**
   * Fetch each subclass and their features.
   * @param {string[]} uuids   UUIDs for the subclasses to fetch.
   * @returns {object[]|null}  Prepared subclasses.
   * @protected
   */
  async _getSubclasses(uuids) {
    const prepareSubclass = async uuid => {
      const doc = await fromUuid(uuid);
      return doc ? this._getSubclass(doc) : null;
    };

    const subclasses = (await Promise.all(uuids.map(prepareSubclass))).filter(_ => _);
    return subclasses.length ? subclasses : null;
  }

  /* -------------------------------------------- */

  /**
   * Prepare data for the provided subclass.
   * @param {Item5e} item  Subclass item being prepared.
   * @returns {object}     Presentation data for this subclass.
   * @protected
   */
  async _getSubclass(item) {
    return {
      document: item,
      name: item.name,
      description: await TextEditor.enrichHTML(item.system.description.value, {
        relativeTo: item, secrets: false
      })
    };
  }

  /* -------------------------------------------- */
  /*  Event Handlers                              */
  /* -------------------------------------------- */

  /**
   * Handle deleting a dropped item.
   * @this {JournalClassPageSheet}
   * @param {Event} event         Triggering click event.
   * @param {HTMLElement} target  Button that was clicked.
   */
  static async #onDeleteItem(event, target) {
    const container = target.closest("[data-item-uuid]");
    const uuidToDelete = container?.dataset.itemUuid;
    if ( !uuidToDelete ) return;
    switch ( container.dataset.itemType ) {
      case "linked":
        await this.document.update({ "system.item": "" });
        break;
      case "subclass":
        const itemSet = this.document.system.subclassItems;
        itemSet.delete(uuidToDelete);
        await this.document.update({ "system.subclassItems": Array.from(itemSet) });
        break;
    }
  }

  /* -------------------------------------------- */

  /**
   * Handle launching the individual text editing window.
   * @this {JournalClassPageSheet}
   * @param {Event} event         Triggering click event.
   * @param {HTMLElement} target  Button that was clicked.
   */
  static #onLaunchTextEditor(event, target) {
    const textKeyPath = target.dataset.target;
    const label = event.target.closest(".form-group").querySelector("label");
    const editor = new JournalEditor({ document: this.document, textKeyPath, window: { title: label?.innerText } });
    editor.render({ force: true });
  }

  /* -------------------------------------------- */
  /*  Drag & Drop                                 */
  /* -------------------------------------------- */

  /** @inheritDoc */
  _canDragDrop() {
    return this.isEditable;
  }

  /* -------------------------------------------- */

  /** @inheritDoc */
  async _onDrop(event) {
    const data = TextEditor.getDragEventData(event);

    if ( data?.type !== "Item" ) return false;
    const item = await Item.implementation.fromDropData(data);
    const type = this.type === item.type ? "linked" : item.type;
    switch ( type ) {
      case "linked":
        await this.document.update({ "system.item": item.uuid });
        break;
      case "subclass":
        const itemSet = this.document.system.subclassItems;
        itemSet.add(item.uuid);
        await this.document.update({ "system.subclassItems": Array.from(itemSet) });
        break;
      default:
        return false;
    }
  }
}
