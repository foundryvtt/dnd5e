import TargetsField from "./data/chat-message/fields/targets-field.mjs";

/**
 * @import {
 *   FilterTargetUnitsCallback, TargetDescriptor5e, UnitConfiguration, UnitConversionOptions
 * } from "./_types.mjs";
 * @import { RollData } from "./documents/_types.mjs";
 */

/* -------------------------------------------- */
/*  Collections                                 */
/* -------------------------------------------- */

/**
 * Create a list of options for all documents within a collection grouped by folders.
 * @param {DirectoryCollection} collection          Directory collection to use when building the options.
 * @param {object} [options={}]
 * @param {(object => boolean)} [options.disabled]  Callback used to determine if an entry should be disabled.
 * @returns {FormSelectOption[]}
 */
export function getCollectionDocumentOptions(collection, { disabled }={}) {
  const options = [];
  const traverse = node => {
    if ( !node ) return;
    let group;
    if ( node.folder ) group = `${"─".repeat(node.folder.depth - 1)} ${node.folder.name}`.trim();
    for ( const entry of node.entries ) {
      const option = { value: entry._id, label: entry.name, group };
      if ( disabled ) option.disabled = disabled(entry);
      options.push(option);
    }
    node.children.forEach(traverse);
  };
  traverse(collection.tree);
  return options;
}

/* -------------------------------------------- */
/*  Currencies                                  */
/* -------------------------------------------- */

/**
 * Convert a currency value from one denomination to another.
 * @param {number} value             The currency value.
 * @param {string} from              The current denomination.
 * @param {UnitConversionOptions} [options={}]
 * @param {boolean} [options.round]  Round currency according to maximum decimal digits allowed by denomination.
 * @returns {{ value: number, denomination: string }}
 */
export function convertCurrency(value, from, { round, ...options }={}) {
  const message = unit => `Currency ${unit} not defined in CONFIG.DND5E.currencies`;
  const r = _convertSystemUnits(value, from, CONFIG.DND5E.currencies, { ...options, message, invertConversion: true });
  return { value: round ? roundCurrency(r.value, r.unit) : r.value, denomination: r.unit };
}

/* -------------------------------------------- */

/**
 * Round a specific denomination to the number of digits specified in the configuration.
 * @param {number} value         Currency value to round.
 * @param {string} denomination  Denomination that the value represents.
 * @returns {number}
 */
export function roundCurrency(value, denomination) {
  const fractionalDigits = CONFIG.DND5E.currencies[denomination]?.fractionalDigits;
  if ( !fractionalDigits ) return Math.floor(value);
  if ( !Number.isFinite(fractionalDigits) ) return value;
  const pow = Math.pow(10, fractionalDigits);
  return Math.floor(value * pow) / pow;
}

/* -------------------------------------------- */
/*  Documents                                   */
/* -------------------------------------------- */

/**
 * Bulk version of `fromUuid` that performs only a single fetch per compendium.
 * @param {string[]} uuids               UUIDs of documents to retrieve.
 * @param {object} [options={}]
 * @param {Document} [options.relative]  A Document to resolve relative UUIDs against.
 * @returns {Map<string, Document>}      Documents mapped to the provided UUID.
 */
export async function bulkFromUuid(uuids, { relative }={}) {
  const collections = new Map();
  const fetches = [];
  const redirected = new Map();

  for ( const uuid of uuids ) {
    const { collection, id, primaryId, uuid: redirectedUuid } = foundry.utils.parseUuid(uuid, { relative });
    collections.getOrInsert(collection, []).push(primaryId ?? id);
    redirected.set(redirectedUuid, uuid);
  }

  for ( const [collection, ids] of collections.entries() ) {
    if ( collection instanceof foundry.documents.collections.CompendiumCollection ) {
      fetches.push(collection.getDocuments({ _id__in: ids }));
    }
  }

  await Promise.all(fetches);

  const _fromUuid = async uuid => {
    let doc = await fromUuid(uuid, { relative });
    if ( !doc && relative?.parent && uuid.startsWith(".") ) {
      const resolved = foundry.utils.parseUuid(uuid, { relative }).uuid;
      const embedded = resolved.slice(relative.parent.uuid.length + 1).split(".");
      doc = relative.parent;
      while ( doc && (embedded.length > 1) ) {
        const [embeddedName, embeddedId] = embedded.splice(0, 2);
        doc = doc.getEmbeddedDocument(embeddedName, embeddedId);
      }
    }
    return doc;
  };

  return (await Promise.all(uuids.map(uuid => _fromUuid(uuid)))).reduce((map, doc) => {
    if ( doc ) map.set(redirected.get(doc.uuid), doc);
    return map;
  }, new Map());
}

/* -------------------------------------------- */
/*  Formatters                                  */
/* -------------------------------------------- */

/**
 * Format a Challenge Rating using the proper fractional symbols.
 * @param {number} value                   CR value to format.
 * @param {object} [options={}]
 * @param {boolean} [options.narrow=true]  Use narrow fractions (e.g. ⅛) rather than wide ones (e.g. 1/8).
 * @returns {string}
 */
export function formatCR(value, { narrow=true }={}) {
  if ( value === null ) return "—";
  const fractions = narrow ? { 0.125: "⅛", 0.25: "¼", 0.5: "½" } : { 0.125: "1/8", 0.25: "1/4", 0.5: "1/2" };
  return fractions[value] ?? formatNumber(value);
}

/* -------------------------------------------- */

/**
 * Create a valid identifier from the provided string.
 * @param {string} input
 * @returns {string}
 */
export function formatIdentifier(input) {
  input = input.replaceAll(/(\w+)([\\|/])(\w+)/g, "$1-$3");
  return input.slugify({ strict: true });
}

/* -------------------------------------------- */

/**
 * Form a number using the provided length unit.
 * @param {number} value         The length to format.
 * @param {string} unit          Length unit as defined in `CONFIG.DND5E.movementUnits`.
 * @param {object} [options={}]  Formatting options passed to `formatNumber`.
 * @returns {string}
 */
export function formatLength(value, unit, options={}) {
  return _formatSystemUnits(value, unit, CONFIG.DND5E.movementUnits[unit], options);
}

/* -------------------------------------------- */

/**
 * Format a modifier for display with its sign separate.
 * @param {number} mod  The modifier.
 * @returns {Handlebars.SafeString}
 */
export function formatModifier(mod) {
  if ( !Number.isFinite(mod) ) return new Handlebars.SafeString("—");
  return new Handlebars.SafeString(`<span class="sign">${mod < 0 ? "-" : "+"}</span>${Math.abs(mod)}`);
}

/* -------------------------------------------- */

/**
 * A helper for using Intl.NumberFormat within handlebars.
 * @param {number} value    The value to format.
 * @param {object} options  Options forwarded to {@link https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/NumberFormat}
 * @param {string} [options.blank]      Format a zero or otherwise empty value as the given string.
 * @param {boolean} [options.numerals]  Format the number as roman numerals.
 * @param {boolean} [options.ordinal]   Use ordinal formatting.
 * @param {boolean} [options.words]     Write out number as full word, if possible.
 * @returns {string}
 */
export function formatNumber(value, { blank, numerals, ordinal, words, ...options }={}) {
  if ( !value && (typeof blank === "string") ) return blank;
  if ( (numerals || words) && options.unit ) {
    return _formatNumberParts(value, { numerals, words, ...options }).map(({ value }) => value).join("");
  }
  if ( numerals ) return _formatNumberAsNumerals(value);
  if ( ordinal ) return _formatNumberAsOrdinal(value, options);
  if ( words ) return _formatNumberAsWords(value, options);
  const formatter = new Intl.NumberFormat(game.i18n.lang, options);
  return formatter.format(value);
}

/* -------------------------------------------- */

/**
 * Roman numerals.
 * @type {Record<string, number>}
 */
const _roman = {
  M: 1000, CM: 900, D: 500, CD: 400, C: 100, XC: 90, L: 50, XL: 40, X: 10, IX: 9, V: 5, IV: 4, I: 1
};

/**
 * Format a number as roman numerals.
 * @param {number} n  The number to format.
 * @returns {string}
 */
function _formatNumberAsNumerals(n) {
  let out = "";
  if ( (n < 1) || !Number.isInteger(n) ) return out;
  for ( const [numeral, decimal] of Object.entries(_roman) ) {
    const quotient = Math.floor(n / decimal);
    n -= quotient * decimal;
    out += numeral.repeat(quotient);
  }
  return out;
}

/* -------------------------------------------- */

/**
 * Format a number using an ordinal format.
 * @param {number} n             The number to format.
 * @param {object} [options={}]  Options forwarded to `formatNumber`.
 * @returns {string}
 */
function _formatNumberAsOrdinal(n, options={}) {
  if ( options.style === "unit" ) throw new Error("Cannot format number as ordinal with unit formatting.");
  const pr = getPluralRules({ type: "ordinal" }).select(n);
  const number = formatNumber(n, options);
  return game.i18n.has(`DND5E.ORDINAL.${pr}`) ? _loc(`DND5E.ORDINAL.${pr}`, { number }) : number;
}

/* -------------------------------------------- */

/**
 * Format a number using an word format.
 * @param {number} n          The number to format.
 * @param {object} [options]  Options forwarded to `formatNumber`.
 * @returns {string|false}
 */
function _formatNumberAsWords(n, options) {
  return game.i18n.has(`DND5E.NUMBER.${n}`, false) ? _loc(`DND5E.NUMBER.${n}`) : formatNumber(n, options);
}

/* -------------------------------------------- */

/**
 * Produce a number with the parts wrapped in their own spans.
 * @param {number} value      The number to format.
 * @param {object} [options]  Formatting options.
 * @returns {string}
 */
export function formatNumberParts(value, options) {
  return _formatNumberParts(value, options)
    .reduce((str, { type, value }) => `${str}<span class="${type}">${value}</span>`, "");
}

/* -------------------------------------------- */

/**
 * Format a number to parts while handling the "words" and "numerals" options.
 * @param {number} value                The number to format.
 * @param {object} [options={}]         Formatting options.
 * @param {boolean} [options.numerals]  Format the number as roman numerals.
 * @param {boolean} [options.ordinal]   Use ordinal formatting.
 * @param {string} [options.unit]       Unit to use for formatting.
 * @param {boolean} [options.words]     Write out number as full word, if possible.
 * @returns {{ type: string, value: string }[]}
 */
function _formatNumberParts(value, { numerals, ordinal, words, unit, ...options }={}) {
  const parts = new Intl.NumberFormat(game.i18n.lang, { unit, ...options }).formatToParts(value);
  if ( ordinal ) throw new Error("Cannot segment numbers when formatted as ordinal.");
  if ( !numerals && !words ) return parts;

  // Find portions for number and replace with proper value
  let startIndex;
  let length = 0;
  for ( const [index, part] of parts.entries() ) {
    if ( ["integer", "group", "decimal", "fraction"].includes(part.type) ) {
      startIndex ??= index;
      length += 1;
    } else if ( length > 0 ) break;
  }
  if ( startIndex === undefined ) return parts;

  let replacement;
  if ( numerals ) replacement = [{ type: "numeral", value: _formatNumberAsNumerals(value, options) }];
  else if ( words && game.i18n.has(`DND5E.NUMBER.${value}`, false) ) {
    replacement = [{ type: "word", value: _formatNumberAsWords(value, options) }];
  }
  if ( replacement ) parts.splice(startIndex, length, ...replacement);

  return parts;
}

/* -------------------------------------------- */

/**
 * Form a number using the provided travel speed unit.
 * @param {number} value                    Travel speed to display.
 * @param {string} unit                     Unit as defined in `CONFIG.DND5E.travelUnits`.
 * @param {object} [options={}]             Formatting options passed to `formatNumber`.
 * @param {string} [options.period="hour"]  Time period formatting unit (e.g. hour or day).
 * @returns {string}
 */
export function formatTravelSpeed(value, unit, { period="hour", ...options }={}) {
  const unitConfig = CONFIG.DND5E.travelUnits[unit];
  options.unit ??= `${unitConfig?.formattingUnit ?? unit}-per-${period}`;
  return _formatSystemUnits(value, unit, unitConfig, options);
}

/* -------------------------------------------- */

/**
 * A helper for using Intl.NumberFormat within handlebars for format a range.
 * @param {number} min      The lower end of the range.
 * @param {number} max      The upper end of the range.
 * @param {object} options  Options forwarded to {@link https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/NumberFormat}
 * @returns {string}
 */
export function formatRange(min, max, options) {
  const formatter = new Intl.NumberFormat(game.i18n.lang, options);
  return formatter.formatRange(min, max);
}

/* -------------------------------------------- */

/**
 * A helper function that formats a time in a human-readable format.
 * @param {number} value         Time to display.
 * @param {string} unit          Units as defined in `CONFIG.DND5E.timeUnits`.
 * @param {object} [options={}]  Formatting options passed to `formatNumber`.
 * @returns {string}
 */
export function formatTime(value, unit, options={}) {
  options.maximumFractionDigits ??= 0;
  options.unitDisplay ??= "long";
  const config = CONFIG.DND5E.timeUnits[unit];
  if ( config?.counted ) {
    if ( (options.unitDisplay === "narrow") && game.i18n.has(`${config.counted}.narrow`) ) {
      return _loc(`${config.counted}.narrow`, { number: formatNumber(value, options) });
    } else {
      const localizationKey = getPluralLocalizationKey(value, pr => `${config.counted}.${pr}`);
      return _loc(localizationKey, { number: formatNumber(value, options) });
    }
  }
  try {
    return formatNumber(value, { ...options, style: "unit", unit });
  } catch {
    return formatNumber(value, options);
  }
}

/* -------------------------------------------- */

/**
 * Form a number using the provided volume unit.
 * @param {number} value         The volume to format.
 * @param {string} unit          Volume unit as defined in `CONFIG.DND5E.volumeUnits`.
 * @param {object} [options={}]  Formatting options passed to `formatNumber`.
 * @returns {string}
 */
export function formatVolume(value, unit, options={}) {
  return _formatSystemUnits(value, unit, CONFIG.DND5E.volumeUnits[unit], options);
}

/* -------------------------------------------- */

/**
 * Form a number using the provided weight unit.
 * @param {number} value         The weight to format.
 * @param {string} unit          Weight unit as defined in `CONFIG.DND5E.weightUnits`.
 * @param {object} [options={}]  Formatting options passed to `formatNumber`.
 * @returns {string}
 */
export function formatWeight(value, unit, options={}) {
  return _formatSystemUnits(value, unit, CONFIG.DND5E.weightUnits[unit], options);
}

/* -------------------------------------------- */

/**
 * Format a number using one of core's built-in unit types.
 * @param {number} value                   Value to display.
 * @param {string} unit                    Name of the unit to use.
 * @param {UnitConfiguration} config       Configuration data for the unit.
 * @param {object} [options={}]            Formatting options passed to `formatNumber`.
 * @param {boolean} [options.parts=false]  Format to parts.
 * @returns {string}
 */
function _formatSystemUnits(value, unit, config, { parts=false, ...options }={}) {
  options.unitDisplay ??= "short";
  if ( config?.counted ) {
    const localizationKey = getPluralLocalizationKey(value, pr => `${config.counted}.${options.unitDisplay}.${pr}`);
    return _loc(localizationKey, { number: formatNumber(value, options) });
  }
  unit = config?.formattingUnit ?? unit;
  if ( isValidUnit(unit) ) {
    options.style ??= "unit";
    options.unit ??= unit;
  }
  return (parts ? formatNumberParts : formatNumber)(value, options);
}

/* -------------------------------------------- */

/**
 * Cached store of Intl.PluralRules instances.
 * @type {Record<string, Intl.PluralRules>}
 */
const _pluralRules = {};

/**
 * Get a PluralRules object, fetching from cache if possible.
 * @param {object} [options={}]
 * @param {string} [options.lang]
 * @param {string} [options.type=cardinal]
 * @returns {Intl.PluralRules}
 */
export function getPluralRules({ lang=game.i18n.lang, type="cardinal" }={}) {
  const key = `${lang}_${type}`;
  _pluralRules[key] ??= new Intl.PluralRules(lang, { type });
  return _pluralRules[key];
}

/* -------------------------------------------- */

/**
 * Get a pluralized localization key using the provided formatting function which properly falls back to English
 * if the current language is missing the key.
 * @param {number} value         Counted value.
 * @param {Function} format      Method that takes a plural rule value and returns the full localization key.
 * @param {object} [options={}]  Options passed to `getPluralRules`.
 * @returns {string}
 */
export function getPluralLocalizationKey(value, format, options={}) {
  if ( value === undefined ) return format("other");
  const localizationKey = format(getPluralRules(options).select(value));
  if ( game.i18n.has(localizationKey) ) return localizationKey;
  return format(getPluralRules({ ...options, lang: "en" }).select(value));
}

/* -------------------------------------------- */
/*  Formulas                                    */
/* -------------------------------------------- */

/**
 * Return whether a string is a valid reroll, explosion, min, or max dice modifier.
 * @param {string} mod      The modifier to test.
 * @returns {boolean}
 */
export function isValidDieModifier(mod) {
  const regex = {
    reroll: /rr?([0-9]+)?([<>=]+)?([0-9]+)?/i,
    explode: /xo?([0-9]+)?([<>=]+)?([0-9]+)?/i,
    minimum: /(?:min)([0-9]+)/i,
    maximum: /(?:max)([0-9]+)/i,
    dropKeep: /[dk]([hl])?([0-9]+)?/i,
    count: /(?:c[sf])([<>=]+)?([0-9]+)?/i
  };
  return Object.values(regex).some(rgx => rgx.test(mod));
}

/* -------------------------------------------- */

/**
 * Convert a delta string into a number.
 * @param {string} raw     The raw string.
 * @param {number} target  A target number to apply the delta to.
 * @returns {number}
 */
export function parseDelta(raw, target) {
  if ( !raw ) return target;
  let value = Number(raw);
  if ( (raw[0] === "+") || (raw[0] === "-") ) {
    const delta = parseFloat(raw);
    value = target + delta;
  }
  else if ( raw[0] === "=" ) value = Number(raw.slice(1));
  return Number.isNaN(value) ? target : value;
}

/* -------------------------------------------- */

/**
 * Handle a delta input for a number value from a form.
 * @param {HTMLInputElement} input  Input that contains the modified value.
 * @param {Document} target         Target document to be updated.
 * @returns {number|void}
 */
export function parseInputDelta(input, target) {
  if ( !input?.value ) return input?.value;
  const prop = input.dataset.name ?? input.name;
  let current = foundry.utils.getProperty(target?._source ?? {}, prop) ?? foundry.utils.getProperty(target, prop);
  const value = Math.clamp(
    parseDelta(input.value, Number(current)),
    input.dataset.min ?? -Infinity,
    input.dataset.max ?? Infinity
  );
  if ( Number.isNaN(value) ) return;
  input.value = value.toString();
  return value;
}

/* -------------------------------------------- */

/**
 * Prepare the final formula value for a model field.
 * @param {ItemDataModel|BaseActivityData} model  Model for which the value is being prepared.
 * @param {string} keyPath                        Path to the field within the model.
 * @param {string} label                          Label to use in preparation warnings.
 * @param {RollData} rollData                     Roll data to use when replacing formula values.
 */
export function prepareFormulaValue(model, keyPath, label, rollData) {
  const value = foundry.utils.getProperty(model, keyPath);
  if ( !value ) return;
  const item = model.item ?? model.parent;
  const property = _loc(label);
  try {
    const formula = replaceFormulaData(value, rollData, { item, property, warn: !model.isRider });
    const roll = new Roll(formula);
    foundry.utils.setProperty(model, keyPath, roll.evaluateSync().total);
  } catch ( err ) {
    if ( item.isEmbedded ) {
      const message = _loc("DND5E.FormulaMalformedError", { property, name: model.name ?? item.name });
      item.actor._preparationWarnings.push({ message, link: item.uuid, type: "error" });
      console.error(message, err);
    }
  }
}

/* -------------------------------------------- */

const DEPTH = Symbol("depth");
const MISSING = Symbol("missingReferences");

/**
 * Replace referenced data attributes in the roll formula with values from the provided data.
 * If the attribute is not found in the provided data, display a warning on the actor.
 * @param {string} formula           The original formula within which to replace.
 * @param {object} data              The data object which provides replacements.
 * @param {object} [options={}]
 * @param {Actor5e} [options.actor]            Actor for which the value is being prepared.
 * @param {Item5e} [options.item]              Item for which the value is being prepared.
 * @param {string|null} [options.missing="0"]  Value to use when replacing missing references, or `null` to not replace.
 * @param {boolean} [options.warn=true]        Add preparation warning to actor if references are missing.
 * @param {string} [options.property]          Name of the property to which this formula belongs.
 * @param {boolean} [options.recursive=true]   Recursively replace data references.
 * @returns {string}                 Formula with replaced data.
 */
export function replaceFormulaData(formula, data, options={}) {
  let {
    actor, item, missing="0", property, recursive=true, warn=true,
    [DEPTH]: depth=0, [MISSING]: missingReferences=new Set()
  } = options;
  const dataRgx = new RegExp(/@([a-z.0-9_-]+)/gi);
  formula = String(formula).replace(dataRgx, (match, term) => {
    let value = foundry.utils.getProperty(data, term);
    if ( value == null ) {
      missingReferences.add(match);
      return missing ?? match[0];
    }
    switch ( foundry.utils.getType(value) ) {
      case "string": {
        value = value.trim();
        if ( recursive && (depth < 3) && value.includes("@") ) {
          return replaceFormulaData(value, data, { ...options, [DEPTH]: depth + 1, [MISSING]: missingReferences });
        }
        return value;
      }
      case "boolean": return String(Number(value));
      default: return String(value).trim();
    }
  });
  actor ??= item?.parent;
  if ( warn && (depth < 1) && (missingReferences.size > 0) && actor && property ) {
    const listFormatter = new Intl.ListFormat(game.i18n.lang, { style: "long", type: "conjunction" });
    const message = _loc("DND5E.FormulaMissingReferenceWarn", {
      property, name: item?.name ?? actor.name, references: listFormatter.format(missingReferences)
    });
    actor._preparationWarnings.push({ message, link: item?.uuid ?? actor.uuid, type: "warning" });
  }
  return formula;
}

/* -------------------------------------------- */

/**
 * Convert a bonus value to a simple integer for displaying on the sheet.
 * @param {number|string|null} bonus  Bonus formula.
 * @param {object} [data={}]          Data to use for replacing @ strings.
 * @param {object} [options={}]
 * @param {boolean} [options.strict]  Throw error if evaluation fails.
 * @returns {number}                  Simplified bonus as an integer.
 * @protected
 */
export function simplifyBonus(bonus, data={}, { strict }={}) {
  if ( !bonus ) return 0;
  if ( Number.isNumeric(bonus) ) return Number(bonus);
  try {
    const roll = new Roll(bonus, data);
    return roll.isDeterministic ? roll.evaluateSync().total : 0;
  } catch ( err ) {
    if ( strict ) throw err;
    console.error(err);
    return 0;
  }
}

/* -------------------------------------------- */
/*  IDs                                         */
/* -------------------------------------------- */

/**
 * Create an ID from the input truncating or padding the value to make it reach 16 characters.
 * @param {string} id
 * @returns {string}
 */
export function staticID(id) {
  if ( id.length >= 16 ) return id.substring(0, 16);
  return id.padEnd(16, "0");
}

/* -------------------------------------------- */
/*  Keybindings Helper                          */
/* -------------------------------------------- */

const { MODIFIER_CODES: CODES, MODIFIER_KEYS } = (foundry.helpers?.interaction?.KeyboardManager ?? KeyboardManager);

/**
 * Track which KeyboardEvent#code presses associate with each modifier.
 * Added support for treating Meta separate from Control.
 * @enum {string[]}
 */
const MODIFIER_CODES = {
  Alt: CODES.Alt,
  Control: CODES.Control.filter(k => k.startsWith("Control")),
  Meta: CODES.Control.filter(k => !k.startsWith("Control")),
  Shift: CODES.Shift
};

/**
 * Based on the provided event, determine if the keys are pressed to fulfill the specified keybinding.
 * @param {Event} event    Triggering event.
 * @param {string} action  Keybinding action within the `dnd5e` namespace.
 * @returns {boolean}      Is the keybinding triggered?
 */
export function areKeysPressed(event, action) {
  if ( !event ) return false;
  const activeModifiers = {};
  const addModifiers = (key, pressed) => {
    activeModifiers[key] = pressed;
    MODIFIER_CODES[key].forEach(n => activeModifiers[n] = pressed);
  };
  addModifiers(MODIFIER_KEYS.ALT, event.altKey);
  addModifiers(MODIFIER_KEYS.CONTROL, event.ctrlKey);
  addModifiers("Meta", event.metaKey);
  addModifiers(MODIFIER_KEYS.SHIFT, event.shiftKey);
  return game.keybindings.get("dnd5e", action).some(b => {
    if ( game.keyboard.downKeys.has(b.key) && b.modifiers.every(m => activeModifiers[m]) ) return true;
    if ( b.modifiers.length ) return false;
    return activeModifiers[b.key];
  });
}

/* -------------------------------------------- */

/**
 * Localized name for the first key provided by a keybinding.
 * @param {string} name  Name of the key binding within the `dnd5e` namespace.
 * @returns {string|null}
 */
export function localizedKeybinding(name) {
  const keybinding = game.keybindings.get("dnd5e", name)[0];
  if ( !keybinding ) return null;
  const keyName = `DND5E.Controls.Key.${keybinding.key.replace(/(?:Left|Right)$/, "")}`;
  return game.i18n.has(keyName)
    ? _loc(keyName)
    : foundry.helpers.interaction.KeyboardManager.getKeycodeDisplayString(keybinding.key);
}

/* -------------------------------------------- */
/*  Logging                                     */
/* -------------------------------------------- */

/**
 * Log a console message with the "D&D 5e" prefix and styling.
 * @param {string} message                    Message to display.
 * @param {object} [options={}]
 * @param {string} [options.color="#6e0000"]  Color to use for the log.
 * @param {any[]} [options.extras=[]]         Extra options passed to the logging method.
 * @param {string} [options.level="log"]      Console logging method to call.
 */
export function log(message, { color="#6e0000", extras=[], level="log" }={}) {
  console[level](
    `%cD&D 5e | %c${message}`, `color: ${color}; font-variant: small-caps`, "color: revert", ...extras
  );
}

/* -------------------------------------------- */
/*  Object Helpers                              */
/* -------------------------------------------- */

/**
 * Transform an object, returning only the keys which match the provided filter.
 * @param {object} obj         Object to transform.
 * @param {Function} [filter]  Filtering function. If none is provided, it will just check for truthiness.
 * @returns {string[]}         Array of filtered keys.
 */
export function filteredKeys(obj, filter) {
  filter ??= e => e;
  return Object.entries(obj).filter(e => filter(e[1])).map(e => e[0]);
}

/* -------------------------------------------- */

/**
 * Check whether an object exists without transversing any getters, preventing any deprecation warnings from triggering.
 * @param {object} object
 * @param {string} keyPath
 * @returns {boolean}
 */
export function safePropertyExists(object, keyPath) {
  const parts = keyPath.split(".");
  for ( const part of parts ) {
    const descriptor = Object.getOwnPropertyDescriptor(object, part);
    if ( !descriptor || !("value" in descriptor) ) return false;
    object = object[part];
  }
  return true;
}

/* -------------------------------------------- */

/**
 * Sort the provided object by its values or by an inner sortKey.
 * @param {object} obj                 The object to sort.
 * @param {string|Function} [sortKey]  An inner key upon which to sort or sorting function.
 * @returns {object}                   A copy of the original object that has been sorted.
 */
export function sortObjectEntries(obj, sortKey) {
  let sorted = Object.entries(obj);
  const sort = (lhs, rhs) => foundry.utils.getType(lhs) === "string" ? lhs.localeCompare(rhs, game.i18n.lang) : lhs - rhs;
  if ( foundry.utils.getType(sortKey) === "function" ) sorted = sorted.sort((lhs, rhs) => sortKey(lhs[1], rhs[1]));
  else if ( sortKey ) sorted = sorted.sort((lhs, rhs) => sort(lhs[1][sortKey], rhs[1][sortKey]));
  else sorted = sorted.sort((lhs, rhs) => sort(lhs[1], rhs[1]));
  return Object.fromEntries(sorted);
}

/* -------------------------------------------- */

/**
 * Retrieve the indexed data for a Document using its UUID. Will never return a result for embedded documents.
 * @param {string} uuid  The UUID of the Document index to retrieve.
 * @returns {object}     Document's index if one could be found.
 */
export function indexFromUuid(uuid) {
  const parts = uuid.split(".");
  let index;

  // Compendium Documents
  if ( parts[0] === "Compendium" ) {
    const [, scope, packName, id] = parts;
    const pack = game.packs.get(`${scope}.${packName}`);
    index = pack?.index.get(id);
  }

  // World Documents
  else if ( parts.length < 3 ) {
    const [docName, id] = parts;
    const collection = CONFIG[docName].collection.instance;
    index = collection.get(id);
  }

  return index || null;
}

/* -------------------------------------------- */

/**
 * Creates an HTML document link for the provided UUID.
 * Try to build links to compendium content synchronously to avoid DB lookups.
 * @param {string} uuid                    UUID for which to produce the link.
 * @param {object} [options]
 * @param {string} [options.tooltip]       Tooltip to add to the link.
 * @param {string} [options.renderBroken]  If a UUID cannot found, render it as a broken link instead of returning the
 *                                         empty string.
 * @returns {string}                       Link to the item or empty string if item wasn't found.
 */
export function linkForUuid(uuid, { tooltip, renderBroken }={}) {
  let doc = fromUuidSync(uuid);
  if ( !doc ) {
    if ( renderBroken ) return `
      <a class="content-link broken" data-uuid="${uuid}">
        <i class="fas fa-unlink"></i> ${_loc("COMMON.Unknown")}
      </a>
    `;
    return "";
  }
  if ( uuid.startsWith("Compendium.") && !(doc instanceof foundry.abstract.Document) ) {
    const { collection } = foundry.utils.parseUuid(uuid);
    const cls = collection.documentClass;
    // Minimal "shell" of a document using index data
    doc = new cls(foundry.utils.deepClone(doc), { pack: collection.metadata.id });
  }
  const a = doc.toAnchor();
  if ( tooltip ) a.dataset.tooltip = tooltip;
  return a.outerHTML;
}

/* -------------------------------------------- */

/**
 * Construct the markup for a loading tooltip section, displayed as a spinner while the rich tooltip content is fetched.
 * @param {object} [options={}]
 * @param {string} [options.uuid]      UUID of the document whose rich tooltip should be displayed.
 * @param {boolean} [options.passive]  Mark this as a passive tooltip, with data supplied by the hovered element.
 * @returns {string}
 */
export function loadingTooltip({ uuid, passive=false }={}) {
  const attr = uuid ? ` data-uuid="${uuid}"` : passive ? " data-passive" : "";
  return `<section class="loading"${attr}><i class="fas fa-spinner fa-spin-pulse" inert></i></section>`;
}

/* -------------------------------------------- */
/*  Targeting                                   */
/* -------------------------------------------- */

/**
 * Grab the targeted tokens and return relevant information on them.
 * @param {Iterable<Token5e|TokenDocument5e>} [tokens]  Tokens to describe. Defaults to the user's current targets.
 * @returns {(TargetDescriptor5e & { uuid: string })[]}
 * @deprecated
 * @since 6.0.0
 */
export function getTargetDescriptors(tokens=game.user.targets) {
  foundry.utils.logCompatibilityWarning(
    "The getTargetDescriptors helper has been deprecated. Please use `TargetsField.getDescriptors` instead.",
    { since: "DnD5e 6.0", until: "DnD5e 6.2" }
  );
  return TargetsField.getDescriptors(tokens).map(t => ({ ...t, uuid: t.actor }));
}

/* -------------------------------------------- */

/**
 * Get currently selected tokens in the scene or user's character's tokens.
 * @param {Actor5e} [actor]                   Only allow tokens associated with this specific actor.
 * @param {object} [options={}]
 * @param {boolean} [options.checkBaseActor]  Also include tokens whose base actor matches the provided actor.
 * @returns {Token5e[]}
 */
export function getSceneTargets(actor, { checkBaseActor }={}) {
  let targets = canvas.tokens?.controlled.filter(t =>
    t.actor && (!actor || (t.actor === actor) || (checkBaseActor && (t.document.baseActor === actor)))
  ) ?? [];
  if ( !targets.length && actor ) targets = actor.getActiveTokens();
  else if ( !targets.length && game.user.character ) targets = game.user.character.getActiveTokens();
  return targets;
}

/* -------------------------------------------- */
/*  Measurement                                 */
/* -------------------------------------------- */

/**
 * Measure the minimum distance between two token spaces.
 * @param {TokenDocument5e} source  The source token document.
 * @param {TokenDocument5e} target  The target token document.
 * @returns {number}  Distance in scene grid units, or {@link Infinity} if unmeasurable.
 */
export function measureTokenDistance(source, target) {
  const grid = source.parent?.grid;
  if ( !grid ) return Infinity;

  // Determine the optimal elevation pair by choosing the closest endpoints between the two vertical extents.
  // If the ranges overlap, the elevation difference is 0.
  const sourceBottom = source.elevation;
  const sourceTop    = source.elevation + (source.depth ?? 0) * grid.distance;
  const targetBottom = target.elevation;
  const targetTop    = target.elevation + (target.depth ?? 0) * grid.distance;

  let sourceElevation;
  let targetElevation;
  if ( sourceBottom <= targetTop && targetBottom <= sourceTop ) {
    // Elevation ranges overlap - use the same elevation for both points.
    const sharedElevation = Math.max(sourceBottom, targetBottom);
    sourceElevation = targetElevation = sharedElevation;
  } else if ( sourceBottom > targetTop ) {
    // Source is entirely above the target.
    sourceElevation = sourceBottom;
    targetElevation = targetTop;
  } else {
    // Target is entirely above the source.
    sourceElevation = sourceTop;
    targetElevation = targetBottom;
  }

  const sourcePoints = source.getContainmentTestPoints().map(point => ({ ...point, elevation: sourceElevation }));
  const targetPoints = target.getContainmentTestPoints().map(point => ({ ...point, elevation: targetElevation }));

  let minimumDistance = Infinity;
  for ( const sourcePoint of sourcePoints ) {
    for ( const targetPoint of targetPoints ) {
      const distance = grid.measurePath([sourcePoint, targetPoint]).cost;
      if ( distance < minimumDistance ) minimumDistance = distance;
    }
  }
  return minimumDistance === Infinity ? Infinity : Math.max(0, minimumDistance.toNearest(0.01));
}

/* -------------------------------------------- */
/*  Conversions                                 */
/* -------------------------------------------- */

/**
 * Convert the provided length to another unit.
 * @param {number} value                    The length being converted.
 * @param {string} from                     The initial unit as defined in `CONFIG.DND5E.movementUnits`.
 * @param {UnitConversionOptions} [options={}]
 * @param {boolean} [options.legacy=true]   Only return converted value rather than value and units.
 * @param {object} [_options]
 * @returns {{ value: number, unit: string }|number}
 */
export function convertLength(value, from, options={}, _options={}) {
  if ( foundry.utils.getType(options) !== "Object" ) {
    foundry.utils.logCompatibilityWarning(
      "The `to` parameter for `convertLength` is now passed in to the options object.",
      { since: "DnD5e 6.1", until: "DnD5e 6.3", once: true }
    );
    options = { ..._options, to: options };
  }

  const message = unit => `Length unit ${unit} not defined in CONFIG.DND5E.movementUnits`;
  const result = _convertSystemUnits(value, from, CONFIG.DND5E.movementUnits, { ...options, message });
  if ( options.legacy !== false ) {
    foundry.utils.logCompatibilityWarning(
      "The `convertLength` function has been altered to return value and units. Pass a `legacy` of `false` to the options to return the new value.",
      { since: "DnD5e 6.1", until: "DnD5e 6.3", once: true }
    );
    return result.value;
  }
  return result;
}

/* -------------------------------------------- */

/**
 * Convert the provided time value to another unit. If no final unit is provided, then will convert it to the largest
 * unit that can still represent the value as a whole number.
 * @param {number} value                    The time being converted.
 * @param {string} from                     The initial unit as defined in `CONFIG.DND5E.timeUnits`.
 * @param {UnitConversionOptions} [options={}]
 * @param {boolean} [options.combat=false]  Use combat units when auto-selecting units, rather than normal units.
 * @returns {{ value: number, unit: string }}
 */
export function convertTime(value, from, { combat=false, ...options }={}) {
  let config = CONFIG.DND5E.timeUnits;
  if ( !options.to ) {
    options.validTargetUnits ??= new Set();
    for ( const [k, v] of Object.entries(CONFIG.DND5E.timeUnits) ) {
      if ( (v.combat ?? false) === combat ) options.validTargetUnits.add(k);
    }
  }
  const message = unit => `Time unit ${unit} not defined in CONFIG.DND5E.timeUnits`;
  return _convertSystemUnits(value, from, config, { ...options, message });
}

/* -------------------------------------------- */

/**
 * Convert the provided travel speed to another unit.
 * @param {number} value                    The travel speed being converted.
 * @param {string} from                     The initial unit.
 * @param {UnitConversionOptions} [options={}]
 * @returns {{ value: number, unit: string }}
 */
export function convertTravelSpeed(value, from, options={}) {
  const message = unit => `Travel speed unit ${unit} not defined in CONFIG.DND5E.travelUnits`;
  return _convertSystemUnits(value, from, CONFIG.DND5E.travelUnits, { ...options, message });
}

/* -------------------------------------------- */

/**
 * Convert the provided weight to another unit.
 * @param {number} value                    The weight being converted.
 * @param {string} from                     The initial unit as defined in `CONFIG.DND5E.weightUnits`.
 * @param {UnitConversionOptions} [options={}]
 * @param {boolean} [options.legacy=true]   Only return converted value rather than value and units.
 * @param {object} [_options]
 * @returns {{ value: number, unit: string }|number}
 */
export function convertWeight(value, from, options={}, _options={}) {
  if ( foundry.utils.getType(options) !== "Object" ) {
    foundry.utils.logCompatibilityWarning(
      "The `to` parameter for `convertWeight` is now passed in to the options object.",
      { since: "DnD5e 6.1", until: "DnD5e 6.3", once: true }
    );
    options = { ..._options, to: options };
  }

  const message = unit => `Weight unit ${unit} not defined in CONFIG.DND5E.weightUnits`;
  const result = _convertSystemUnits(value, from, CONFIG.DND5E.weightUnits, { ...options, message });
  if ( options.legacy !== false ) {
    foundry.utils.logCompatibilityWarning(
      "The `convertWeight` function has been altered to return value and units. Pass a `legacy` of `false` to the options to return the new value.",
      { since: "DnD5e 6.1", until: "DnD5e 6.3", once: true }
    );
    return result.value;
  }
  return result;
}

/* -------------------------------------------- */

/**
 * Convert from one unit to another using one of core's built-in unit types.
 * @param {number} value                                Value to display.
 * @param {string} from                                 The initial unit.
 * @param {Record<string, UnitConfiguration>} config    Configuration data for the available units.
 * @param {UnitConversionOptions} options
 * @param {function(string): string} [options.message]  Method used to produce the error message if unit not found.
 * @returns {{ value: number, unit: string }}
 */
export function _convertSystemUnits(value, from, config, {
  invertConversion, message, strict, system, truncate, to, validTargetUnits
}) {
  if ( (from === to) || (!to && system && (config[from]?.type === system)) ) {
    return { value: truncate ? Math.floor(value) : value, unit: from };
  }
  if ( strict && !config[from] ) throw new Error(message(from));
  if ( strict && to && !config[to] ) throw new Error(message(to));
  if ( !config[from] ) return { value: truncate ? Math.floor(value) : value, unit: from ?? to };

  // If measurement system is provided and no target unit, convert to equivalent unit in other measurement system
  if ( !to && system ) to = preferredUnit(from, { system, validTargetUnits, units: config });

  // If no target unit available, find largest unit in current measurement system that can represent number
  else if ( !to ) {
    const base = value * (config[from].conversion ?? 1);
    const unitOptions = Object.entries(config)
      .reduce((arr, [key, v]) => {
        if ( validTargetUnits && !validTargetUnits.has(key) ) return arr;
        const conversion = invertConversion ? 1 / v.conversion : v.conversion;
        const fits = truncate ? base >= conversion : ((base % conversion === 0) || (base >= conversion * 2));
        if ( fits && (config[from]?.type === v.type) ) arr.push({ key, conversion: v.conversion });
        return arr;
      }, [])
      .sort((lhs, rhs) => invertConversion ? lhs.conversion - rhs.conversion : rhs.conversion - lhs.conversion);
    to = unitOptions[0]?.key ?? from;
  }

  if ( !config[to] || (from === to) ) return { value: truncate ? Math.floor(value) : value, unit: from };
  const converted = value
    * (config[invertConversion ? to : from].conversion ?? 1)
    / (config[invertConversion ? from : to].conversion ?? 1);
  return { value: truncate ? Math.floor(converted) : converted, unit: to };
}

/* -------------------------------------------- */

/**
 * Default units to use depending on system setting.
 * @param {"length"|"travel"|"volume"|"weight"} type  Type of units to select.
 * @returns {string}
 */
export function defaultUnits(type) {
  const settingKey = type === "travel" ? "metricLengthUnits" : `metric${type.capitalize()}Units`;
  return CONFIG.DND5E.defaultUnits[type]?.[game.settings.get("dnd5e", settingKey) ? "metric" : "imperial"];
}

/* -------------------------------------------- */

/**
 * Cache of best unit conversions from one measurement system to another.
 * @type {Map<string, string>}
 */
const _measurementSystemConversionCache = new Map();

/**
 * Find the preferred unit from the config in the provided measurement system. Must provide either type or units.
 * @param {string} from                                       Original unit to find closest unit in preferred system.
 * @param {object} config
 * @param {"imperial"|"metric"} config.system                 Target measurement system.
 * @param {"length"|"speed"|"time"|"weight"} [config.type]    Type of unit to select.
 * @param {Record<string, UnitConfiguration>} [config.units]  Configuration data for the available units.
 * @param {Set<string>} [config.validTargetUnits]             Keys for units that can be used as the result.
 * @returns {string}
 */
export function preferredUnit(from, { system, type, units, validTargetUnits }={}) {
  if ( !units ) {
    switch ( type ) {
      case "length": units = CONFIG.DND5E.movementUnits; break;
      case "speed": units = CONFIG.DND5E.travelUnits; break;
      case "time": units = CONFIG.DND5E.timeUnits; break;
      case "weight": units = CONFIG.DND5E.weightUnits; break;
    }
  }

  const cacheKey = `${type}:${from}:${system}`;
  if ( validTargetUnits || !_measurementSystemConversionCache.has(cacheKey) ) {
    const baseConversion = Math.log10(units[from].conversion ?? 1);
    const unitOptions = Object.entries(units)
      .reduce((arr, [key, v]) => {
        if ( (system === v.type) && (!validTargetUnits || validTargetUnits.has(key)) ) {
          arr.push({ key, difference: Math.abs(Math.log10(v.conversion ?? 1) - baseConversion) });
        }
        return arr;
      }, [])
      .sort((lhs, rhs) => lhs.difference - rhs.difference);
    if ( validTargetUnits ) return unitOptions[0]?.key ?? from;
    _measurementSystemConversionCache.set(cacheKey, unitOptions[0]?.key ?? from);
  }
  return _measurementSystemConversionCache.get(cacheKey);
}

/* -------------------------------------------- */
/*  Validators                                  */
/* -------------------------------------------- */

const IDENTIFIER_REGEX = /^([a-zA-Z0-9_\-]+)$/i;

/**
 * Ensure the provided string contains only the characters allowed in identifiers.
 * @param {string} identifier
 * @param {object} [options={}]
 * @param {boolean} [options.allowType]  Consider an identifier with a single ":" to be valid. Only the portion after
 *                                       the colon must follow the strict identifier validation.
 * @returns {boolean}
 */
function isValidIdentifier(identifier, { allowType=false }={}) {
  if ( allowType ) {
    const split = identifier.split(":");
    if ( split.length > 2 ) return false;
    identifier = split[1];
  }
  return IDENTIFIER_REGEX.test(identifier);
}

export const validators = {
  IDENTIFIER_REGEX, isValidIdentifier
};

/* -------------------------------------------- */

/**
 * Determine whether the provided unit is usable within `Intl.NumberFormat`.
 * @param {string} unit
 * @returns {boolean}
 */
export function isValidUnit(unit) {
  if ( unit?.includes("-per-") ) return unit.split("-per-").every(u => isValidUnit(u));
  return Intl.supportedValuesOf("unit").includes(unit);
}

/* -------------------------------------------- */

/**
 * Test if a given string is serialized JSON, and parse it if so.
 * @param {string} raw  The raw value.
 * @returns {any}       The parsed value, or the original value if it was not serialized JSON.
 */
export function parseOrString(raw) {
  try { return JSON.parse(raw); } catch {}
  return raw;
}

/* -------------------------------------------- */
/*  Handlebars Template Helpers                 */
/* -------------------------------------------- */

/**
 * Define a set of template paths to pre-load. Pre-loaded templates are compiled and cached for fast access when
 * rendering. These paths will also be available as Handlebars partials by using the file name
 * (e.g. "dnd5e.actor-traits").
 * @returns {Promise}
 */
export async function preloadHandlebarsTemplates() {
  const partials = [
    // Shared Partials
    "systems/dnd5e/templates/shared/active-effects.hbs",
    "systems/dnd5e/templates/shared/sheet-warnings-dialog.hbs",
    "systems/dnd5e/templates/apps/parts/trait-list.hbs",
    "systems/dnd5e/templates/apps/parts/traits-list.hbs",

    // Active Effect Partials
    "systems/dnd5e/templates/effects/parts/effect-change-row.hbs",
    "systems/dnd5e/templates/effects/parts/effect-summary.hbs",

    // Actor Sheet Partials
    "systems/dnd5e/templates/actors/parts/actor-classes.hbs",
    "systems/dnd5e/templates/actors/parts/actor-trait-pills.hbs",
    "systems/dnd5e/templates/actors/parts/actor-features.hbs",
    "systems/dnd5e/templates/actors/parts/actor-spellbook.hbs",
    "systems/dnd5e/templates/actors/parts/actor-warnings.hbs",
    "systems/dnd5e/templates/actors/parts/biography-textbox.hbs",
    "systems/dnd5e/templates/actors/tabs/character-bastion.hbs",
    "systems/dnd5e/templates/actors/tabs/character-biography.hbs",
    "systems/dnd5e/templates/actors/tabs/character-details.hbs",
    "systems/dnd5e/templates/actors/tabs/creature-special-traits.hbs",
    "systems/dnd5e/templates/actors/tabs/npc-biography.hbs",

    // Chat Message Partials
    "systems/dnd5e/templates/chat/parts/card-activities.hbs",
    "systems/dnd5e/templates/chat/parts/card-buttons.hbs",
    "systems/dnd5e/templates/chat/parts/card-deltas.hbs",
    "systems/dnd5e/templates/chat/parts/card-face.hbs",
    "systems/dnd5e/templates/chat/parts/card-header.hbs",
    "systems/dnd5e/templates/chat/parts/card-rolls.hbs",
    "systems/dnd5e/templates/chat/parts/card-rows.hbs",
    "systems/dnd5e/templates/chat/parts/damage-breakdown.hbs",

    // Item Sheet Partials
    "systems/dnd5e/templates/items/details/details-background.hbs",
    "systems/dnd5e/templates/items/details/details-class.hbs",
    "systems/dnd5e/templates/items/details/details-consumable.hbs",
    "systems/dnd5e/templates/items/details/details-container.hbs",
    "systems/dnd5e/templates/items/details/details-equipment.hbs",
    "systems/dnd5e/templates/items/details/details-facility.hbs",
    "systems/dnd5e/templates/items/details/details-feat.hbs",
    "systems/dnd5e/templates/items/details/details-loot.hbs",
    "systems/dnd5e/templates/items/details/details-mountable.hbs",
    "systems/dnd5e/templates/items/details/details-renown.hbs",
    "systems/dnd5e/templates/items/details/details-species.hbs",
    "systems/dnd5e/templates/items/details/details-spell.hbs",
    "systems/dnd5e/templates/items/details/details-spellcasting.hbs",
    "systems/dnd5e/templates/items/details/details-starting-equipment.hbs",
    "systems/dnd5e/templates/items/details/details-subclass.hbs",
    "systems/dnd5e/templates/items/details/details-tool.hbs",
    "systems/dnd5e/templates/items/details/details-weapon.hbs",
    "systems/dnd5e/templates/items/parts/item-summary.hbs",
    "systems/dnd5e/templates/items/parts/item-tooltip.hbs",
    "systems/dnd5e/templates/items/parts/spell-block.hbs",

    // Field Partials
    "systems/dnd5e/templates/shared/fields/field-activation.hbs",
    "systems/dnd5e/templates/shared/fields/field-damage.hbs",
    "systems/dnd5e/templates/shared/fields/field-duration.hbs",
    "systems/dnd5e/templates/shared/fields/field-range.hbs",
    "systems/dnd5e/templates/shared/fields/field-targets.hbs",
    "systems/dnd5e/templates/shared/fields/field-uses.hbs",
    "systems/dnd5e/templates/shared/fields/fieldlist.hbs",
    "systems/dnd5e/templates/shared/fields/formlist.hbs",

    // Journal Partials
    "systems/dnd5e/templates/journal/parts/journal-legacy-traits.hbs",
    "systems/dnd5e/templates/journal/parts/journal-modern-traits.hbs",
    "systems/dnd5e/templates/journal/parts/journal-table.hbs",

    // Activity Partials
    "systems/dnd5e/templates/activity/parts/activity-usage-notes.hbs",

    // Advancement Partials
    "systems/dnd5e/templates/advancement/parts/advancement-controls.hbs"
  ];

  const paths = {};
  for ( const path of partials ) {
    paths[path.replace(".hbs", ".html")] = path;
    paths[`dnd5e.${path.split("/").pop().replace(".hbs", "")}`] = path;
  }

  return foundry.applications.handlebars.loadTemplates(paths);
}

/* -------------------------------------------- */

/**
 * A helper that converts the provided object into a series of `data-` entries.
 * @param {object} object   Object to convert into dataset entries.
 * @param {object} options  Handlebars options.
 * @returns {string}
 */
function dataset(object, options) {
  const entries = [];
  for ( let [key, value] of Object.entries(object ?? {}) ) {
    if ( value === undefined ) continue;
    key = key.replace(/[A-Z]+(?![a-z])|[A-Z]/g, (a, b) => (b ? "-" : "") + a.toLowerCase());
    entries.push(`data-${key}="${Handlebars.escapeExpression(value)}"`);
  }
  return new Handlebars.SafeString(entries.join(" "));
}

/* -------------------------------------------- */

/**
 * Create an icon element dynamically based on the provided icon string, supporting FontAwesome class strings
 * or paths to SVG or other image types.
 * @param {string} icon               Icon class or path.
 * @param {object} [options={}]
 * @param {string} [options.alt]      Alt text for the icon.
 * @param {string} [options.classes]  Classes to add to the icon.
 * @returns {HTMLElement|null}
 */
export function generateIcon(icon, { alt, classes }={}) {
  let element;
  if ( icon?.startsWith("fa") ) {
    element = document.createElement("i");
    element.className = icon;
  } else if ( icon ) {
    element = document.createElement(icon.endsWith(".svg") ? "dnd5e-icon" : "img");
    element.draggable = false;
    element.src = icon;
  } else {
    return null;
  }
  if ( alt ) element[element.tagName === "IMG" ? "alt" : "ariaLabel"] = alt;
  if ( classes ) element.classList.add(...classes.split(" "));
  return element;
}

/* -------------------------------------------- */

/**
 * A helper to create a set of <option> elements in a <select> block grouped together
 * in <optgroup> based on the provided categories.
 *
 * @param {SelectChoices} choices          Choices to format.
 * @param {object} [options]
 * @param {boolean} [options.localize]     Should the label be localized?
 * @param {string} [options.blank]         Name for the empty option, if one should be added.
 * @param {string} [options.labelAttr]     Attribute pointing to label string.
 * @param {string} [options.chosenAttr]    Attribute pointing to chosen boolean.
 * @param {string} [options.childrenAttr]  Attribute pointing to array of children.
 * @returns {Handlebars.SafeString}        Formatted option list.
 */
function groupedSelectOptions(choices, options) {
  const localize = options.hash.localize ?? false;
  const blank = options.hash.blank ?? null;
  const labelAttr = options.hash.labelAttr ?? "label";
  const chosenAttr = options.hash.chosenAttr ?? "chosen";
  const childrenAttr = options.hash.childrenAttr ?? "children";

  // Create an option
  const option = (name, label, chosen) => {
    if ( localize ) label = _loc(label);
    html += `<option value="${name}" ${chosen ? "selected" : ""}>${label}</option>`;
  };

  // Create a group
  const group = category => {
    let label = category[labelAttr];
    if ( localize ) _loc(label);
    html += `<optgroup label="${label}">`;
    children(category[childrenAttr]);
    html += "</optgroup>";
  };

  // Add children
  const children = children => {
    for ( let [name, child] of Object.entries(children) ) {
      if ( child[childrenAttr] ) group(child);
      else option(name, child[labelAttr], child[chosenAttr] ?? false);
    }
  };

  // Create the options
  let html = "";
  if ( blank !== null ) option("", blank);
  children(choices);
  return new Handlebars.SafeString(html);
}

/* -------------------------------------------- */

/**
 * A helper that fetch the appropriate item context from root and adds it to the first block parameter.
 * @param {object} context  Current evaluation context.
 * @param {object} options  Handlebars options.
 * @returns {string}
 */
function itemContext(context, options) {
  if ( arguments.length !== 2 ) throw new Error("#dnd5e-itemContext requires exactly one argument");
  if ( foundry.utils.getType(context) === "function" ) context = context.call(this);

  const ctx = options.data.root.itemContext?.[context.id];
  if ( !ctx ) {
    const inverse = options.inverse(this);
    if ( inverse ) return options.inverse(this);
  }

  return options.fn(context, { data: options.data, blockParams: [ctx] });
}

/* -------------------------------------------- */

/**
 * Conceal a section and display a notice if unidentified.
 * @param {boolean} conceal  Should the section be concealed?
 * @param {object} options   Handlebars options.
 * @returns {string}
 */
function concealSection(conceal, options) {
  let content = options.fn(this);
  if ( !conceal ) return content;

  content = `<div inert>
    ${content}
  </div>
  <div class="unidentified-notice">
      <div>
          <strong>${_loc("DND5E.Unidentified.Title")}</strong>
          <p>${_loc("DND5E.Unidentified.Notice")}</p>
      </div>
  </div>`;
  return content;
}

/* -------------------------------------------- */

/**
 * Construct an object from the provided arguments.
 * @param {object} options       Handlebars options.
 * @param {object} options.hash
 * @returns {object}
 */
function makeObject({ hash }) {
  return hash;
}

/* -------------------------------------------- */

/**
 * Register custom Handlebars helpers used by 5e.
 */
export function registerHandlebarsHelpers() {
  const curryUnitFormatter = method => (value, { hash }) => {
    const { unit, ...options } = hash;
    return method(value, unit, options);
  };
  Handlebars.registerHelper({
    getProperty: foundry.utils.getProperty,
    "dnd5e-concealSection": concealSection,
    "dnd5e-dataset": dataset,
    "dnd5e-icon": (icon, { hash: options }) => {
      let element = generateIcon(icon, options);
      if ( !element && options.fallback ) element = generateIcon(options.fallback, options);
      return element ? new Handlebars.SafeString(element.outerHTML) : "";
    },
    "dnd5e-formatCR": (value, options) => formatCR(value, options.hash),
    "dnd5e-formatLength": curryUnitFormatter(formatLength),
    "dnd5e-formatModifier": formatModifier,
    "dnd5e-formatTravelSpeed": curryUnitFormatter(formatTravelSpeed),
    "dnd5e-formatTime": curryUnitFormatter(formatTime),
    "dnd5e-formatVolume": curryUnitFormatter(formatVolume),
    "dnd5e-formatWeight": curryUnitFormatter(formatWeight),
    "dnd5e-groupedSelectOptions": groupedSelectOptions,
    "dnd5e-itemContext": itemContext,
    "dnd5e-linkForUuid": (uuid, options) => linkForUuid(uuid, options.hash),
    "dnd5e-numberFormat": (value, options) => formatNumber(value, options.hash),
    "dnd5e-numberParts": (value, options) => formatNumberParts(value, options.hash),
    "dnd5e-object": makeObject,
    "dnd5e-tooltip": ({ hash }) => loadingTooltip(hash)
  });
}

/* -------------------------------------------- */
/*  Config Pre-Localization                     */
/* -------------------------------------------- */

/**
 * Storage for pre-localization configuration.
 * @type {object}
 * @private
 */
const _preLocalizationRegistrations = {};

/**
 * Mark the provided config key to be pre-localized during the init stage.
 * @param {string} configKeyPath          Key path within `CONFIG.DND5E` to localize.
 * @param {object} [options={}]
 * @param {string} [options.key]          If each entry in the config enum is an object,
 *                                        localize and sort using this property.
 * @param {string[]} [options.keys=[]]    Array of localization keys. First key listed will be used for sorting
 *                                        if multiple are provided.
 * @param {boolean} [options.sort=false]  Sort this config enum, using the key if set.
 */
export function preLocalize(configKeyPath, { key, keys=[], sort=false }={}) {
  if ( key ) keys.unshift(key);
  _preLocalizationRegistrations[configKeyPath] = { keys, sort };
}

/* -------------------------------------------- */

/**
 * Execute previously defined pre-localization tasks on the provided config object.
 * @param {object} config  The `CONFIG.DND5E` object to localize and sort. *Will be mutated.*
 */
export function performPreLocalization(config) {
  for ( const [keyPath, settings] of Object.entries(_preLocalizationRegistrations) ) {
    const target = foundry.utils.getProperty(config, keyPath);
    if ( !target ) continue;
    _localizeObject(target, settings.keys);
    if ( settings.sort ) foundry.utils.setProperty(config, keyPath, sortObjectEntries(target, settings.keys[0]));
  }

  // Localize & sort status effects
  for ( const s of Object.values(CONFIG.statusEffects) ) s.name = _loc(s.name);
}

/* -------------------------------------------- */

/**
 * Localize the values of a configuration object by translating them in-place.
 * @param {object} obj       The configuration object to localize.
 * @param {string[]} [keys]  List of inner keys that should be localized if this is an object.
 * @private
 */
function _localizeObject(obj, keys) {
  for ( const [k, v] of Object.entries(obj) ) {
    const type = typeof v;
    if ( type === "string" ) {
      obj[k] = _loc(v);
      continue;
    }

    if ( type !== "object" ) {
      console.error(new Error(
        `Pre-localized configuration values must be a string or object, ${type} found for "${k}" instead.`
      ));
      continue;
    }
    if ( !keys?.length ) {
      console.error(new Error(
        "Localization keys must be provided for pre-localizing when target is an object."
      ));
      continue;
    }

    for ( const key of keys ) {
      const value = foundry.utils.getProperty(v, key);
      if ( !value ) continue;
      foundry.utils.setProperty(v, key, _loc(value));
    }
  }
}

/* -------------------------------------------- */
/*  Localization                                */
/* -------------------------------------------- */

/**
 * A cache of already-fetched labels for faster lookup.
 * @type {Record<string, Map<string, string>>}
 */
const _attributeLabelCache = {
  activity: new Map(),
  actor: new Map(),
  item: new Map()
};

/**
 * Convert an attribute path to a human-readable label. Assumes paths are on an actor unless an reference item
 * is provided.
 * @param {string} attr                       The attribute path.
 * @param {object} [options]
 * @param {Actor5e} [options.actor]           An optional reference actor.
 * @param {Item5e|true} [options.item]        An optional reference item, or `true` to treat it as a generic item.
 * @param {boolean} [options.prefixItemName]  Prefix label with item name when applied to item or activity.
 * @returns {string|void}
 */
export function getHumanReadableAttributeLabel(attr, { actor, item, prefixItemName=true }={}) {
  attr = ActiveEffect.implementation.SHIM_FIELDS[attr]?.key ?? attr;
  if ( attr.startsWith("roll.item.") ) attr = attr.slice(5);
  else if ( attr.startsWith("sourceItem.") ) attr = `item.${attr.slice(11)}`;
  if ( attr.startsWith("system.") ) attr = attr.slice(7);
  else if ( attr.startsWith("item.") ) {
    attr = attr.slice(5);
    item ??= true;
  }

  // Check any actor-specific names first.
  if ( attr.match(/^resources\.(?:primary|secondary|tertiary)/) && actor ) {
    const key = attr.replace(/\.value$/, "");
    const resource = foundry.utils.getProperty(actor, `system.${key}`);
    if ( resource?.label ) return resource.label;
  }

  if ( (attr === "details.xp.value") && actor?.system.isNPC ) {
    return _loc("DND5E.ExperiencePoints.Value");
  }

  const getUnknownLabel = (attr, options) => {
    /**
     * A hook event that fires when a human readable attribute label couldn't be found.
     * @function dnd5e.getUnknownAttributeLabel
     * @memberof hookEvents
     * @param {string} attribute  Attribute for which to generate a label.
     * @param {object} options
     * @param {Actor5e} [options.actor]  An optional reference actor.
     * @param {Item5e} [options.item]    An optional reference item.
     * @param {string} [options.label]   Label that can be set to define the label to use.
     */
    Hooks.callAll("dnd5e.getUnknownAttributeLabel", attr, options);
    return options.label;
  };

  if ( attr.startsWith(".") && actor ) {
    // TODO: Remove `strict: false` when https://github.com/foundryvtt/foundryvtt/issues/11214 is resolved
    // Only necessary when opening the token config for an actor in a compendium
    const item = fromUuidSync(attr, { relative: actor, strict: false });
    return item?.name ?? getUnknownLabel(attr, { actor, item });
  }

  // Check if the attribute is already in cache
  let label = item ? null : _attributeLabelCache.actor.get(attr);
  if ( label ) return label;
  let name;
  let type = "actor";

  const getSchemaLabel = (attr, type, doc) => {
    if ( attr === "name" ) return "DND5E.BASE.Name";
    if ( attr === "img" ) return "DND5E.BASE.Image";
    if ( doc instanceof foundry.abstract.Document ) return doc.system.schema.getField(attr)?.label;
    else if ( doc instanceof foundry.abstract.DataModel ) return doc.getField(attr)?.label;
    for ( const model of Object.values(CONFIG[type].dataModels) ) {
      const field = model.schema.getField(attr);
      if ( field ) return field.label;
    }
  };

  // Classes
  if ( attr.startsWith("classes.") ) {
    const [, identifier, ...rest] = attr.split(".");
    attr = rest.join(".");
    name = dnd5e.registry.classes.get(identifier)?.name ?? identifier;
    item = dnd5e.dataModels.item.ClassData;
  }

  // Activity labels
  if ( (item instanceof Item) && attr.startsWith("activities.") ) {
    let [, activityId, ...keyPath] = attr.split(".");
    const activity = item.system.activities?.get(activityId);
    if ( !activity ) return attr;
    attr = keyPath.join(".");
    name = prefixItemName ? `${item.name}: ${activity.name}` : activity.name;
    type = "activity";
    if ( _attributeLabelCache.activity.has(attr) ) label = _attributeLabelCache.activity.get(attr);
    else if ( attr === "uses.spent" ) label = "DND5E.Uses";
  }
  else if ( attr.startsWith("activities[") ) {
    let [type, ...keyPath] = attr.split(".");
    type = type.replace("activities[", "").replace("]", "");
    const field = CONFIG.DND5E.activityTypes[type]?.documentClass?.schema.getField(keyPath.join("."));
    label = field?.label;
    type = "activity";
  }

  // Item labels
  else if ( item ) {
    if ( prefixItemName && (item instanceof Item) ) name = item.name;
    type = "item";
    if ( _attributeLabelCache.item.has(attr) ) label = _attributeLabelCache.item.get(attr);
    else if ( attr === "ability" ) label = "DND5E.ATTACK.FIELDS.attack.abilities.label";
    else if ( attr === "attack.bonus" ) label = "DND5E.ATTACK.FIELDS.attack.bonus.label";
    else if ( attr === "attack.flat" ) label = "DND5E.ATTACK.FIELDS.attack.flat.label";
    else if ( attr === "damageBonus" ) label = "DND5E.BonusDamage";
    else if ( attr === "damage.parts" ) label = "DND5E.DAMAGE.FIELDS.damage.parts.label";
    else if ( attr === "damage.types" ) label = "DND5E.DAMAGE.FIELDS.damage.parts.FIELDS.types.label";
    else if ( attr === "hd.spent" ) label = "DND5E.HitDice";
    else if ( attr === "level" ) label = "DND5E.Level";
    else if ( attr === "properties" ) label = "DND5E.Properties";
    else if ( attr === "save.dc" ) label = "DND5E.SAVE.FIELDS.save.dc.formula.label";
    else if ( attr === "save.scaling" ) label = "DND5E.SAVE.FIELDS.save.dc.calculation.label";
    else if ( attr === "uses.spent" ) label = "DND5E.Uses";
    else label = getSchemaLabel(attr, "Item", item);
  }

  // Flags
  else if ( attr.startsWith("flags.dnd5e.") ) {
    const key = attr.replace("flags.dnd5e.", "");
    if ( key in CONFIG.DND5E.characterFlags ) label = CONFIG.DND5E.characterFlags[key].name;
  }

  // Tokens
  else if ( attr.startsWith("token.") ) {
    if ( attr === "token.light.dim" ) label = _loc("DND5E.TOKEN.Attribute.LightDimRadius");
    else if ( attr === "token.light.bright" ) label = _loc("DND5E.TOKEN.Attribute.LightBrightRadius");
    else label = TokenDocument.schema.getField(attr.slice(6))?.label;
    if ( label ) label = _loc("DND5E.TOKEN.Attribute.Label", { attribute: label });
  }

  // Abilities
  else if ( attr.startsWith("abilities.") || attr.startsWith("attributes.ac.clamped.") ) {
    const [key, ...keyPath] = attr.split(".").slice(attr.startsWith("abilities.") ? 1 : 3);
    const mapping = dnd5e.dataModels.actor.CharacterData.schema.getField("abilities");
    label = mapping.getFieldLabel(key, keyPath.toReversed());
  }

  // Attributes
  else if ( (attr === "attributes.ac.value") || (attr === "attributes.ac.flat") ) label = "DND5E.ArmorClass";
  else if ( attr === "attributes.actions.value" ) label = "DND5E.VEHICLE.FIELDS.attributes.actions.label";
  else if ( attr === "attributes.init.total" ) label = "DND5E.INITIATIVE.FIELDS.attributes.init.roll.bonus.label";
  else if ( attr === "attributes.spell.attack" ) label = "DND5E.SpellAttackBonus";
  else if ( attr === "attributes.spell.dc" ) label = "DND5E.SpellDC";
  else if ( attr.startsWith("attributes.movement.") ) label = CONFIG.DND5E.movementTypes[attr.split(".").at(-1)]?.label;
  else if ( attr.startsWith("attributes.senses.") ) label = CONFIG.DND5E.senses[attr.split(".").at(-1)]?.label;

  // Currency
  else if ( attr.startsWith("currency.") ) {
    const [, key] = attr.split(".");
    label = CONFIG.DND5E.currencies[key]?.label;
  }

  // Resources
  else if ( attr === "resources.legact.spent" ) label = "DND5E.LegendaryAction.LabelPl";
  else if ( attr === "resources.legact.value" ) label = "DND5E.LegendaryAction.Remaining";
  else if ( attr === "resources.legres.spent" ) label = "DND5E.LegendaryResistance.LabelPl";
  else if ( attr === "resources.legres.value" ) label = "DND5E.LegendaryResistance.Remaining";

  // Rolls
  else if ( attr.startsWith("roll.") ) {
    const key = `DND5E.ROLL.Description.${attr.slice(5)}`;
    if ( game.i18n.has(key) ) label = key;
  }

  // Scale Values
  else if ( attr.startsWith("scale.") && actor ) {
    const [, docIdentifier, scaleIdentifier, ...rest] = attr.split(".");
    const scaleValue = foundry.utils.getProperty(actor.system, `scale.${docIdentifier}.${scaleIdentifier}`);
    if ( scaleValue?.parent ) {
      label = scaleValue.parent.name;
      if ( rest.length ) {
        const field = scaleValue.schema.getField(rest.join("."));
        if ( field ) label = `${label}: ${field.label}`;
      }
    }
  }

  // Skills
  else if ( attr.startsWith("skills.") ) {
    const [, key, ...keyPath] = attr.split(".");
    if ( keyPath.at(-1) === "passive" ) {
      label = _loc("DND5E.SkillPassiveScore", { skill: CONFIG.DND5E.skills[key]?.label });
    } else {
      const mapping = dnd5e.dataModels.actor.CharacterData.schema.getField("skills");
      label = mapping.getFieldLabel(key, keyPath.toReversed());
    }
  }

  // Spell slots
  else if ( attr.startsWith("spells.") ) {
    const [, key] = attr.split(".");
    if ( !/spell\d+/.test(key) ) label = `DND5E.SpellSlots${key.capitalize()}`;
    else {
      const plurals = new Intl.PluralRules(game.i18n.lang, { type: "ordinal" });
      const level = Number(key.slice(5));
      label = _loc(`DND5E.SpellSlotsN.${plurals.select(level)}`, { n: level });
    }
  }

  // Status Effects
  else if ( attr.startsWith("statuses.") ) {
    const key = attr.slice(9);
    label = CONFIG.statusEffects[key]?.name;
  }

  // Subclasses
  else if ( attr.startsWith("subclasses.") ) {
    const [, identifier, ...rest] = attr.split(".");
    attr = rest.join(".");
    name = dnd5e.registry.subclasses.get(identifier)?.name ?? identifier;
    if ( attr === "levels" ) label = "DND5E.LevelPl";
  }

  // Tools
  else if ( attr.startsWith("tools.") ) {
    const [, key, ...keyPath] = attr.split(".");
    const mapping = dnd5e.dataModels.actor.CharacterData.schema.getField("tools");
    label = mapping.getFieldLabel(key, keyPath.toReversed());
  }

  // Traits
  else if ( attr.startsWith("traits.dm.amount.") || attr.startsWith("traits.hm.amount.") ) {
    const key = attr.slice(17);
    const mapping = dnd5e.dataModels.actor.CharacterData.schema.getField(attr.slice(0, 16));
    label = mapping.getFieldLabel(key);
  }
  else if ( attr.startsWith("traits.languages.communication.") ) {
    const [key, ...path] = attr.slice(31).split(".");
    const mapping = dnd5e.dataModels.actor.CharacterData.schema.getField("traits.languages.communication");
    label = mapping.getFieldLabel(key, path.reverse());
  }

  // Attempt to find the attribute in a data model
  if ( !label && (type === "actor") ) label = getSchemaLabel(attr, "Actor", actor);

  // Call hook if no label is available
  if ( !label ) label = getUnknownLabel(attr, { actor, item });

  if ( label ) {
    label = _loc(String(label));
    _attributeLabelCache[type].set(attr, label);
    if ( name ) label = `${name} ${label}`;
  }

  return label;
}

/* -------------------------------------------- */

/**
 * Perform pre-localization on the contents of a SchemaField. Necessary because the `localizeSchema` method
 * on `Localization` is private.
 * @param {SchemaField} schema
 * @param {string[]} prefixes
 */
export function localizeSchema(schema, prefixes) {
  foundry.helpers.Localization.localizeDataModel({ schema }, { prefixes });
}

/* -------------------------------------------- */

/**
 * Split a semi-colon-separated list and clean out any empty entries.
 * @param {string} input
 * @returns {string[]}
 */
export function splitSemicolons(input="") {
  return input.split(";").map(t => t.trim()).filter(t => t);
}

/* -------------------------------------------- */
/*  Migration                                   */
/* -------------------------------------------- */

/**
 * Synchronize the spells for all Actors in some collection with source data from an Item compendium pack.
 * @param {CompendiumCollection} actorPack      An Actor compendium pack which will be updated
 * @param {CompendiumCollection} spellsPack     An Item compendium pack which provides source data for spells
 * @returns {Promise<void>}
 */
export async function synchronizeActorSpells(actorPack, spellsPack) {

  // Load all actors and spells
  const actors = await actorPack.getDocuments();
  const spells = await spellsPack.getDocuments();
  const spellsMap = spells.reduce((obj, item) => {
    obj[item.name] = item;
    return obj;
  }, {});

  // Unlock the pack
  await actorPack.configure({ locked: false });

  // Iterate over actors
  SceneNavigation.displayProgressBar({ label: "Synchronizing Spell Data", pct: 0 });
  for ( const [i, actor] of actors.entries() ) {
    const { toDelete, toCreate } = _synchronizeActorSpells(actor, spellsMap);
    if ( toDelete.length ) await actor.deleteEmbeddedDocuments("Item", toDelete);
    if ( toCreate.length ) await actor.createEmbeddedDocuments("Item", toCreate, { keepId: true });
    console.debug(`${actor.name} | Synchronized ${toCreate.length} spells`);
    SceneNavigation.displayProgressBar({ label: actor.name, pct: ((i / actors.length) * 100).toFixed(0) });
  }

  // Re-lock the pack
  await actorPack.configure({ locked: true });
  SceneNavigation.displayProgressBar({ label: "Synchronizing Spell Data", pct: 100 });
}

/* -------------------------------------------- */

/**
 * A helper function to synchronize spell data for a specific Actor.
 * @param {Actor5e} actor
 * @param {Object<string,Item5e>} spellsMap
 * @returns {{toDelete: string[], toCreate: object[]}}
 * @private
 */
function _synchronizeActorSpells(actor, spellsMap) {
  const spells = actor.itemTypes.spell;
  const toDelete = [];
  const toCreate = [];
  if ( !spells.length ) return { toDelete, toCreate };

  for ( const spell of spells ) {
    const source = spellsMap[spell.name];
    if ( !source ) {
      console.warn(`${actor.name} | ${spell.name} | Does not exist in spells compendium pack`);
      continue;
    }

    // Combine source data with the preparation and uses data from the actor
    const spellData = source.toObject();
    const { preparation, uses, save } = spell.toObject().system;
    Object.assign(spellData.system, { preparation, uses });
    spellData.system.save.dc = save.dc;
    foundry.utils.setProperty(spellData, "_stats.compendiumSource", source.uuid);

    // Record spells to be deleted and created
    toDelete.push(spell.id);
    toCreate.push(spellData);
  }
  return { toDelete, toCreate };
}
