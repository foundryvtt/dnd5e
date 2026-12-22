import { formatNumber, getPluralLocalizationKey } from "../../../utils.mjs";
import AdvancementManager from "../../advancement/advancement-manager.mjs";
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
      rollScores: AbilityAssignmentDialog.#onRollScores,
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
   * Number of points adjusted to take into account additional abilities.
   * @type {number}
   */
  get effectivePoints() {
    const additionalAbilities = Math.max(
      0, Object.keys(CONFIG.DND5E.abilities).length - CONFIG.DND5E.abilityAssignment.array.scores.length
    );
    return CONFIG.DND5E.abilityAssignment.points.points
      + (additionalAbilities * CONFIG.DND5E.abilityAssignment.points.additionalPoints);
  }

  /* -------------------------------------------- */

  /**
   * List of scores adjusted to take into account additional abilities.
   * @type {Array<number>}
   */
  get effectiveScores() {
    const abilityCount = Object.keys(CONFIG.DND5E.abilities).length;
    const scores = Array.from(CONFIG.DND5E.abilityAssignment.array.scores);
    if ( scores.length < abilityCount ) {
      Array.fromRange(abilityCount - scores.length)
        .forEach(() => scores.push(CONFIG.DND5E.abilityAssignment.array.additionalScore));
      scores.sort((lhs, rhs) => rhs - lhs);
    }
    return scores;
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
    const methodConfig = CONFIG.DND5E.abilityAssignment[context.source.advancement.abilities.method];
    if ( methodConfig ) context.method = { ...methodConfig, id: context.source.advancement.abilities.method };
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
    const { assignments } = context.source.advancement.abilities;
    const abilities = Object.entries(CONFIG.DND5E.abilities);
    const scores = this.effectiveScores;
    const chosen = new Set(Object.values(assignments));
    context.scores = abilities.map(([key, config]) => ({
      ...config, key,
      values: scores.map((a, index) => ({
        index,
        checked: index === assignments[key],
        chosen: chosen.has(index),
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
    const { method, rolls } = this.document.system.advancement.abilities;
    context.buttons = method ? [{
      label: "DND5E.ABILITY.Assignment.Action.ChooseAnotherMethod",
      type: "reset"
    }, {
      disabled: (method === "random") && !rolls.length,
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
        .format(this.effectiveScores.map(s => formatNumber(s))),
      count: formatNumber(Object.values(CONFIG.DND5E.abilities).length, { words: true }),
      formula: CONFIG.DND5E.abilityAssignment.random.formula,
      points: this.effectivePoints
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
    const { assignments } = context.source.advancement.abilities;
    const config = CONFIG.DND5E.abilityAssignment.points;
    const sortedKeys = Object.keys(config.costs).map(k => Number(k)).sort((lhs, rhs) => lhs - rhs);
    const minScore = sortedKeys.shift();
    const maxScore = sortedKeys.pop();

    context.points = { max: this.effectivePoints };
    context.points.spent = Object.values(assignments).reduce((s, v) => s + config.costs[minScore + v] ?? 0, 0);
    context.points.remaining = context.points.max - context.points.spent;
    context.points.pct = context.points.remaining / context.points.max * 100;

    context.scores = Object.entries(CONFIG.DND5E.abilities).map(([key, abilityConfig]) => {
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
    const { assignments, rolls } = context.source.advancement.abilities;
    context.rolls = rolls.map((r, index) => {
      let roll;
      try {
        roll = CONFIG.Dice.BasicRoll.fromData(JSON.parse(r));
      } catch {
        return null;
      }
      const results = roll.dice.flatMap(t => t.results.map(r => ({
        classes: t.getResultCSS(r).filterJoin(" "),
        result: t.getResultLabel(r)
      })));
      return { index, roll, results };
    });

    const sortedRolls = context.rolls.toSorted((lhs, rhs) => (rhs?.roll.total ?? 0) - (lhs?.roll.total ?? 0));
    const chosen = new Set(Object.values(assignments));
    context.scores = Object.entries(CONFIG.DND5E.abilities).map(([key, config]) => ({
      ...config, key,
      values: sortedRolls.map(r => r ? {
        checked: r.index === assignments[key],
        chosen: chosen.has(r.index),
        index: r.index,
        number: formatNumber(r.roll.total)
      } : null)
    }));

    context.allowReroll = game.user.isGM || dnd5e.settings.allowAbilityRerolls;
    context.rollRequired = context.rolls.length < context.scores.length;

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
      "system.advancement.abilities": {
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
    if ( input?.name?.startsWith("system.advancement.abilities.assignments.") ) {
      const key = input.name.replace("system.advancement.abilities.assignments.", "");
      const value = Number(event.target.value);
      const otherChecked = Object.entries(this.document.system._source.advancement.abilities.assignments)
        .find(([k, v]) => (k !== key) && (v === value));
      if ( otherChecked ) foundry.utils.setProperty(
        submitData,
        `system.advancement.abilities.assignments.${otherChecked[0]}`,
        this.document.system._source.advancement.abilities.assignments[key] ?? null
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

      const abilities = this.document.system._source.advancement.abilities;
      const updates = {};
      switch ( abilities.method ) {
        case "array":
          for ( const [key, index] of foundry.utils.objectEntries(abilities.assignments) ) {
            updates[`system.abilities.${key}.value`] = this.effectiveScores[index] ?? 0;
          }
          break;
        case "points":
          const minScore = Object.keys(CONFIG.DND5E.abilityAssignment.points.costs)
            .reduce((min, score) => (Number(score) < min ? Number(score) : min), Infinity);
          for ( const [key] of foundry.utils.objectEntries(CONFIG.DND5E.abilities) ) {
            updates[`system.abilities.${key}.value`] = minScore + (abilities.assignments[key] ?? 0);
          }
          break;
        case "random":
          for ( const [key, index] of foundry.utils.objectEntries(abilities.assignments) ) {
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
      if ( !dnd5e.settings.disableAdvancements ) this.#runASIAdvancement();
      this.close();
    }

    return result;
  }

  /* -------------------------------------------- */

  /**
   * Rerun any ASI advancement on Background or Species if player added those first.
   */
  #runASIAdvancement() {
    const background = this.document.itemTypes.background[0];
    const species = this.document.itemTypes.race[0];
    if ( !background && !species ) return;

    const manager = new AdvancementManager(this.document, { automaticApplication: true });
    const addSteps = item => manager.steps.push(
      ...AdvancementManager.flowsForLevel(manager.clone.items.get(item.id), 0)
        .filter(flow => flow.advancement.type === "AbilityScoreImprovement")
        .map(flow => {
          flow.advancement.updateSource({ value: { assignments: null, type: null } });
          return { flow, type: "forward" };
        })
    );
    if ( background ) addSteps(background);
    if ( species ) addSteps(species);
    if ( manager.steps.length ) manager.render(true);
  }

  /* -------------------------------------------- */
  /*  Event Listeners and Handlers                */
  /* -------------------------------------------- */

  /**
   * Handle increasing or decreasing an ability score when using Point Costs method.
   * @this {AbilityAssignmentDialog}
   * @type {ApplicationClickAction}
   */
  static async #onBuyScore(event, target) {
    const increase = target.dataset.action === "increaseScore";
    const key = target.closest("[data-key]").dataset.key;
    const current = this.document.system._source.advancement.abilities.assignments[key] ?? 0;
    this.document.update({ [`system.advancement.abilities.assignments.${key}`]: increase ? current + 1 : current - 1 });
  }

  /* -------------------------------------------- */

  /**
   * Handle rolling ability scores when using Random Generation method.
   * @this {AbilityAssignmentDialog}
   * @type {ApplicationClickAction}
   */
  static async #onRollScores(event, target) {
    const { rolls } = this.document.system.advancement.abilities;
    const abilityCount = Object.keys(CONFIG.DND5E.abilities).length;
    const isReroll = (rolls.length >= abilityCount) && (game.user.isGM || dnd5e.settings.allowAbilityRerolls);
    const rollCount = abilityCount - rolls.length;
    if ( !rollCount && !isReroll ) return;

    target.disabled = true;
    try {
      const newRolls = await CONFIG.Dice.BasicRoll.build({
        event,
        hookNames: ["abilityGeneration"],
        rolls: Array.fromRange(isReroll ? abilityCount : rollCount)
          .map(() => ({ parts: [CONFIG.DND5E.abilityAssignment.random.formula] })),
        subject: this.document
      }, {
        configure: false
      }, {
        data: {
          speaker: ChatMessage.implementation.getSpeaker({ actor: this.document }),
          flavor: _loc("DND5E.ABILITY.Assignment.RandomGeneration.MessageFlavor")
        }
      });
      if ( !newRolls.length ) return;

      const updateData = {
        rolls: (isReroll || !rolls.length) ? newRolls
          : [...this.document.system.toObject().advancement.abilities.rolls, ...newRolls]
      };
      if ( isReroll ) updateData.assignments = _replace({});
      this.document.update({ "system.advancement.abilities": updateData });
    } finally {
      target.disabled = false;
    }
  }

  /* -------------------------------------------- */

  /**
   * Handle selecting a specific assignment method.
   * @this {AbilityAssignmentDialog}
   * @type {ApplicationClickAction}
   */
  static async #onSelectMethod(event, target) {
    this.document.update({
      "system.advancement.abilities.method": target.closest("[data-method]")?.dataset?.method
    });
  }
}
