import Actor5e from "../../documents/actor/actor.mjs";
import ContextMenu5e from "../context-menu.mjs";

/**
 * @import { InventoryColumnDescriptor } from "./_types.mjs";
 */

/**
 * Custom element that handles displaying active effects lists.
 */
export default class EffectsElement extends (foundry.applications.elements.AdoptableHTMLElement ?? HTMLElement) {
  /* -------------------------------------------- */
  /*  Configuration                               */
  /* -------------------------------------------- */

  /**
   * Well-known effects columns.
   * @type {Record<string, InventoryColumnDescriptor>}
   */
  static COLUMNS = {
    controls: {
      id: "controls",
      width: 70,
      order: 1000,
      priority: 1000,
      template: "systems/dnd5e/templates/effects/columns/controls.hbs"
    },
    detail: {
      id: "detail",
      width: 150,
      order: 100,
      priority: 600,
      template: "systems/dnd5e/templates/effects/columns/detail.hbs"
    }
  };

  /* -------------------------------------------- */
  /*  Properties                                  */
  /* -------------------------------------------- */

  /**
   * The HTML tag named used by this element.
   * @type {string}
   */
  static tagName = "dnd5e-effects";

  /* -------------------------------------------- */

  /**
   * Reference to the application that contains this component.
   * @type {Application}
   */
  #app;

  /**
   * Reference to the application that contains this component.
   * @type {Application}
   * @protected
   */
  get app() { return this.#app; }

  /* -------------------------------------------- */

  /**
   * Document whose effects are represented.
   * @type {Actor5e|Item5e}
   */
  get document() {
    return this.app.document;
  }

  /* -------------------------------------------- */

  /**
   * Retrieve the templates needed to render the effects.
   * @type {string[]}
   */
  static get templates() {
    return Object.values(this.COLUMNS).map(c => c.template);
  }

  /* -------------------------------------------- */
  /*  Lifecycle                                   */
  /* -------------------------------------------- */

  /** @override */
  connectedCallback() {
    if ( this.#app ) return;
    this.#app = foundry.applications.instances.get(this.closest(".application")?.id);

    for ( const control of this.querySelectorAll("[data-action]") ) {
      control.addEventListener("click", event => {
        this._onAction(event.currentTarget, event.currentTarget.dataset.action, { event });
      });
      if ( control.dataset.action === "toggleCondition" ) {
        control.addEventListener("contextmenu", event => {
          event.preventDefault();
          this._onAction(event.currentTarget, event.currentTarget.dataset.action, { event });
        });
        control.addEventListener("pointerenter", this._onHoverCondition.bind(this));
        control.addEventListener("pointerleave", this._onHoverCondition.bind(this));
      }
    }

    for ( const source of this.querySelectorAll(".effect-source a") ) {
      source.addEventListener("click", this._onClickEffectSource.bind(this));
    }

    for ( const control of this.querySelectorAll("[data-context-menu]") ) {
      control.addEventListener("click", ContextMenu5e.triggerEvent);
    }

    new ContextMenu5e(this, "[data-effect-id]", [], { onOpen: element => {
      const effect = this.getEffect(element.dataset);
      if ( !effect ) return;
      ui.context.menuItems = this._getContextOptions(effect);
      Hooks.call("dnd5e.getActiveEffectContextOptions", effect, ui.context.menuItems);
    }, jQuery: false });
  }

  /* -------------------------------------------- */
  /*  Data Preparation                            */
  /* -------------------------------------------- */

  /**
   * Prepare the data structure for Active Effects which are currently applied to an Actor or Item.
   * @param {ActiveEffect5e[]} effects         The array of Active Effect instances for which to prepare sheet data.
   * @param {object} [options={}]
   * @param {Actor5e|Item5e} [options.parent]  Document that owns these active effects.
   * @returns {object}                  Data for rendering.
   */
  static prepareCategories(effects, { parent }={}) {
    // Define effect header categories
    const categories = {
      enchantment: {
        type: "enchantment",
        label: _loc("DND5E.ENCHANTMENT.Category.General"),
        effects: [],
        isEnchantment: true
      },
      temporary: {
        type: "temporary",
        label: _loc("DND5E.EFFECT.Category.Temporary"),
        effects: []
      },
      enchantmentActive: {
        type: "activeEnchantment",
        label: _loc("DND5E.ENCHANTMENT.Category.Active"),
        effects: [],
        isEnchantment: true
      },
      passive: {
        type: "passive",
        label: _loc("DND5E.EFFECT.Category.Passive"),
        effects: []
      },
      enchantmentInactive: {
        type: "inactiveEnchantment",
        label: _loc("DND5E.ENCHANTMENT.Category.Inactive"),
        effects: [],
        isEnchantment: true
      },
      inactive: {
        type: "inactive",
        label: _loc("DND5E.EFFECT.Category.Inactive"),
        effects: []
      },
      suppressed: {
        type: "suppressed",
        label: _loc("DND5E.EFFECT.Category.Unavailable"),
        effects: [],
        disabled: true,
        info: [_loc("DND5E.EFFECT.Suppressed.Hint")]
      }
    };

    // Iterate over active effects, classifying them into categories
    for ( const e of effects ) {
      if ( e.isConcealed ) continue;
      if ( e.isAppliedEnchantment ) {
        if ( e.disabled || e.duration.expired ) categories.enchantmentInactive.effects.push(e);
        else categories.enchantmentActive.effects.push(e);
      }
      else if ( e.type === "enchantment" ) categories.enchantment.effects.push(e);
      else if ( e.duration.expired ) categories.inactive.effects.push(e);
      else if ( e.isSuppressed ) categories.suppressed.effects.push(e);
      else if ( e.disabled ) categories.inactive.effects.push(e);
      else if ( e.isTemporary ) categories.temporary.effects.push(e);
      else categories.passive.effects.push(e);
    }
    categories.enchantment.hidden = !parent?.system.isEnchantment && !categories.enchantment.effects.length;
    categories.enchantmentActive.hidden = !categories.enchantmentActive.effects.length;
    categories.enchantmentInactive.hidden = !categories.enchantmentInactive.effects.length;
    categories.suppressed.hidden = !categories.suppressed.effects.length;

    for ( const category of Object.values(categories) ) {
      category.localizationPrefix = category.isEnchantment ? "DND5E.ENCHANTMENT.Action." : "DND5E.Effect";
    }

    return categories;
  }

  /* -------------------------------------------- */
  /*  Event Handlers                              */
  /* -------------------------------------------- */

  /**
   * Prepare an array of context menu options which are available for owned ActiveEffect documents.
   * @param {ActiveEffect5e} effect  The ActiveEffect for which the context menu is activated.
   * @returns {ContextMenuEntry[]}   An array of context menu options offered for the ActiveEffect.
   * @protected
   */
  _getContextOptions(effect) {
    const isConcentrationEffect = (this.document instanceof Actor5e) && this.app._concentration?.effects.has(effect);
    const expanded = this.app.expandedSections.get(`effects.${effect.id}`);
    const options = [
      {
        label: "DND5E.ContextMenuActionEdit",
        icon: "fa-solid fa-edit",
        visible: () => effect.isOwner,
        onClick: (event, target) => this._onAction(target, "edit", { event })
      },
      {
        label: "DND5E.ContextMenuActionDuplicate",
        icon: "fa-solid fa-copy",
        visible: () => effect.isOwner,
        onClick: (event, target) => this._onAction(target, "duplicate", { event })
      },
      {
        label: "DND5E.ContextMenuActionDelete",
        icon: "fa-solid fa-trash",
        visible: () => effect.isOwner && !isConcentrationEffect,
        onClick: (event, target) => this._onAction(target, "delete", { event })
      },
      {
        label: effect.disabled ? "DND5E.ContextMenuActionEnable" : "DND5E.ContextMenuActionDisable",
        icon: effect.disabled ? "fa-solid fa-check" : "fa-solid fa-times",
        group: "state",
        visible: () => effect.isOwner && !isConcentrationEffect,
        onClick: (event, target) => this._onAction(target, "toggle", { event })
      },
      {
        label: "DND5E.CONCENTRATION.Action.Break.Full",
        icon: '<dnd5e-icon src="systems/dnd5e/icons/svg/break-concentration.svg"></dnd5e-icon>',
        group: "state",
        visible: () => isConcentrationEffect,
        onClick: () => this.document.endConcentration(effect)
      },
      {
        label: expanded ? "APPLICATION.ACTIONS.Collapse" : "APPLICATION.ACTIONS.Expand",
        icon: `fa-solid fa-${expanded ? "compress" : "expand"}`,
        group: "collapsible",
        visible: () => "canExpand" in this.app ? this.app.canExpand(effect) : true,
        onClick: (event, target) => this._onAction(target, "toggleExpand", { event })
      }
    ];

    // Toggle Favorite State
    if ( (this.document instanceof Actor5e) && ("favorites" in this.document.system) ) {
      const uuid = foundry.utils.buildRelativeUuid(effect, this.document);
      const isFavorited = this.document.system.hasFavorite(uuid);
      options.push({
        label: isFavorited ? "DND5E.FavoriteRemove" : "DND5E.Favorite",
        icon: "fa-solid fa-bookmark",
        group: "state",
        visible: () => effect.isOwner,
        onClick: (event, target) => this._onAction(target, isFavorited ? "unfavorite" : "favorite", { event })
      });
    }

    return options;
  }

  /* -------------------------------------------- */

  /**
   * Handle effects actions.
   * @param {Element} target                Button or context menu entry that triggered this action.
   * @param {string} action                 Action being triggered.
   * @param {object} [options]
   * @param {PointerEvent} [options.event]  The triggering event.
   * @returns {Promise}
   * @protected
   */
  async _onAction(target, action, { event }={}) {
    const customEvent = new CustomEvent("effect", {
      bubbles: true,
      cancelable: true,
      detail: action
    });
    if ( target.dispatchEvent(customEvent) === false ) return;

    if ( action === "toggleCondition" ) {
      return this._onToggleCondition(target.closest("[data-condition-id]")?.dataset.conditionId, { event });
    }

    const dataset = target.closest("[data-effect-id]")?.dataset;
    const effect = this.getEffect(dataset);
    if ( !effect ) return;

    switch ( action ) {
      case "delete":
        await effect.deleteDialog({ sheet: this.#app }, { render: false });
        return this.#app.render();
      case "duplicate":
        return effect.clone({ name: _loc("DOCUMENT.CopyOf", { name: effect.name }) }, { save: true });
      case "edit":
        return this.#app._openDocumentSheet(effect);
      case "favorite":
        return this.document.system.addFavorite({
          type: "effect", id: foundry.utils.buildRelativeUuid(effect, this.document)
        });
      case "toggle":
        return effect.update({ disabled: !effect.disabled });
      case "toggleExpand":
        return this._onToggleExpand(target, { effect });
      case "unfavorite":
        return this.document.system.removeFavorite(foundry.utils.buildRelativeUuid(effect, this.document));
    }
  }

  /* -------------------------------------------- */

  /**
   * Highlight the sources of a given condition when hovering.
   * @param {PointerEvent} event  The hover event.
   * @protected
   */
  _onHoverCondition({ currentTarget, type }) {
    this.querySelectorAll(".highlighted").forEach(el => el.classList.remove("highlighted"));
    if ( type === "pointerleave" ) return;
    for ( const effect of this.document.getStatusSources(currentTarget.dataset.conditionId) ) {
      const row = this.querySelector(`[data-uuid="${effect.uuid}"]`)
        ?? this.querySelector(`[data-condition-id="${effect.system.type}"]`);
      if ( row !== currentTarget ) row?.classList.add("highlighted");
    }
  }

  /* -------------------------------------------- */

  /**
   * Handle toggling a condition.
   * @param {string} conditionId            The condition identifier.
   * @param {object} [options]
   * @param {PointerEvent} [options.event]  The triggering event.
   * @returns {Promise}
   * @protected
   */
  async _onToggleCondition(conditionId, { event }={}) {
    const options = { sheet: this.app };
    if ( ActiveEffect.implementation._manageCondition(event, this.document, conditionId, options) ) return;
    return this.document.toggleStatusEffect(conditionId, { levels: event?.type === "contextmenu" ? -1 : 1 });
  }

  /* -------------------------------------------- */

  /**
   * Handle toggling an effects's in-line description.
   * @param {HTMLElement} target               The action target.
   * @param {object} [options]
   * @param {ActiveEffect5e} [options.effect]  The effect instance, otherwise it will be inferred from the target.
   * @protected
   */
  async _onToggleExpand(target, { effect }={}) {
    const row = target.closest("[data-uuid]");
    const icon = row.querySelector('[data-action="toggleExpand"] > i');
    const summary = row.querySelector(":scope > .item-description > .wrapper");
    const { uuid } = row.dataset;
    effect ??= await fromUuid(uuid);
    if ( !effect ) return;

    const expanded = this.app.expandedSections.get(`effects.${effect.id}`);
    if ( expanded ) {
      summary.parentElement.addEventListener("transitionend", () => {
        if ( row.classList.contains("collapsed") ) summary.querySelector(".item-summary")?.remove();
      }, { once: true });
      this.app.expandedSections.set(`effects.${effect.id}`, false);
    } else {
      const context = await effect.getPreviewContext({ secrets: effect.isOwner });
      const template = "systems/dnd5e/templates/effects/parts/effect-summary.hbs";
      const content = await foundry.applications.handlebars.renderTemplate(template, context);
      summary.querySelectorAll(".item-summary").forEach(el => el.remove());
      summary.insertAdjacentHTML("beforeend", content);
      await new Promise(resolve => requestAnimationFrame(resolve));
      this.app.expandedSections.set(`effects.${effect.id}`, true);
    }

    row.classList.toggle("collapsed", expanded);
    icon.classList.toggle("fa-compress", !expanded);
    icon.classList.toggle("fa-expand", expanded);
  }

  /* -------------------------------------------- */

  /**
   * Create a new effect.
   * @param {HTMLElement} target  Button that triggered this action.
   * @returns {Promise<ActiveEffect5e>}
   */
  async _onCreate(target) {
    foundry.utils.logCompatibilityWarning(
      "`EffectsElement#_onCreate` method is no longer supported.",
      { since: "DnD5e 6.0", until: "DnD5e 6.2" }
    );
    const li = target.closest("li");
    const isActor = this.document instanceof Actor;
    const isEnchantment = li.dataset.effectType.startsWith("enchantment");
    return this.document.createEmbeddedDocuments("ActiveEffect", [{
      type: isEnchantment ? "enchantment" : "base",
      name: isActor ? _loc("DND5E.EFFECT.New") : this.document.name,
      icon: isActor ? "icons/svg/aura.svg" : this.document.img,
      origin: isEnchantment ? undefined : this.document.uuid,
      "duration.rounds": li.dataset.effectType === "temporary" ? 1 : undefined,
      disabled: ["inactive", "enchantmentInactive"].includes(li.dataset.effectType),
      system: {
        magical: !isActor && this.document.system.properties?.has("mgc")
      }
    }]);
  }

  /* -------------------------------------------- */

  /**
   * Handle clicking an effect's source.
   * @param {PointerEvent} event  The triggering event.
   * @protected
   */
  async _onClickEffectSource(event) {
    const { uuid } = event.currentTarget.dataset;
    const doc = await fromUuid(uuid);
    if ( !doc ) return;
    if ( !doc.testUserPermission(game.user, "LIMITED") ) {
      ui.notifications.warn("DND5E.DocumentViewWarn", { localize: true });
      return;
    }
    doc.sheet.render(true);
  }

  /* -------------------------------------------- */
  /*  Helpers                                     */
  /* -------------------------------------------- */

  /**
   * Fetch an effect from this document, or any embedded items if this document is an actor.
   * @param {object} data
   * @param {string} data.effectId    ID of the effect to fetch.
   * @param {string} [data.parentId]  ID of the parent item containing the effect.
   * @returns {ActiveEffect5e}
   */
  getEffect({ effectId, parentId }={}) {
    if ( !parentId ) return this.document.effects.get(effectId);
    return this.document.items.get(parentId).effects.get(effectId);
  }

  /* -------------------------------------------- */

  /**
   * Handle a drop event for an existing embedded Active Effect to sort that Active Effect relative to its siblings.
   * @param {DragEvent} event        The initiating drop event.
   * @param {ActiveEffect5e} effect  The dropped Active Effect document.
   * @returns {Promise<ActiveEffect5e[]>|void}
   */
  static sortActiveEffect(event, effect) {
    const effects = effect.item ? effect.item.effects : effect.actor?.effects;
    if ( !effects ) return;
    const source = effects.get(effect.id);

    // Confirm the drop target
    const dropTarget = event.target.closest("[data-effect-id]");
    if ( !dropTarget ) return;
    const target = effects.get(dropTarget.dataset.effectId);
    if ( !target || (source.id === target.id) ) return;

    // Identify sibling items based on adjacent HTML elements
    const siblings = [];
    const onItem = event.target.closest(".item.sheet");
    for ( const element of dropTarget.parentElement.children ) {
      const { effectId: siblingId, parentId } = element.dataset;
      if ( siblingId && (siblingId !== source.id) && (onItem || (parentId === effect.item?.id)) ) {
        siblings.push(effects.get(siblingId));
      }
    }

    // Perform the sort
    const sortUpdates = foundry.utils.performIntegerSort(source, { target, siblings });
    const updateData = sortUpdates.map(u => {
      const update = u.update;
      update._id = u.target._id;
      return update;
    });

    // Perform the update
    return effect.parent.updateEmbeddedDocuments("ActiveEffect", updateData);
  }
}
