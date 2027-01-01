import { localizedKeybinding } from "../../utils.mjs";
import ItemMessageData from "./item-message-data.mjs";
import { ActorDeltasField } from "./fields/deltas-field.mjs";
import SourceReferenceField from "./fields/source-reference-field.mjs";
import TargetsField from "./fields/targets-field.mjs";

const {
  ArrayField, BooleanField, DocumentIdField, HTMLField, NumberField, ObjectField, SchemaField, StringField
} = foundry.data.fields;

/**
 * @import { ActivityUsageChatButton } from "../../documents/activity/_types.mjs";
 * @import { UsageMessageSystemData } from "./_types.mjs";
 */

/**
 * Data stored in a usage chat message.
 * @extends {ItemMessageData<UsageMessageSystemData>}
 * @mixes UsageMessageSystemData
 */
export default class UsageMessageData extends ItemMessageData {

  /* -------------------------------------------- */
  /*  Model Configuration                         */
  /* -------------------------------------------- */

  /** @inheritDoc */
  static defineSchema() {
    return {
      ...super.defineSchema(),
      activity: new SourceReferenceField({
        chatFlavor: new HTMLField(),
        uuid: new StringField({ blank: false, nullable: true, required: true })
      }),
      buttons: new ArrayField(new SchemaField({
        action: new StringField({ blank: false, required: true }),
        canGroup: new BooleanField(),
        dataset: new ObjectField(),
        icon: new StringField(),
        label: new SchemaField({
          hidden: new StringField(),
          short: new StringField(),
          value: new StringField()
        }),
        skippable: new BooleanField(),
        visibility: new StringField({ choices: ["all", "creator", "gm"], initial: "creator", required: true })
      })),
      cause: new StringField(),
      concentration: new DocumentIdField({ required: false }),
      deltas: new ActorDeltasField({}, { initial: null, nullable: true }),
      effects: new ArrayField(new StringField({ blank: false })),
      scaling: new SchemaField({
        base: new NumberField({ integer: true, initial: 1 }),
        increase: new NumberField({ integer: true, min: 0, initial: 0 }),
        step: new NumberField({ integer: true, positive: true, initial: 1 })
      })
    };
  }

  /* -------------------------------------------- */

  /** @inheritDoc */
  static metadata = Object.freeze(foundry.utils.mergeObject(super.metadata, {
    actions: {
      showControls: UsageMessageData.#showControls
    },
    template: "systems/dnd5e/templates/chat/usage-card.hbs"
  }, { inplace: false }));

  /* -------------------------------------------- */
  /*  Properties                                  */
  /* -------------------------------------------- */

  /**
   * The actor for the chat message.
   * @type {Actor5e}
   */
  get actor() {
    return this.parent.getAssociatedActor();
  }

  /* -------------------------------------------- */

  /**
   * The message's currently configured targets.
   * @type {(TokenDocument5e|Actor5e)[]|void}
   */
  get evaluatedTargets() {
    const { checked, mode } = this.parent._targetState;
    if ( !mode ) return;
    if ( mode === "selected" ) return canvas.tokens?.controlled;
    const targets = this.targets.map(descriptor => {
      if ( checked.get(descriptor.token) === false ) return null;
      const { actor, token } = TargetsField.resolve(descriptor);
      return token?.document ?? actor;
    }).filter(t => t?.isOwner);
    if ( !targets.length && !game.user.isGM ) return canvas.tokens?.controlled;
    return targets;
  }

  /* -------------------------------------------- */

  /**
   * Marshal all the rolled outcomes of this usage.
   * @type {Map<string, "failure"|"success">}
   */
  get outcomes() {
    if ( this.#outcomes ) return this.#outcomes;
    const outcomes = new Map();
    const like = CONFIG.DND5E.activityTypes[this.activity.type]?.documentClass?.metadata.like;
    const rolls = [
      ...this.parent.getAssociatedRolls(this.activity.type),
      ...(like ? this.parent.getAssociatedRolls(like) : [])
    ].sort((lhs, rhs) => lhs.timestamp - rhs.timestamp);
    for ( const message of rolls ) {
      const [roll] = message.rolls;
      if ( !(roll instanceof CONFIG.Dice.D20Roll) ) continue;
      const uuid = message.getAssociatedToken()?.uuid;
      if ( !uuid ) continue;
      if ( roll.isSuccess || message.system.forceSuccess ) outcomes.set(uuid, "success");
      else if ( roll.isFailure ) outcomes.set(uuid, "failure");
    }
    return this.#outcomes = outcomes;
  }

  #outcomes;

  /* -------------------------------------------- */

  /** @override */
  get rendersSummaries() {
    return true;
  }

  /* -------------------------------------------- */

  /** @inheritDoc */
  get showIdentity() {
    return !!this.activity.name;
  }

  /* -------------------------------------------- */

  /**
   * The currently highlighted token.
   * @type {Token5e|null}
   */
  #highlighted = null;

  /* -------------------------------------------- */
  /*  Data Migration                              */
  /* -------------------------------------------- */

  /** @inheritDoc */
  static migrateData(source, options) {
    source = super.migrateData(source, options);

    if ( "spellLevel" in source ) {
      source.level = source.spellLevel;
      delete source.spellLevel;
    }
    if ( Number.isNumeric(source.scaling) ) source.scaling = { increase: source.scaling };

    return source;
  }

  /* -------------------------------------------- */
  /*  Methods                                     */
  /* -------------------------------------------- */

  /**
   * Retrieve this message's configured effects, pulling from the snapshot of any consumed items if necessary.
   * @returns {Promise<ActiveEffect5e[]>}
   */
  async getEffects() {
    const item = this.parent.getAssociatedItem();
    const effects = await Promise.all(this.effects.map(async uuid => {
      const effect = await fromUuid(uuid, { relative: item });
      if ( effect ) return effect;
      const { id, type } = foundry.utils.parseUuid(uuid, { relative: item }) ?? {};
      return (type === "ActiveEffect") ? item?.effects.get(id) : null;
    }));
    return effects.filter(_ => _);
  }

  /* -------------------------------------------- */

  /**
   * Perform operations when one of the descendent cards is created, updated, or deleted.
   * @param {ChatMessage5e} message  The descendent.
   * @returns {Promise}
   */
  async onDescendentRefresh(message) {
    // The descendent wasn't an outcome, it was some other action.
    if ( !dnd5e.documents.activity.UtilityActivity.isLike(this.activity.type, message.type) ) return;
    this.#outcomes = undefined;
    return Promise.all(this.parent.getAssociatedRolls("damage").map(m => ui.chat?.updateMessage(m)));
  }

  /* -------------------------------------------- */

  /**
   * Update targets based on roll outcomes.
   * @param {"all"|"failure"|"success"} outcome  The outcomes to gather.
   * @param {HTMLLIElement} element              The chat message element.
   */
  selectOutcomes(outcome, element) {
    if ( !canvas?.ready ) return;
    canvas.tokens.releaseAll();
    const outcomes = this.outcomes.entries().filter(([, o]) => outcome === "all" ? true : o === outcome);
    for ( const [uuid] of outcomes ) {
      const token = fromUuidSync(uuid)?.object;
      if ( token?.isVisible && token?.actor?.testUserPermission(game.user, "OWNER") ) {
        token.control({ releaseOthers: false });
      }
    }
    const targets = element.querySelector("recorded-targets");
    if ( targets ) targets.targetingMode = "selected";
  }

  /* -------------------------------------------- */
  /*  Rendering                                   */
  /* -------------------------------------------- */

  /** @override */
  _getButtonGroupContextOptions() {
    const { forwardAction } = ui.context.target.dataset;
    const activity = this.parent.getAssociatedActivity();
    if ( typeof activity?.onChatAction !== "function" ) return [];
    return this._prepareButtons()
      .filter(b => b.canGroup && !b.hidden && (b.action === forwardAction))
      .map(({ icon, index, label }) => ({
        icon,
        label: label.value,
        onClick: (event, group) => {
          group.dataset.index = index;
          return activity.onChatAction(event, group, this.parent);
        }
      }));
  }

  /* -------------------------------------------- */

  /** @inheritDoc */
  async _prepareContext(options) {
    if ( this.parent.content ) {
      return {
        content: await foundry.applications.ux.TextEditor.implementation.enrichHTML(this.parent.content, {
          rollData: this.parent.getRollData()
        })
      };
    }

    const context = await super._prepareContext(options);
    const activity = this.parent.getAssociatedActivity();
    context.activity = this.activity;
    if ( activity ) {
      context.buttons = this._prepareButtons();
      this._prepareButtonGroups(context);
      const key = localizedKeybinding("skipDialogNormal");
      if ( game.settings.get("dnd5e", "controlHints") && key
        && foundry.utils.iterateValues(context.buttonGroups ?? {}).some(g => g.entries.some(b => b.skippable)) ) {
        context.controlHint = _loc("DND5E.Controls.SkipDialogsHint", { key });
      }
    }
    if ( this.activity.name ) context.subtitle = this.activity.name;
    if ( game.settings.get("dnd5e", "chatCardSummary") ) {
      context.summaries = (await Promise.all(this.parent.getAssociatedRolls()
        .filter(m => m.visible)
        .map(async m => {
          const token = m.getAssociatedToken();
          return { html: await m.system.render({ summary: true }), id: m.id, token: token };
        })))
        .filter(s => s.html);
    }

    if ( !activity ) return context;
    const { targetPhase } = activity.metadata;
    context.showTargets = (targetPhase !== "post") && (this.effects.length || (targetPhase === "pre"));
    const allowPlayerApplication = this.targets?.some(t => TargetsField.resolve(t).token?.isOwner)
      || ((this.parent.author?.id === game.user.id) && (activity.target.affects.type === "self"));
    const canApply = game.user.isGM || (dnd5e.settings.allowPlayerEffectsTray && allowPlayerApplication);
    context.effects = canApply ? await this.getEffects() : [];
    return context;
  }

  /* -------------------------------------------- */

  /**
   * Render context for the buttons offered by the activity, with their visibility resolved for the viewing user.
   * @returns {object[]}
   * @protected
   */
  _prepareButtons() {
    const activity = this.parent.getAssociatedActivity();
    const isCreator = game.user.isGM || this.actor?.isOwner || this.parent.isAuthor;
    return this.buttons.map((button, index) => {
      const { action, visibility } = button;
      let hidden = visibility !== "all";
      if ( hidden ) {
        hidden = (visibility === "gm") && !game.user.isGM;
        hidden ||= !isCreator || activity?.shouldHideChatButton(button, this.parent);
      }
      const value = this.parent.shouldDisplayChallenge
        ? button.label.value
        : (button.label.hidden || button.label.value);
      return {
        ...button, hidden, index,
        dataset: { ...button.dataset, /** @deprecated */ action },
        label: { value, short: button.label.short }
      };
    });
  }

  /* -------------------------------------------- */

  /**
   * Prepare render context for button groups.
   * @param {object} context  Render context.
   * @protected
   */
  _prepareButtonGroups(context) {
    context.buttonGroups = {};
    context.additionalButtons = {};
    const genericActions = ["placeTemplate", "consumeResource", "refundResource"];
    for ( const button of context.buttons ) {
      const { action, canGroup, hidden, icon, label } = button;
      if ( hidden ) continue;
      const group = context[genericActions.includes(action) ? "additionalButtons" : "buttonGroups"];
      group[action] ??= { icon, entries: [] };
      if ( canGroup ) {
        context.rows[action] ??= { icon, entries: [], label: `DND5E.CHATMESSAGE.Row.${action}` };
        context.rows[action].entries.push({ label: label.value });
        if ( group[action].entries.length ) {
          group[action].entries[0].singleton = false;
          continue;
        }
        group[action].entries.push({
          ...button,
          label: {
            short: `DND5E.CHATMESSAGE.Button.${action}.Short`,
            value: `DND5E.CHATMESSAGE.Button.${action}.Full`
          },
          singleton: true
        });
      } else {
        group[action].entries.push(button);
      }
    }
    if ( foundry.utils.isEmpty(context.buttonGroups) ) delete context.buttonGroups;
    if ( foundry.utils.isEmpty(context.additionalButtons) ) delete context.additionalButtons;
  }

  /* -------------------------------------------- */

  /** @inheritDoc */
  _onRender(element, options={}) {
    super._onRender(element, options);
    if ( this.parent.shouldDisplayChallenge ) element.dataset.displayChallenge = "";
    const activity = this.parent.getAssociatedActivity();
    activity?.onRenderChatCard(this.parent, element);
    element.addEventListener("pointerover", this.#onHoverInSummary.bind(this));
    element.addEventListener("pointerout", this.#onHoverOutSummary.bind(this));
  }

  /* -------------------------------------------- */
  /*  Event Listeners & Handlers                  */
  /* -------------------------------------------- */

  /** @inheritDoc */
  _onClickAction(event, target) {
    if ( event.button !== 0 ) return;
    this.parent.getAssociatedActivity()?.onChatAction(event, target, this.parent);
  }

  /* -------------------------------------------- */

  /**
   * Show the dnd5e controls reference.
   * @this {UsageMessageData}
   */
  static #showControls() {
    new foundry.applications.sidebar.apps.ControlsConfig({ initialCategory: "system" }).render({ force: true });
  }

  /* -------------------------------------------- */

  /**
   * Handle hovering over a summary element.
   * @param {PointerEvent} event  The triggering event.
   */
  #onHoverInSummary(event) {
    const { targetUuid } = event.target.closest(".card-summary[data-target-uuid]")?.dataset ?? {};
    if ( !canvas.ready || !targetUuid ) return;
    const token = fromUuidSync(targetUuid)?.object;
    if ( token && token._canHover(game.user, event) && token.visible ) {
      token._onHoverIn(event, { hoverOutOthers: true });
      this.#highlighted = token;
    }
  }

  /* -------------------------------------------- */

  /**
   * Handle hovering out a summary element.
   */
  #onHoverOutSummary() {
    this.#highlighted?._onHoverOut();
    this.#highlighted = null;
  }

  /* -------------------------------------------- */
  /*  Helpers                                     */
  /* -------------------------------------------- */

  /**
   * Retrieve the descriptor for the button that was clicked.
   * @param {HTMLElement} target  Button that was clicked.
   * @returns {ActivityUsageChatButton|void}
   */
  getButton(target) {
    return this.buttons[Number(target.dataset.index)];
  }
}
