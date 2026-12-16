import { formatNumber, getPluralLocalizationKey } from "../../../utils.mjs";
import DocumentSheet5e from "../../api/document-sheet.mjs";

/**
 * Application for determining initial ability scores for a character.
 */
export default class AbilityAssignmentDialog extends DocumentSheet5e {
  /** @override */
  static DEFAULT_OPTIONS = {
    actions: {
      decreaseScore: AbilityAssignmentDialog.#onBuyScore,
      increaseScore: AbilityAssignmentDialog.#onBuyScore,
      selectMethod: AbilityAssignmentDialog.#onSelectMethod
    },
    classes: ["ability-assignment"],
    form: {
      submitOnChange: true
    },
    position: {
      width: 720
    },
    sheetConfig: false
  };

  /* -------------------------------------------- */

  /** @override */
  static PARTS = {
    methods: {
      template: "systems/dnd5e/templates/actors/character/creation/ability-assignment-methods.hbs"
    },
    array: {
      template: "systems/dnd5e/templates/actors/character/creation/ability-assignment-array.hbs",
      templates: [
        "systems/dnd5e/templates/actors/character/creation/ability-assignment-scores.hbs"
      ]
    },
    points: {
      template: "systems/dnd5e/templates/actors/character/creation/ability-assignment-points.hbs"
    },
    random: {
      template: "systems/dnd5e/templates/actors/character/creation/ability-assignment-random.hbs",
      templates: [
        "systems/dnd5e/templates/actors/character/creation/ability-assignment-scores.hbs"
      ]
    },
    footer: {
      template: "templates/generic/form-footer.hbs"
    }
  };

  /* -------------------------------------------- */
  /*  Properties                                  */
  /* -------------------------------------------- */

  /**
   * Limited set of ability scores that are set at character creation.
   * @type {[string, AbilityConfiguration][]}
   */
  get abilityEntries() {
    return Object.entries(CONFIG.DND5E.abilities)
      .filter(([, config]) => config.improvement !== false);
  }

  /* -------------------------------------------- */

  /** @inheritDoc */
  get title() {
    return `${_loc("DND5E.ABILITY.Assignment.Title")}: ${this.document.name}`;
  }

  /* -------------------------------------------- */
  /*  Rendering                                   */
  /* -------------------------------------------- */

  /** @inheritDoc */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    context.source = this.document.system._source;
    const methodConfig = CONFIG.DND5E.abilityAssignment[context.source.progression.abilities.method];
    if ( methodConfig ) context.method = { ...methodConfig, id: context.source.progression.abilities.method };
    return context;
  }

  /* -------------------------------------------- */

  /** @inheritDoc */
  async _preparePartContext(partId, context, options) {
    context = await super._preparePartContext(partId, context, options);
    switch ( partId ) {
      case "array": return this._prepareArrayContext(context, options);
      case "footer": return this._prepareFooterContext(context, options);
      case "methods": return this._prepareMethodsContext(context, options);
      case "points": return this._preparePointsContext(context, options);
      case "random": return this._prepareRandomContext(context, options);
      default: return context;
    }
  }

  /* -------------------------------------------- */

  /**
   * Prepare rendering context for the Standard Array method.
   * @param {ApplicationRenderContext} context  Context being prepared.
   * @param {HandlebarsRenderOptions} options   Options which configure application rendering behavior.
   * @returns {ApplicationRenderContext}
   * @protected
   */
  async _prepareArrayContext(context, options) {
    const assignments = context.source.progression.abilities.assignments;
    context.scores = this.abilityEntries.map(([key, config]) => ({
      ...config, key,
      values: CONFIG.DND5E.abilityAssignment.array.scores.map((a, index) => ({
        index,
        checked: index === assignments[key],
        number: formatNumber(a)
      }))
    }));
    return context;
  }

  /* -------------------------------------------- */

  /**
   * Prepare rendering context for the footer buttons.
   * @param {ApplicationRenderContext} context  Context being prepared.
   * @param {HandlebarsRenderOptions} options   Options which configure application rendering behavior.
   * @returns {ApplicationRenderContext}
   * @protected
   */
  async _prepareFooterContext(context, options) {
    context.buttons = this.document.system.progression.abilities.method ? [{
      label: "DND5E.ABILITY.Assignment.Action.ChooseAnotherMethod",
      type: "reset"
    }, {
      label: "DND5E.ABILITY.Assignment.Action.FinalizeScores",
      type: "submit"
    }] : [];
    return context;
  }

  /* -------------------------------------------- */

  /**
   * Prepare rendering context for the method selection
   * @param {ApplicationRenderContext} context  Context being prepared.
   * @param {HandlebarsRenderOptions} options   Options which configure application rendering behavior.
   * @returns {ApplicationRenderContext}
   * @protected
   */
  async _prepareMethodsContext(context, options) {
    const hintData = {
      array: game.i18n.getListFormatter({ type: "unit" })
        .format(CONFIG.DND5E.abilityAssignment.array.scores.map(s => formatNumber(s))),
      count: formatNumber(
        Object.values(CONFIG.DND5E.abilities).filter(a => a.improvement !== false).length, { words: true }
      ),
      formula: CONFIG.DND5E.abilityAssignment.random.formula,
      points: CONFIG.DND5E.abilityAssignment.points.points
    };
    context.methods = Object.entries(CONFIG.DND5E.abilityAssignment).map(([key, config]) => ({
      ...config, key,
      hint: _loc(config.hint, hintData)
    }));
    return context;
  }

  /* -------------------------------------------- */

  /**
   * Prepare rendering context for the Point Cost method.
   * @param {ApplicationRenderContext} context  Context being prepared.
   * @param {HandlebarsRenderOptions} options   Options which configure application rendering behavior.
   * @returns {ApplicationRenderContext}
   * @protected
   */
  async _preparePointsContext(context, options) {
    const assignments = context.source.progression.abilities.assignments;
    const config = CONFIG.DND5E.abilityAssignment.points;
    const sortedKeys = Object.keys(config.costs).map(k => Number(k)).sort((lhs, rhs) => lhs - rhs);
    const minScore = sortedKeys.shift();
    const maxScore = sortedKeys.pop();

    context.points = { max: config.points };
    context.points.spent = Object.values(assignments).reduce((s, v) => s + config.costs[minScore + v] ?? 0, 0);
    context.points.remaining = context.points.max - context.points.spent;
    context.points.pct = context.points.remaining / context.points.max * 100;

    context.scores = this.abilityEntries.map(([key, abilityConfig]) => {
      const value = minScore + (assignments[key] ?? 0);
      const score = {
        ...abilityConfig, key, value,
        canDecrease: value > minScore,
        canIncrease: value < maxScore
      };
      const nextCost = score.canIncrease ? config.costs[value + 1] - (config.costs[value] ?? 0) : Infinity;
      score.cost = score.canIncrease ? _loc(
        getPluralLocalizationKey(nextCost, pr => `DND5E.ABILITY.Assignment.PointCost.Points.${pr}`),
        { number: nextCost }
      ) : _loc("DND5E.ABILITY.Assignment.PointCost.Maximum");
      if ( nextCost > context.points.remaining ) score.canIncrease = false;
      return score;
    });

    return context;
  }

  /* -------------------------------------------- */

  /**
   * Prepare rendering context for the Random Generation method.
   * @param {ApplicationRenderContext} context  Context being prepared.
   * @param {HandlebarsRenderOptions} options   Options which configure application rendering behavior.
   * @returns {ApplicationRenderContext}
   * @protected
   */
  async _prepareRandomContext(context, options) {
    const abilities = context.source.progression.abilities;
    context.rolls = abilities.rolls.map((r, index) => {
      let roll;
      try {
        roll = CONFIG.Dice.BasicRoll.fromData(JSON.parse(r));
      } catch {
        return null;
      }
      const results = roll.terms.flatMap(t => t.results.map(r => ({
        classes: t.getResultCSS(r).filterJoin(" "),
        result: t.getResultLabel(r)
      })));
      return { index, roll, results };
    });

    const sortedRolls = context.rolls.toSorted((lhs, rhs) => (rhs?.roll.total ?? 0) - (lhs?.roll.total ?? 0));
    context.scores = this.abilityEntries.map(([key, config]) => ({
      ...config, key,
      values: sortedRolls.map(r => r ? {
        checked: r.index === abilities.assignments[key],
        index: r.index,
        number: formatNumber(r.roll.total)
      } : null)
    }));
    return context;
  }

  /* -------------------------------------------- */
  /*  Form Handling                               */
  /* -------------------------------------------- */

  /** @inheritDoc */
  _attachFrameListeners() {
    super._attachFrameListeners();
    this.form.addEventListener("reset", this._onResetForm.bind(this, this.options.form));
  }

  /* -------------------------------------------- */

  /**
   * Handle resetting for an Application which uses the form element.
   * @param {ApplicationFormConfiguration} formConfig  The form configuration for which this handler is bound.
   * @param {Event} event                              The form reset event.
   * @returns {Promise<void>}
   * @protected
   */
  async _onResetForm(formConfig, event) {
    event.preventDefault();
    await this.document.update({
      "system.progression.abilities": {
        assignments: _replace({}),
        method: ""
      }
    });
  }

  /* ----------------------------------------- */

  /** @inheritDoc */
  _prepareSubmitData(event, form, formData, updateData) {
    const submitData = super._prepareSubmitData(event, form, formData, updateData);

    const input = event.target;
    if ( input?.name?.startsWith("system.progression.abilities.assignments.") ) {
      const key = input.name.replace("system.progression.abilities.assignments.", "");
      const value = Number(event.target.value);
      const otherChecked = Object.entries(this.document.system._source.progression.abilities.assignments)
        .find(([k, v]) => (k !== key) && (v === value));
      if ( otherChecked ) foundry.utils.setProperty(
        submitData,
        `system.progression.abilities.assignments.${otherChecked[0]}`,
        this.document.system._source.progression.abilities.assignments[key] ?? null
      );
    }

    return submitData;
  }

  /* ----------------------------------------- */

  /** @inheritDoc */
  async _processSubmitData(event, form, submitData, options) {
    const result = super._processSubmitData(event, form, submitData, options);

    // Finalize ability scores & close dialog
    if ( event.submitter?.type === "submit" ) {
      if ( !form.reportValidity() ) return result;

      const abilities = this.document.system._source.progression.abilities;
      const updates = {};
      switch ( abilities.method ) {
        case "array":
          for ( const [key, index] of Object.entries(abilities.assignments) ) {
            updates[`system.abilities.${key}.value`] = CONFIG.DND5E.abilityAssignment.array.scores[index] ?? 0;
          }
          break;
        case "points":
          const minScore = Object.keys(CONFIG.DND5E.abilityAssignment.points.costs)
            .reduce((min, score) => (Number(score) < min ? Number(score) : min), Infinity);
          for ( const [key] of this.abilityEntries ) {
            updates[`system.abilities.${key}.value`] = minScore + (abilities.assignments[key] ?? 0);
          }
          break;
        case "random":
          for ( const [key, index] of Object.entries(abilities.assignments) ) {
            let roll;
            try { roll = JSON.parse(abilities.rolls[index]); }
            catch { continue; }
            updates[`system.abilities.${key}.value`] = roll.total ?? 0;
          }
          break;
        default:
          return;
      }
      await this.document.update(updates);
      this.close();
    }

    return result;
  }

  /* -------------------------------------------- */
  /*  Event Listeners and Handlers                */
  /* -------------------------------------------- */

  /**
   * Handle increasing or decreasing an ability score when using point costs method.
   * @this {AbilityAssignmentDialog}
   * @type {ApplicationClickAction}
   */
  static async #onBuyScore(event, target) {
    const increase = target.dataset.action === "increaseScore";
    const key = target.closest("[data-key]").dataset.key;
    const current = this.document.system._source.progression.abilities.assignments[key] ?? 0;
    this.document.update({ [`system.progression.abilities.assignments.${key}`]: increase ? current + 1 : current - 1 });
  }

  /* -------------------------------------------- */

  /**
   * Handle selecting a specific assignment method.
   * @this {AbilityAssignmentDialog}
   * @type {ApplicationClickAction}
   */
  static async #onSelectMethod(event, target) {
    const update = { method: target.closest("[data-method]")?.dataset?.method };

    // If selected method is random and no saved rolls, perform the rolls
    const abilities = this.document.system.progression.abilities;
    if ( (update.method === "random") && !abilities.rolls.length ) {
      update.rolls = await CONFIG.Dice.BasicRoll.build({
        event,
        hookNames: ["abilityGeneration"],
        rolls: this.abilityEntries.map(() => ({ parts: [CONFIG.DND5E.abilityAssignment.random.formula] })),
        subject: this.document
      }, {
        configure: false
      }, {
        data: {
          speaker: ChatMessage.implementation.getSpeaker({ actor: this }),
          flavor: _loc("DND5E.ABILITY.Assignment.RandomGeneration.MessageFlavor")
        }
      });
      if ( !update.rolls ) return;
    }

    this.document.update({ "system.progression.abilities": update });
  }
}
