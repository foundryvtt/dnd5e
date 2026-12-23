/**
 * @import { FilterDescription } from "../_types.mjs";
 * @import { SheetTabDescriptor5e } from "./api/_types.mjs";
 */

/**
 * @typedef AwardOptions
 * @property {Record<string, number>|null} currency  Amount of each currency to award.
 * @property {boolean} each                          Distribute full award to each destination, rather than dividing it
 *                                                   among the destinations.
 * @property {boolean} inspiration                   Whether to award inspiration.
 * @property {Set<string>} savedDestinations         Set of IDs for previously selected destinations.
 * @property {number|null} xp                        Amount of experience points to award.
 */

/* -------------------------------------------- */

/**
 * @typedef CurrencyUpdateOptions
 * @property {boolean} [exact=true]                    Prioritize deducting the requested denomination first.
 * @property {boolean} [makeChange=true]               Convert higher denominations to fulfill the request if needed.
 * @property {"high"|"low"|string[]} [priority="low"]  Prioritize higher denominations before lower, or vice-versa. If
 *                                                     an array of denominations is passed, this exact order is used,
 *                                                     skipping any denominations that are omitted.
 * @property {boolean} [recursive=false]               Deduct currency from containers as well as the base Actor. TODO
 */

/* -------------------------------------------- */

/**
 * @typedef {ApplicationConfiguration} CompendiumBrowserConfiguration
 * @property {{locked: CompendiumBrowserFilters, initial: CompendiumBrowserFilters}} filters  Filters to set to start.
 *                                              Locked filters won't be able to be changed by the user. Initial filters
 *                                              will be set to start but can be changed.
 * @property {string|null} hint                 Hint displayed in the interface.
 * @property {CompendiumBrowserSelectionConfiguration} selection     Configuration used to define document selections.
 * @property {object} prerequisites
 * @property {boolean} prerequisites.enforce        Prevent selection of results that fail validation.
 * @property {boolean} prerequisites.fullDocuments  Require the full documents to be fetched for evaluation.
 * @property {ValidatePrerequisitesCallback} prerequisites.validate  Callback used to evaluate prerequisites.
 */

/**
 * @typedef CompendiumBrowserSelectionConfiguration
 * @property {number|null} min                  Minimum number of documents that must be selected.
 * @property {number|null} max                  Maximum number of documents that must be selected.
 */

/**
 * @typedef CompendiumBrowserFilters
 * @property {boolean} [exclusive]     When used in locked filters, locks all choices within filter categories that have
 *                                     explicit values, preventing additional selections. Categories without values
 *                                     remain unlocked.
 * @property {string} [documentClass]  Document type to fetch (e.g. Actor or Item).
 * @property {Set<string>} [types]     Individual document subtypes to filter upon (e.g. "loot", "class", "npc").
 * @property {object} [additional]     Additional type-specific filters applied.
 * @property {FilterDescription[]} [arbitrary]  Additional arbitrary filters to apply, not displayed in the UI.
 *                                     Only available as part of locked filters.
 * @property {string} [name]           A substring to filter by Document name.
 */

/**
 * Filter definition object for additional filters in the Compendium Browser.
 *
 * @typedef CompendiumBrowserFilterDefinitionEntry
 * @property {string} label                                   Localizable label for the filter.
 * @property {"boolean"|"range"|"set"} type                   Type of filter control to display.
 * @property {object} config                                  Type-specific configuration data.
 * @property {CompendiumBrowserCreateFilters} [createFilter]  Method that can be called to create filters.
 */

/**
 * @callback CompendiumBrowserFilterCreateFilters
 * @param {FilterDescription[]} filters                        Array of filters to be applied that should be mutated.
 * @param {*} value                                            Value of the filter.
 * @param {CompendiumBrowserFilterDefinitionEntry} definition  Definition for this filter.
 */

/**
 * @typedef {Map<string, CompendiumBrowserFilterDefinitionEntry>} CompendiumBrowserFilterDefinition
 */

/**
 * @typedef {SheetTabDescriptor5e} CompendiumBrowserTabDescriptor5e
 * @property {string} documentClass  The class of Documents this tab contains.
 * @property {string[]} [types]      The sub-types of Documents this tab contains, otherwise all types of the Document
 *                                   class are assumed.
 * @property {boolean} [advanced]    Is this tab only available in the advanced browsing mode.
 */

/**
 * @typedef PrerequisiteValidationResult
 * @property {string} label           Label describing the prerequisite.
 * @property {boolean} [quiet=false]  Only display in mark compendium browser if invalid.
 * @property {boolean|null} valid     Whether the prerequisite is valid or not, or `null` if it couldn't be evaluated.
 */

/**
 * @typedef {Map<string, PrerequisiteValidationResult>} PrerequisiteValidationResults
 */

/**
 * @callback ValidatePrerequisitesCallback
 * @param {Document|object} doc  Document for which to evaluate the prerequisites.
 * @returns {PrerequisiteValidationResults|void}
 */

/* -------------------------------------------- */

/**
 * Description for a single part of a property attribution.
 *
 * @typedef PropertyAttributionDescription
 * @property {string} label               Descriptive label that will be displayed. If the label is in the form
 *                                        of an @ property, the system will try to turn it into a human-readable label.
 * @property {string} type                Active effect application type.
 * @property {number} value               Value of this step.
 * @property {ActiveEffect5e} [document]  Active effect applying this attribution, if any.
 */

/* -------------------------------------------- */

/**
 * @typedef OfficialModuleListing
 * @property {string} name                 Display name in the interface.
 * @property {string} description          Brief description in HTML.
 * @property {string[]} [disabledSources]  System compendium packs to disable in CB sources when module is enabled.
 */
