import ActivitySheet from "./activity-sheet.mjs";

/**
 * Sheet for the forward activity.
 */
export default class ForwardSheet extends ActivitySheet {

  /** @inheritDoc */
  static DEFAULT_OPTIONS = {
    classes: ["forward-activity"]
  };

  /* -------------------------------------------- */

  /** @inheritDoc */
  static PARTS = {
    ...super.PARTS,
    activation: {
      template: "systems/dnd5e/templates/activity/forward-activation.hbs",
      templates: [
        "systems/dnd5e/templates/activity/parts/activity-consumption.hbs"
      ]
    },
    effect: {
      template: "systems/dnd5e/templates/activity/forward-effect.hbs"
    }
  };

  /* -------------------------------------------- */
  /*  Rendering                                   */
  /* -------------------------------------------- */

  /** @inheritDoc */
  async _prepareActivationContext(context, options) {
    context = await super._prepareActivationContext(context, options);
    context.showConsumeSpellSlot = false;
    context.showScaling = true;
    if ( !this.activity._source.activation.override && !this.activity.isRider ) {
      context.data.activation = this.activity.activation;
      context.disabled.activation = true;
    }
    return context;
  }

  /* -------------------------------------------- */

  /** @inheritDoc */
  async _prepareEffectContext(context, options) {
    context = await super._prepareEffectContext(context, options);
    const { activity: activityRef, item: itemRef } = this.activity._source.forward;
    const target = this.activity.forward.item;
    const getActivities = item => (item?.system.activities?.contents ?? [])
      .filter(a => (a.type !== "forward") && (CONFIG.DND5E.activityTypes[a.type] !== false));

    context.items = { placeholder: _loc("DND5E.CONSUMPTION.Target.ThisItem") };
    if ( this.item.isEmbedded ) {
      context.showHint = false;
      context.items.options = [
        { value: "", label: context.items.placeholder },
        { rule: true },
        ...this.item.actor.items
          .filter(i => (i !== this.item) && getActivities(i).length)
          .map(i => ({ value: i.id, label: i.name }))
      ];
      if ( itemRef ) {
        const id = target === this.item ? "" : target?.id;
        const option = context.items.options.find(o => !o.rule && (o.value === id));
        // Restore the raw value as the option value, otherwise saving the activity will rewrite the reference from its
        // original form to an item ID and lose portability.
        if ( option ) option.value = itemRef;
        else context.items.options.push({ value: itemRef, label: itemRef });
      }
    }
    if ( target ) {
      context.activities = {
        options: getActivities(target).map(activity => ({ value: activity.id, label: activity.name }))
      };
      if ( activityRef && !context.activities.options.find(o => o.value === activityRef) ) {
        context.activities.options.push({ value: activityRef, label: activityRef });
      }
    }

    return context;
  }

  /* -------------------------------------------- */

  /** @inheritDoc */
  async _prepareIdentityContext(context, options) {
    context = await super._prepareIdentityContext(context, options);
    context.behaviorFields = [];
    return context;
  }

  /* -------------------------------------------- */

  /**
   * Prepare the tab information for the sheet.
   * @returns {Record<string, Partial<ApplicationTab>>}
   * @protected
   */
  _getTabs() {
    return this._markTabs({
      identity: {
        id: "identity", group: "sheet", icon: "fa-solid fa-tag",
        label: "DND5E.ACTIVITY.SECTIONS.Identity"
      },
      activation: {
        id: "activation", group: "sheet", icon: "fa-solid fa-clapperboard",
        label: "DND5E.ACTIVITY.SECTIONS.Activation"
      },
      effect: {
        id: "effect", group: "sheet", icon: "fa-solid fa-sun",
        label: "DND5E.ACTIVITY.SECTIONS.Effect"
      }
    });
  }

  /* -------------------------------------------- */
  /*  Form Submission                             */
  /* -------------------------------------------- */

  /** @inheritDoc */
  _prepareSubmitData(event, formData) {
    const submitData = super._prepareSubmitData(event, formData);
    const forward = this.#normalizeActivityUuid(foundry.utils.getProperty(submitData, "forward.activity"));
    const item = foundry.utils.getProperty(submitData, "forward.item");
    if ( forward ) submitData.forward = forward;
    else if ( (item !== undefined) && (item !== (this.activity._source.forward.item ?? "")) ) {
      foundry.utils.setProperty(submitData, "forward.activity", "");
    }
    return submitData;
  }

  /* -------------------------------------------- */
  /*  Helpers                                     */
  /* -------------------------------------------- */

  /**
   * Normalize a pasted activity UUID to the appropriate (activity, item) tuple. In all cases we only ever store the
   * activity ID, never its UUID. We transform the item reference based on where the activity is located.
   * @param {string} [uuid]
   * @returns {{ item: string, activity: string }|void}
   */
  #normalizeActivityUuid(uuid) {
    const { type, id: activity, uuid: activityUuid } = foundry.utils.parseUuid(uuid, {
      relative: this.item.actor ?? this.item
    }) ?? {};
    if ( type !== "Activity" ) return;
    const itemUuid = activityUuid.split(".").slice(0, -2).join(".");
    const item = fromUuidSync(itemUuid, { strict: false });
    // Case 1 - The activity is on this item. The item reference is normalized to blank.
    if ( item === this.item ) return { activity, item: "" };
    // Case 2 - The activity is on an item on the same actor. The item reference is normalized to a bare ID.
    if ( this.item.actor && (item?.parent === this.item.actor) ) return { activity, item: item.id };
    // Case 3 - The activity is on some other item. We store the full item UUID.
    return { activity, item: itemUuid };
  }
}
