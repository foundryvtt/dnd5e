import { getHumanReadableAttributeLabel } from "./utils.mjs";

/**
 * @import { AttributeLabelOptions, FilterDescription } from "./_types.mjs";
 */

/**
 * Class for storing a filter definition for easy evaluation.
 */
export class Filter {
  constructor(definition) {
    this.#definition = definition;
  }

  /* -------------------------------------------- */
  /*  Properties                                  */
  /* -------------------------------------------- */

  /**
   * The underlying filter definition.
   * @type {FilterDescription|FilterDescription[]}
   */
  #definition;

  /* -------------------------------------------- */

  /**
   * Determine if this filter has anything to check.
   * @type {boolean}
   */
  get isEmpty() {
    return foundry.utils.isEmpty(this.#definition);
  }

  /* -------------------------------------------- */
  /*  Methods                                     */
  /* -------------------------------------------- */

  /**
   * Check some data against the filter to determine if it matches.
   * @param {object} data  Arbitrary data object to check.
   * @returns {boolean}
   */
  check(data) {
    try {
      if ( this.isEmpty ) return true;
      else return performCheck(data, this.#definition);
    } catch ( err ) {
      console.error(err);
      return false;
    }
  }

  /* -------------------------------------------- */

  /**
   * Evaluate all individual parts of the filter and track the validity of each part.
   * Doesn't exit early and making it more expensive than `Filter#check`.
   * @param {object} data  Arbitrary data object to check.
   * @returns {{ results: Map<FilterDescription, boolean>, valid: boolean }}
   */
  evaluate(data) {
    const results = new Map();
    return { results, valid: this.isEmpty || _evaluate(data, this.#definition, results) };
  }

  /* -------------------------------------------- */

  /**
   * Create a human-readable label for this filter.
   * @param {AttributeLabelOptions} [options={}]  Options used to generate the appropriate labels.
   * @param {object} [options.data]               Arbitrary data object to check. When provided the label will wrap
   *                                              each filter part in a `<span>` with a class indicating whether or
   *                                              not that part was valid.
   * @returns {string}
   */
  makeLabel(options={}) {
    try {
      return _label(this.#definition, options);
    } catch ( err ) {
      return err.message;
    }
  }

  /* -------------------------------------------- */

  /**
   * Evaluate the callback for each individual filter, returning early if the callback returns `true` for any filter.
   * @param {Function} cb
   * @returns {boolean}
   */
  some(cb) {
    return _some(cb, this.#definition);
  }

  /* -------------------------------------------- */

  /**
   * Create a JSON string for this Filter's definition.
   * @returns {string}
   */
  toJSONString() {
    return JSON.stringify(this.#definition, undefined, 2);
  }
}

/* -------------------------------------------- */
/*  Checking Functions                          */
/* -------------------------------------------- */

/**
 * Check some data against a filter to determine if it matches.
 * @param {object} data                                   Data to check.
 * @param {FilterDescription|FilterDescription[]} filter  Filter to compare against.
 * @returns {boolean}
 * @throws
 */
export function performCheck(data, filter=[]) {
  if ( Array.isArray(filter) ) return AND(data, filter);
  return _check(data, filter.k, filter.v, filter.o);
}

/* -------------------------------------------- */

/**
 * Determine the unique keys referenced by a set of filters.
 * @param {FilterDescription[]} filter  Filter to examine.
 * @returns {Set<string>}
 */
export function uniqueKeys(filter=[]) {
  const keys = new Set();
  const _uniqueKeys = filters => {
    for ( const f of filters ) {
      const operator = f.o in OPERATOR_FUNCTIONS;
      if ( operator && Array.isArray(f.v) ) _uniqueKeys(f.v);
      else if ( f.o === "NOT" ) _uniqueKeys([f.v]);
      else if ( !operator ) keys.add(f.k);
    }
  };
  _uniqueKeys(filter);
  return keys;
}

/* -------------------------------------------- */

/**
 * Internal check implementation.
 * @param {object} data                 Data to check.
 * @param {string} [keyPath]            Path to individual piece within data to check.
 * @param {*} value                     Value to compare against or additional filters.
 * @param {string} [operation="exact"]  Checking function to use.
 * @returns {boolean}
 * @internal
 * @throws
 */
function _check(data, keyPath, value, operation="exact") {
  const operator = OPERATOR_FUNCTIONS[operation];
  if ( operator ) return operator(data, value);

  const comparison = COMPARISON_FUNCTIONS[operation];
  if ( !comparison ) throw new Error(_loc("DND5E.FILTER.Warning.InvalidOperator", { operator }));
  if ( !keyPath ) throw new Error(_loc("DND5E.FILTER.Warning.MalformedComparison", { operator }));
  return comparison(foundry.utils.getProperty(data, keyPath), value);
}

/* -------------------------------------------- */

/**
 * Evaluate all filter parts recursively and store the result for each part.
 * @param {object} data                                   Data to check.
 * @param {FilterDescription|FilterDescription[]} filter  Filter to examine.
 * @param {Map<FilterDescription, boolean>} results       Map that stores the final results for each filter part.
 * @returns {boolean}
 */
function _evaluate(data, filter, results) {
  let valid = false;
  try {
    if ( Array.isArray(filter) ) return filter.map(f => _evaluate(data, f, results)).every(_ => _);
    if ( (filter.o === "AND") || (filter.o === "OR") || (filter.o === "NAND") || (filter.o === "NOR") ) {
      const parts = filter.v.map(f => _evaluate(data, f, results));
      valid = filter.o === "AND" ? parts.every(_ => _) : parts.some(_ => _);
      if ( (filter.o === "NAND") || (filter.o === "NOR") ) valid = !valid;
    } else if ( filter.o === "XOR" ) {
      let currentResult = _evaluate(data, filter.v[0], results);
      for ( let i = 1; i < filter.v.length; i++ ) {
        currentResult ^= _evaluate(data, filter.v[i], results);
      }
      valid = Boolean(currentResult);
    } else {
      valid = performCheck(data, filter);
    }
  } catch ( err ) {
    console.error(err);
  }
  results.set(filter, valid);
  return valid;
}

/* -------------------------------------------- */

/**
 * Generate a label for the provided filter.
 * @param {FilterDescription|FilterDescription[]} [filter=[]]
 * @param {AttributeLabelOptions} [options={}]
 * @returns {string}
 * @internal
 * @throws
 */
function _label(filter=[], options={}) {
  if ( Array.isArray(filter) ) {
    if ( !filter.length ) return "";
    if ( filter.length > 1 ) return _label({ o: "AND", v: filter }, options);
    filter = filter[0];
  }

  const { results, ...labelOptions } = options;
  const { k, o="exact", v, label } = filter;
  let result = "";

  if ( label ) result = label;

  else if ( o in OPERATOR_FUNCTIONS ) {
    let data;
    const childOptions = (o === "AND") || (o === "OR") ? options : labelOptions;
    if ( Array.isArray(v) ) {
      const values = v.map(value => _label(value, childOptions));
      data = {
        conjunction: game.i18n.getListFormatter({ type: "conjunction" }).format(values),
        disjunction: game.i18n.getListFormatter({ type: "disjunction" }).format(values)
      };
    } else data = { value: _label(v, childOptions) };
    result = _loc(`DND5E.FILTER.Description.Operator.${o}`, data);
  }

  else if ( o in COMPARISON_FUNCTIONS ) {
    if ( !k ) throw new Error(_loc("DND5E.FILTER.Warning.MalformedComparison", { operator: o }));
    const data = { label: getHumanReadableAttributeLabel(k, labelOptions) || k };
    const type = (o === "hasall") || (o === "subsetof") ? "conjunction" : "disjunction";
    data.value = game.i18n.getListFormatter({ type }).format(
      (Array.isArray(v) ? v : [v])
        .map(e => o.startsWith("has") && foundry.utils.isPlainObject(e) ? _label(e, labelOptions) : String(e))
    );
    const label = _loc(`DND5E.FILTER.Description.Comparison.${o}`, data);
    if ( (o === "empty") && (v === false) ) return _loc("DND5E.FILTER.Description.Operator.NOT", { value: label });
    result = label;
  }

  else throw new Error(_loc("DND5E.FILTER.Warning.InvalidOperator", { operator: o }));

  if ( !result || !results?.has(filter) ) return result;
  return `<span class="filter-part ${results.get(filter) ? "valid" : "invalid"}">${result}</span>`;
}

/* -------------------------------------------- */

/**
 * Evaluate the callback for each individual filter, returning early if the callback returns `true` for any filter.
 * @param {Function} cb
 * @param {FilterDescription|FilterDescription[]} filter
 * @returns {boolean}
 * @internal
 */
function _some(cb, filter=[]) {
  if ( Array.isArray(filter) && filter.some(f => _some(cb, f)) ) return true;
  if ( !foundry.utils.isPlainObject(filter) ) return false;
  if ( cb(filter) === true ) return true;
  if ( filter.o in OPERATOR_FUNCTIONS ) return _some(cb, filter.v);
  return false;
}

/* -------------------------------------------- */
/*  Operator Functions                          */
/* -------------------------------------------- */

/**
 * Operator functions.
 * @enum {Function}
 */
export const OPERATOR_FUNCTIONS = {
  AND, NAND, OR, NOR, XOR, NOT
};

/* -------------------------------------------- */

/**
 * Perform an AND check against all filters.
 * @param {object} data                 Data to check.
 * @param {FilterDescription[]} filter  Filter to compare against.
 * @returns {boolean}
 */
export function AND(data, filter) {
  return filter.every(({ k, v, o }) => _check(data, k, v, o));
}

/* -------------------------------------------- */

/**
 * Perform an NAND check against all filters.
 * @param {object} data                 Data to check.
 * @param {FilterDescription[]} filter  Filter to compare against.
 * @returns {boolean}
 */
export function NAND(data, filter) {
  return !filter.every(({ k, v, o }) => _check(data, k, v, o));
}

/* -------------------------------------------- */

/**
 * Perform an OR check against all filters.
 * @param {object} data                 Data to check.
 * @param {FilterDescription[]} filter  Filter to compare against.
 * @returns {boolean}
 */
export function OR(data, filter) {
  return filter.some(({ k, v, o }) => _check(data, k, v, o));
}

/* -------------------------------------------- */

/**
 * Perform an NOR check against all filters.
 * @param {object} data                 Data to check.
 * @param {FilterDescription[]} filter  Filter to compare against.
 * @returns {boolean}
 */
export function NOR(data, filter) {
  return !filter.some(({ k, v, o }) => _check(data, k, v, o));
}

/* -------------------------------------------- */

/**
 * Perform an XOR check against all filters.
 * @param {object} data                 Data to check.
 * @param {FilterDescription[]} filter  Filter to compare against.
 * @returns {boolean}
 */
export function XOR(data, filter) {
  if ( !filter.length ) return false;
  let currentResult = _check(data, filter[0].k, filter[0].v, filter[0].o);
  for ( let i = 1; i < filter.length; i++ ) {
    const { k, v, o } = filter[i];
    currentResult ^= _check(data, k, v, o);
  }
  return Boolean(currentResult);
}

/* -------------------------------------------- */

/**
 * Invert the result of a nested check,
 * @param {object} data               Data to check.
 * @param {FilterDescription} filter  Filter to compare against.
 * @returns {boolean}
 */
export function NOT(data, filter) {
  const { k, v, o } = filter;
  return !_check(data, k, v, o);
}

/* -------------------------------------------- */
/*  Comparison Functions                        */
/* -------------------------------------------- */

/**
 * Currently supported comparison functions.
 * @enum {Function}
 */
export const COMPARISON_FUNCTIONS = {
  exact, contains, icontains, startswith, istartswith, endswith, iendswith,
  empty, has, hasany, hasall, subsetof, in: in_, gt, gte, lt, lte
};

/* -------------------------------------------- */

/**
 * Check for an exact match. The default comparison mode if none is provided.
 * @param {*} data
 * @param {*} value
 * @returns {boolean}
 */
export function exact(data, value) {
  return data === value;
}

/* -------------------------------------------- */

/**
 * Check that data contains value.
 * @param {*} data
 * @param {*} value
 * @returns {boolean}
 */
export function contains(data, value) {
  return String(data).includes(String(value));
}

/* -------------------------------------------- */

/**
 * Case-insensitive check that data contains value.
 * @param {*} data
 * @param {*} value
 * @returns {boolean}
 */
export function icontains(data, value) {
  return contains(String(data).toLocaleLowerCase(game.i18n.lang), String(value).toLocaleLowerCase(game.i18n.lang));
}

/* -------------------------------------------- */

/**
 * Check that data starts with value.
 * @param {*} data
 * @param {*} value
 * @returns {boolean}
 */
export function startswith(data, value) {
  return String(data).startsWith(String(value));
}

/* -------------------------------------------- */

/**
 * Case-insensitive check that data starts with value.
 * @param {*} data
 * @param {*} value
 * @returns {boolean}
 */
export function istartswith(data, value) {
  return startswith(String(data).toLocaleLowerCase(game.i18n.lang), String(value).toLocaleLowerCase(game.i18n.lang));
}

/* -------------------------------------------- */

/**
 * Check that data ends with value.
 * @param {*} data
 * @param {*} value
 * @returns {boolean}
 */
export function endswith(data, value) {
  return String(data).endsWith(String(value));
}

/* -------------------------------------------- */

/**
 * Case-insensitive check that data ends with value.
 * @param {*} data
 * @param {*} value
 * @returns {boolean}
 */
export function iendswith(data, value) {
  return endswith(String(data).toLocaleLowerCase(game.i18n.lang), String(value).toLocaleLowerCase(game.i18n.lang));
}

/* -------------------------------------------- */

/**
 * Check if the data is empty.
 * @param {*} data
 * @param {*} value
 * @returns {boolean}
 */
export function empty(data, value=true) {
  return ((data === "") || foundry.utils.isEmpty(data)) === value;
}

/* -------------------------------------------- */

/**
 * Check that the data collection has the provided value.
 * @param {*} data
 * @param {*} value
 * @returns {boolean}
 */
export function has(data, value) {
  // If the value is another filter description, apply that check against each member of the collection
  if ( foundry.utils.getType(value) === "Object" ) {
    switch ( foundry.utils.getType(data) ) {
      case "Array":
      case "Set": return !!data.find(d => performCheck(d, value));
      case "Object": return foundry.utils.objectValues(data).some(d => performCheck(d, value));
      default: return false;
    }
  } else return in_(value, data);
}

/* -------------------------------------------- */

/**
 * Check that the data collection has any of the provided values.
 * @param {*} data
 * @param {*} value
 * @returns {boolean}
 */
export function hasany(data, value) {
  return Array.from(value).some(v => has(data, v));
}

/* -------------------------------------------- */

/**
 * Check that the data collection has all of the provided values.
 * @param {*} data
 * @param {*} value
 * @returns {boolean}
 */
export function hasall(data, value) {
  return Array.from(value).every(v => has(data, v));
}

/* -------------------------------------------- */

/**
 * Check that the data collection is a subset of the provided values.
 * @param {*} data
 * @param {*} value
 * @returns {boolean}
 */
export function subsetof(data, value) {
  const type = foundry.utils.getType(data);
  if ( (type !== "Array") && (type !== "Set") ) return false;
  return Array.from(data).every(d => in_(d, value));
}

/* -------------------------------------------- */

/**
 * Check that data matches one of the provided values.
 * @param {*} data
 * @param {*} value
 * @returns {boolean}
 */
export function in_(data, value) {
  switch ( foundry.utils.getType(value) ) {
    case "Array": return value.includes(data);
    case "Set": return value.has(data);
    default: return false;
  }
}

/* -------------------------------------------- */

/**
 * Check that value is greater than data.
 * @param {*} data
 * @param {*} value
 * @returns {boolean}
 */
export function gt(data, value) {
  return data > value;
}

/* -------------------------------------------- */

/**
 * Check that value is greater than or equal to data.
 * @param {*} data
 * @param {*} value
 * @returns {boolean}
 */
export function gte(data, value) {
  return data >= value;
}

/* -------------------------------------------- */

/**
 * Check that value is less than data.
 * @param {*} data
 * @param {*} value
 * @returns {boolean}
 */
export function lt(data, value) {
  return data < value;
}

/* -------------------------------------------- */

/**
 * Check that value is less than or equal to data.
 * @param {*} data
 * @param {*} value
 * @returns {boolean}
 */
export function lte(data, value) {
  return data <= value;
}
