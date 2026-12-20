import { measureTokenDistance } from "../utils.mjs";

/**
 * Extend the base Token class to implement additional system-specific logic.
 */
export default class Token5e extends foundry.canvas.placeables.Token {

  /** @inheritDoc */
  static RENDER_FLAGS = {
    ...super.RENDER_FLAGS,
    // Elevation changes must also rescale the mesh, as tokens are scaled by their distance from the viewed level.
    refreshElevation: { propagate: ["refreshTooltip", "refreshMesh"] }
  };

  /* -------------------------------------------- */
  /** @type {HTMLDivElement|null} */
  #distanceLabelContainer = null;

  /**
   * Update the token ring when this token is targeted.
   * @param {User5e} user         The user whose targeting has changed.
   * @param {Token5e} token       The token that was targeted.
   * @param {boolean} targeted    Is the token targeted or not?
   */
  static onTargetToken(user, token, targeted) {
    if ( !targeted ) return;
    if ( !token.hasDynamicRing ) return;
    const color = Color.from(user.color);
    token.ring.flashColor(color, { duration: 500, easing: token.ring.constructor.easeTwoPeaks });
  }

  /* -------------------------------------------- */

  /** @inheritDoc */
  findMovementPath(waypoints, options) {

    // Normal behavior if token blocking is disabled or this actor is not a creature or cannot block
    if ( (game.settings.get("dnd5e", "movementAutomation") !== "full") || !this.document.actor?.system.isCreature
      || this.document.actor.statuses.intersects(CONFIG.DND5E.neverBlockStatuses) ) {
      return super.findMovementPath(waypoints, options);
    }

    // Get all grid spaces as waypoints so that running into a blocking token stops us immediately before it
    waypoints = this.document.getCompleteMovementPath(waypoints);

    // Drop all intermediate waypoints except those immediately before a blocking token
    const grid = this.document.parent.grid;
    waypoints = waypoints.filter((waypoint, i) => {
      return !waypoint.intermediate || this.layer.isOccupiedGridSpaceBlocking(grid.getOffset(waypoints[i + 1]), this);
    });
    return super.findMovementPath(waypoints, options);
  }

  /* -------------------------------------------- */

  /** @inheritDoc */
  _getDragConstrainOptions() {
    const unconstrainedMovement = game.user.isGM
      && ui.controls.controls.tokens.tools.unconstrainedMovement.active;
    return { ...super._getDragConstrainOptions(), ignoreTokens: unconstrainedMovement };
  }

  /* -------------------------------------------- */

  /** @inheritDoc */
  _getMovementCostFunction(options) {
    const costFunction = super._getMovementCostFunction(options);
    if ( game.settings.get("dnd5e", "movementAutomation") === "none" ) return costFunction;

    const ignoredDifficultTerrain = this.actor?.system.attributes?.movement?.ignoredDifficultTerrain ?? new Set();
    const ignoreDifficult = ["all", "nonmagical"].some(i => ignoredDifficultTerrain.has(i));
    const preview = options?.preview && canvas.visibility.tokenVision && !game.user.isGM;
    return (from, to, distance, segment) => {
      const cost = costFunction(from, to, distance, segment);

      // Terrain already difficult, no stacking
      if ( segment.terrain?.difficultTerrain ) return cost;

      // If ignoring all/nonmagical, don't consider tokens difficult terrain
      if ( ignoreDifficult ) return cost;

      // Check difficult due to occupied tokens
      if ( !this.layer.isOccupiedGridSpaceDifficult(to, this, { preview }) ) return cost;

      // Difficult terrain due to occupied grid space
      return cost + distance;
    };
  }

  /* -------------------------------------------- */

  /** @inheritDoc */
  constrainMovementPath(waypoints, options) {
    let { preview=false, ignoreTokens=false } = options; // Custom constrain option to ignore tokens

    ignoreTokens ||= game.settings.get("dnd5e", "movementAutomation") !== "full";
    ignoreTokens ||= !this.actor?.system.isCreature;
    ignoreTokens ||= this.actor?.statuses?.intersects(CONFIG.DND5E.neverBlockStatuses);

    // Ignore tokens if path contains resize
    ignoreTokens ||= waypoints.some(w => (w.width !== waypoints[0].width) || (w.height !== waypoints[0].height));

    if ( ignoreTokens ) return super.constrainMovementPath(waypoints, options);

    // Ignore preview if token vision is disabled or the current user is a GM
    if ( !canvas.visibility.tokenVision || game.user.isGM ) preview = false;

    let path = waypoints;
    let constrained = false;

    for ( let k = 0; k < 10; k++ ) {

      // Apply blocking constraints
      const completePath = this.document.getCompleteMovementPath(path);
      let blockedIndex;
      for ( let i = 1; i < completePath.length; i++ ) {
        const waypoint = completePath[i];
        const occupiedGridSpaces = this.document.getOccupiedGridSpaceOffsets(waypoint);
        const elevationOffset = Math.floor((waypoint.elevation / canvas.grid.distance) + 1e-8);
        if ( occupiedGridSpaces.some(space =>
          this.layer.isOccupiedGridSpaceBlocking({ ...space, k: elevationOffset }, this, { preview }))
        ) {
          blockedIndex = i;
          break;
        }
      }
      const blocked = blockedIndex >= 1;
      if ( blocked ) {
        path = completePath.slice(0, blockedIndex - 1).filter(waypoint => !waypoint.intermediate);
        path.push(completePath.at(blockedIndex - 1));
        constrained = true;
      }

      // Test wall/cost constraints in the first iteration always and in later
      // iterations only if the path changed due to blocking
      if ( (k === 0) || blocked ) {
        const [constrainedPath, wasConstrained] = super.constrainMovementPath(path, options);
        path = constrainedPath;
        if ( !wasConstrained ) return [path, constrained]; // No change: path is valid
        constrained = true;
      }

      // In a later iteration if there was no change due to blocking, we found a valid path
      else if ( !blocked ) return [path, constrained];
    }

    // After 10 failed attempts to find a valid path, remove the last waypoints and constrain this path
    [path] = this.constrainMovementPath(waypoints.slice(0, -1), options);
    return [path, true];
  }

  /* -------------------------------------------- */

  /** @inheritDoc */
  _drawBar(number, bar, data) {
    if ( data.attribute === "attributes.hp" ) return this._drawHPBar(number, bar, data);
    return super._drawBar(number, bar, data);
  }

  /* -------------------------------------------- */

  /** @inheritDoc */
  async _drawEffect(src, tint) {
    const icon = await super._drawEffect(src, tint);
    if ( !game.user.isGM || dnd5e.settings.disableFalling ) return icon;
    if ( icon && src && (src === CONFIG.statusEffects.falling?.img) ) {
      icon.eventMode = "static";
      icon.cursor = "pointer";
      const baseTint = icon.tint;
      icon.on("pointerdown", event => {
        event.stopPropagation();
        this.document.plummet();
      });
      icon.on("pointerover", () => icon.tint = 0xFF9500);
      icon.on("pointerout", () => icon.tint = baseTint);
    }
    return icon;
  }

  /* -------------------------------------------- */

  /**
   * Specialized drawing function for HP bars.
   * @param {number} number      The Bar number
   * @param {PIXI.Graphics} bar  The Bar container
   * @param {object} data        Resource data for this bar
   * @private
   */
  _drawHPBar(number, bar, data) {

    // Extract health data
    let { value, max, effectiveMax, temp, tempmax } = this.document.actor.system.attributes.hp;
    temp = Number(temp || 0);
    tempmax = Number(tempmax || 0);

    // Differentiate between effective maximum and displayed maximum
    effectiveMax = Math.max(0, effectiveMax);
    let displayMax = max + (tempmax > 0 ? tempmax : 0);

    // Allocate percentages of the total
    const tempPct = Math.clamp(temp, 0, displayMax) / displayMax;
    const colorPct = Math.clamp(value, 0, effectiveMax) / displayMax;
    const hpColor = dnd5e.documents.Actor5e.getHPColor(value, effectiveMax);

    // Determine colors to use
    const blk = 0x000000;
    const c = CONFIG.DND5E.tokenHPColors;

    // Determine the container size (logic borrowed from core)
    let s = canvas.dimensions.uiScale;
    const bw = this.w;
    const bh = 8 * (this.document.height >= 2 ? 1.5 : 1) * s;
    const bs = s;
    const bs1 = bs + s;

    // Overall bar container
    bar.clear();
    bar.beginFill(blk, 0.5).lineStyle(bs, blk, 1.0).drawRoundedRect(0, 0, bw, bh, 3 * s);

    // Temporary maximum HP
    if ( tempmax > 0 ) {
      const pct = max / effectiveMax;
      bar.beginFill(c.tempmax, 1.0).lineStyle(1, blk, 1.0).drawRoundedRect(pct * bw, 0, (1 - pct) * bw, bh, 2 * s);
    }

    // Maximum HP penalty
    else if ( tempmax < 0 ) {
      const pct = (max + tempmax) / max;
      bar.beginFill(c.negmax, 1.0).lineStyle(1, blk, 1.0).drawRoundedRect(pct * bw, 0, (1 - pct) * bw, bh, 2 * s);
    }

    // Health bar
    bar.beginFill(hpColor, 1.0).lineStyle(bs, blk, 1.0).drawRoundedRect(0, 0, colorPct * bw, bh, 2 * s);

    // Temporary hit points
    if ( temp > 0 ) {
      bar.beginFill(c.temp, 1.0).lineStyle(0).drawRoundedRect(bs1, bs1, (tempPct * bw) - (2 * bs1), bh - (2 * bs1), s);
    }

    // Set position
    let posY = (number === 0) ? (this.h - bh) : 0;
    bar.position.set(0, posY);
  }

  /* -------------------------------------------- */

  /** @inheritDoc */
  _onApplyStatusEffect(statusId, active) {
    const applicableEffects = [CONFIG.specialStatusEffects.DEFEATED, CONFIG.specialStatusEffects.INVISIBLE];
    if ( applicableEffects.includes(statusId) && this.hasDynamicRing ) {
      this.renderFlags.set({ refreshRingVisuals: true });
    }
    super._onApplyStatusEffect(statusId, active);
  }

  /* -------------------------------------------- */

  /** @inheritDoc */
  _configureFilterEffect(statusId, active) {
    if ( (statusId === CONFIG.specialStatusEffects.INVISIBLE) && this.hasDynamicRing ) active = false;
    return super._configureFilterEffect(statusId, active);
  }

  /* -------------------------------------------- */

  /** @inheritDoc */
  _refreshMeshSizeAndScale() {
    super._refreshMeshSizeAndScale();

    const actor = this.document.actor;
    if ( dnd5e.settings.tokenSizeSync && actor?.system.isCreature && !this.document.flags.dnd5e?.lockScale ) {
      const scale = CONFIG.DND5E.actorSizes[actor.system.traits?.size]?.dynamicTokenScale ?? 1;
      this.mesh.scale.x *= scale;
      this.mesh.scale.y *= scale;
    }

    if ( !CONFIG.DND5E.elevationScaling || !canvas.level ) return;

    // Calculate elevation relative to the viewed level so that tokens farther away from the 'camera' appear smaller.
    const elevation = this.document.elevation - canvas.level.elevation.base;
    if ( elevation >= 0 ) return; // Do not make 'closer' tokens bigger.

    // Hyperbolic falloff.
    const factor = Math.max(.5, 1 / (1 - (elevation / 90)));
    this.mesh.scale.x *= factor;
    this.mesh.scale.y *= factor;
  }

  /* -------------------------------------------- */

  /** @override */
  getRingColors() {
    return this.document.getRingColors();
  }

  /* -------------------------------------------- */

  /** @override */
  getRingEffects() {
    return this.document.getRingEffects();
  }

  /* -------------------------------------------- */

  /** @inheritDoc */
  _onDelete(options, userId) {
    super._onDelete(options, userId);
    this.#removeDistanceLabel();
  }

  /* -------------------------------------------- */

  /** @inheritDoc */
  _onHoverIn(event, options) {
    super._onHoverIn(event, options);
    this.#renderDistanceLabel();
  }

  /* -------------------------------------------- */

  /** @inheritDoc */
  _onHoverOut(event) {
    super._onHoverOut(event);
    this.#removeDistanceLabel();
  }

  /* -------------------------------------------- */

  /**
   * Render a distance label above this token showing the distance from the currently-controlled token.
   * @returns {Promise<void>}
   */
  async #renderDistanceLabel() {
    this.#removeDistanceLabel();
    const controlled = canvas.tokens?.controlled ?? [];
    if ( controlled.length !== 1 || controlled[0] === this ) return;

    const distance = measureTokenDistance(controlled[0].document, this.document);
    if ( !Number.isFinite(distance) ) return;

    const measurementHud = document.querySelector("#hud #measurement");
    if ( !measurementHud ) return;

    const uiScale = canvas.dimensions.uiScale;
    const html = await foundry.applications.handlebars.renderTemplate(
      "templates/hud/waypoint-label.hbs",
      {
        cssClass: "dnd5e-distance-label",
        action: { icon: "fa-solid fa-bullseye" },
        distance: { total: distance.toLocaleString(game.i18n.lang) },
        units: canvas.scene?.grid?.units ?? "",
        uiScale
      }
    );
    if ( !this.hover ) return;

    const label = foundry.utils.parseHTML(html);
    const center = this.center;
    label.style.setProperty("--position-x", `${center.x}px`);
    label.style.setProperty("--position-y", `${center.y - (this.h * 0.5) - (16 * uiScale)}px`);
    label.style.setProperty("--ui-scale", uiScale);
    label.style.setProperty("--transformX", "-50%");
    label.style.setProperty("--transformY", "-100%");
    const container = document.createElement("div");
    container.classList.add("ruler-labels", "dnd5e-distance-labels");
    container.id = `dnd5e-distance-${this.document.id}`;
    container.appendChild(label);
    measurementHud.appendChild(container);
    this.#distanceLabelContainer = container;
  }

  /* -------------------------------------------- */

  /**
   * Remove any distance label associated with this token.
   */
  #removeDistanceLabel() {
    this.#distanceLabelContainer?.remove();
    this.#distanceLabelContainer = null;
  }
}
