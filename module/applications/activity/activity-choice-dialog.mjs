import { localizedKeybinding } from "../../utils.mjs";
import Application5e from "../api/application.mjs";

/**
 * @import { ActivityChoiceDialogContext } from "./_types.mjs";
 */

/**
 * Dialog for choosing an activity to use on an Item.
 * @param {Item5e} item                         The Item whose activities are being chosen.
 * @param {ApplicationConfiguration} [options]  Application configuration options.
 */
export default class ActivityChoiceDialog extends Application5e {
  constructor(item, options={}) {
    super(options);
    this.#item = item;
  }

  /* -------------------------------------------- */

  /** @override */
  static DEFAULT_OPTIONS = {
    classes: ["activity-choice"],
    actions: {
      choose: ActivityChoiceDialog.#onChooseActivity,
      showControls: ActivityChoiceDialog.#onShowControls
    },
    position: {
      width: 350
    }
  };

  /* -------------------------------------------- */

  static PARTS = {
    activities: {
      template: "systems/dnd5e/templates/activity/activity-choices.hbs"
    }
  };

  /* -------------------------------------------- */
  /*  Properties                                  */
  /* -------------------------------------------- */

  /**
   * The chosen activity.
   * @type {Activity|null}
   */
  get activity() {
    return this.#activity ?? null;
  }

  #activity;

  /* -------------------------------------------- */

  /**
   * The user event when an activity is chosen.
   * @type {PointerEvent|null}
   */
  get event() {
    return this.#event ?? null;
  }

  #event;

  /* -------------------------------------------- */

  /**
   * The Item whose activities are being chosen.
   * @type {Item5e}
   */
  get item() {
    return this.#item;
  }

  #item;

  /* -------------------------------------------- */

  /** @override */
  get title() {
    return this.#item.name;
  }

  /* -------------------------------------------- */
  /*  Rendering                                   */
  /* -------------------------------------------- */

  /** @inheritDoc */
  _configureRenderOptions(options) {
    super._configureRenderOptions(options);
    if ( options.isFirstRender ) options.window.icon ||= this.#item.img;
  }

  /* -------------------------------------------- */

  /** @inheritDoc */
  async _prepareContext(options) {
    let controlHint;
    const key = localizedKeybinding("skipDialogNormal");
    if ( game.settings.get("dnd5e", "controlHints") && key ) {
      controlHint = _loc("DND5E.Controls.Activity.FastForwardHint", { key });
      controlHint = controlHint.replace(
        "<left-click>",
        `<img src="systems/dnd5e/icons/svg/mouse-left.svg" alt="${_loc("DND5E.Controls.LeftClick")}">`
      );
    }
    const activities = this.#item.system.activities
      .filter(a => a.canUse)
      .map(this._prepareActivityContext.bind(this))
      .sort((a, b) => a.sort - b.sort);
    return {
      ...await super._prepareContext(options),
      controlHint, activities
    };
  }

  /* -------------------------------------------- */

  /**
   * Prepare rendering context for a given activity.
   * @param {Activity} activity  The activity.
   * @returns {ActivityChoiceDialogContext}
   * @protected
   */
  _prepareActivityContext(activity) {
    const { id, name, img, sort } = activity;
    const uses = activity.uses?.max ? { value: activity.uses.value, max: activity.uses.max } : null;
    return { id, name, img, sort, uses };
  }

  /* -------------------------------------------- */
  /*  Event Listeners and Handlers                */
  /* -------------------------------------------- */

  /**
   * Handle choosing an activity.
   * @this {ActivityChoiceDialog}
   * @param {PointerEvent} event  The triggering click event.
   * @param {HTMLElement} target  The activity button that was clicked.
   */
  static async #onChooseActivity(event, target) {
    const { activityId } = target.dataset;
    this.#activity = this.#item.system.activities.get(activityId);
    this.#event = event;
    this.close();
  }

  /* -------------------------------------------- */

  /**
   * Show the dnd5e controls reference.
   * @this {ActivityChoiceDialog}
   */
  static #onShowControls() {
    new foundry.applications.sidebar.apps.ControlsConfig({ initialCategory: "system" }).render({ force: true });
  }

  /* -------------------------------------------- */
  /*  Factory Methods                             */
  /* -------------------------------------------- */

  /**
   * Display the activity choice dialog.
   * @param {Item5e} item                         The Item whose activities are being chosen.
   * @param {ApplicationConfiguration} [options]  Application configuration options.
   * @param {ApplicationV2} [options.sheet]       The sheet to render this dialog a child of.
   * @returns {Promise<{ activity: Activity, [event]: PointerEvent }|null>}  The chosen activity & click event, or null
   *                                                                         if the dialog was dismissed.
   */
  static create(item, { sheet, ...options }={}) {
    return new Promise(resolve => {
      const dialog = new this(item, options);
      dialog.addEventListener("close", () => {
        resolve(dialog.activity ? { activity: dialog.activity, event: dialog.event } : null);
      }, { once: true });
      if ( sheet ) sheet._renderChild(dialog);
      else dialog.render({ force: true });
    });
  }
}
