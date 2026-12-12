import ForwardSheet from "../../applications/activity/forward-sheet.mjs";
import BaseForwardActivityData from "../../data/activity/forward-data.mjs";
import ActivityMixin from "./mixin.mjs";

/**
 * Activity for triggering another activity with modified consumption.
 */
export default class ForwardActivity extends ActivityMixin(BaseForwardActivityData) {
  /* -------------------------------------------- */
  /*  Model Configuration                         */
  /* -------------------------------------------- */

  /** @inheritDoc */
  static LOCALIZATION_PREFIXES = [...super.LOCALIZATION_PREFIXES, "DND5E.FORWARD"];

  /* -------------------------------------------- */

  /** @inheritDoc */
  static metadata = Object.freeze(
    foundry.utils.mergeObject(super.metadata, {
      type: "forward",
      img: "systems/dnd5e/icons/svg/activity/forward.svg",
      title: "DND5E.FORWARD.Title",
      hint: "DND5E.FORWARD.Hint",
      sheetClass: ForwardSheet
    }, { inplace: false })
  );

  /* -------------------------------------------- */
  /*  Activation                                  */
  /* -------------------------------------------- */

  /** @override */
  async use(usage={}, dialog={}, message={}) {
    const { activity, item } = this.forward;
    const { activity: activityRef, item: itemRef } = this._source.forward;
    if ( !item ) return ui.notifications.error("DND5E.FORWARD.Warning.ItemNotFound", { format: { target: itemRef } });
    if ( (activityRef && !activity) || (!activityRef && (item === this.item)) ) {
      return ui.notifications.error("DND5E.FORWARD.Warning.NoActivity", { localize: true });
    }

    const usageConfig = foundry.utils.mergeObject({
      cause: {
        activity: this.relativeUUID
      },
      consume: {
        resources: false,
        spellSlot: false
      }
    }, usage);

    if ( this._source.activation.override ) {
      message = foundry.utils.mergeObject({ data: { system: { activation: this.toObject().activation } } }, message);
    }

    return (activity ?? item).use(usageConfig, dialog, message);
  }
}
