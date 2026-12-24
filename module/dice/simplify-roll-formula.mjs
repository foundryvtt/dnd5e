const { DiceTerm, FunctionTerm, NumericTerm, ParentheticalTerm, RollTerm } = foundry.dice.terms;

/**
 * @import { FormulaOperand } from "./_types.mjs";
 */

/**
 * Multiplicative operators and their functions.
 * @type {Record<string, function(number, number): number>}
 */
const MULTIPLICATIVE_OPERATORS = {
  "*": (a, b) => a * b,
  "/": (a, b) => a / b,
  "%": (a, b) => a % b
};

/**
 * Modifiers that operate on a single die and can be combined.
 * @type {RegExp}
 */
const PER_DIE_MODIFIER = /^(min|max|rr?|xo?|cs|cf|df|sf|even|odd)([<>=]*\d+)?$/i;

/* -------------------------------------------- */

/**
 * A standardized helper function for simplifying the constant parts of a multipart roll formula.
 * @param {string} formula                          The original roll formula.
 * @param {object} [options]                        Formatting options.
 * @param {boolean} [options.preserveFlavor=false]  Preserve flavor text in the simplified formula.
 * @param {boolean} [options.deterministic]         Strip any non-deterministic terms from the result.
 *
 * @returns {string}  The resulting simplified formula.
 */
export default function simplifyRollFormula(formula="", { preserveFlavor=false, deterministic=false } = {}) {
  if ( !preserveFlavor ) formula = formula.replace(RollTerm.FLAVOR_REGEXP, "");
  const terms = Roll.parse(formula);
  if ( !terms.length ) return "";
  return _format(_expandTerms(terms).filter(operand => operand.deterministic || !deterministic));
}

/* -------------------------------------------- */

/**
 * Combine operands that count the same thing, drop any that combine to zero, and move constants to the end.
 * @param {FormulaOperand[]} operands  The operands to combine.
 * @returns {FormulaOperand[]}         The combined operands. Returns a single zero operand if everything canceled out.
 */
function _combine(operands) {
  const combined = new Map();
  for ( const operand of operands ) {
    const { amount, flavor, unit } = operand;
    const key = (unit === undefined) || flavor ? operand : unit && `${amount < 0}|${unit}`;
    if ( combined.has(key) ) combined.get(key).amount += amount;
    else combined.set(key, { ...operand });
  }
  const all = Array.from(combined.values());
  const nonZero = all.filter(({ amount, flavor }) => amount || flavor);
  return nonZero.length ? nonZero.partition(({ unit }) => unit === "").flat() : all.slice(0, 1);
}

/* -------------------------------------------- */

/**
 * Evaluate a deterministic formula.
 * @param {string} formula  The formula to evaluate.
 * @returns {number|null}   The result, or null if the formula is non-deterministic, invalid, or not a finite number.
 */
function _evaluate(formula) {
  try {
    const roll = new Roll(formula);
    if ( !roll.isDeterministic ) return null;
    const { product } = roll.evaluateSync();
    return Number.isFinite(product) ? product : null;
  } catch {
    return null;
  }
}

/* -------------------------------------------- */

/**
 * Recursively flatten an AST node into the operands it contributes to the overall sum.
 * @param {RollParseNode|RollTerm} node  An operator node, or the term at a leaf of the tree.
 * @returns {FormulaOperand[]}
 */
function _expand(node) {
  if ( node.class === "Node" ) {
    const [left, right] = node.operands.map(_expand);
    if ( node.operator === "+" ) return [...left, ...right];
    if ( node.operator === "-" ) return [...left, ..._negate(right)];
    return _multiply(left, right, node.operator);
  }

  let operands;
  if ( node instanceof ParentheticalTerm ) operands = _expandTerms(Roll.parse(node.term));
  else if ( node instanceof NumericTerm ) operands = [{ amount: node.number, unit: "" }];
  else if ( node instanceof DiceTerm ) operands = [_expandDice(node)];
  else if ( node instanceof FunctionTerm ) operands = [_expandFunction(node)];
  else operands = [{ amount: 1, formula: node.expression }];
  const { isDeterministic: deterministic } = node;
  return operands.map(operand => ({ deterministic, ...operand, flavor: operand.flavor || node.flavor }));
}

/* -------------------------------------------- */

/**
 * Convert a dice term into an operand, resolving its number and faces if they are constant expressions.
 * @param {DiceTerm} term     The dice term.
 * @returns {FormulaOperand}  An operand with a unit if the dice can be combined with others, otherwise with a formula.
 */
function _expandDice(term) {
  const [number, faces] = [term._number, term._faces].map(v => v instanceof Roll ? _evaluate(v.formula) : v);
  if ( !Number.isInteger(number) || !Number.isFinite(faces) ) return { amount: 1, formula: term.expression };
  const { DENOMINATION } = term.constructor;
  const unit = `d${DENOMINATION === "d" ? faces : DENOMINATION}${term.modifiers.join("")}`;
  if ( term.modifiers.every(m => PER_DIE_MODIFIER.test(m)) ) return { unit, amount: number };
  return { amount: 1, formula: `${number}${unit}` };
}

/* -------------------------------------------- */

/**
 * Convert a function term into an operand, evaluating it if it is constant and simplifying its arguments otherwise.
 * @param {FunctionTerm} term  The function term.
 * @returns {FormulaOperand}
 */
function _expandFunction(term) {
  const value = _evaluate(term.expression);
  if ( value !== null ) return { amount: value, unit: "" };
  const args = term.terms.map(arg => simplifyRollFormula(arg, { preserveFlavor: true }));
  return { amount: 1, formula: `${term.fn}(${args.join(", ")})` };
}

/* -------------------------------------------- */

/**
 * Convert a list of terms into combined operands.
 * @param {RollTerm[]} terms  The terms.
 * @returns {FormulaOperand[]}
 */
function _expandTerms(terms) {
  return _combine(_expand(CONFIG.Dice.parser.toAST(terms)));
}

/* -------------------------------------------- */

/**
 * Format operands as a formula.
 * @param {FormulaOperand[]} operands  The operands to format.
 * @returns {string}                   The formula, or "0" if there are no operands.
 */
function _format(operands) {
  return operands.map(({ amount, multiplicative, flavor, formula, unit }, i) => {
    if ( multiplicative && flavor ) formula = `(${formula})`;
    const sign = i ? (amount < 0 ? " - " : " + ") : (amount < 0 ? "-" : "");
    return `${sign}${formula ?? `${Math.abs(amount)}${unit}`}${flavor ? `[${flavor}]` : ""}`;
  }).join("") || "0";
}

/* -------------------------------------------- */

/**
 * Apply a multiplicative operator to two sets of operands, each representing one side of the operator.
 * @param {FormulaOperand[]} left   The left operands.
 * @param {FormulaOperand[]} right  The right operands.
 * @param {"*"|"/"|"%"} operator    The operator.
 * @returns {FormulaOperand[]}      The result if both sides are constant, otherwise a formula describing the product.
 */
function _multiply(left, right, operator) {
  const isConstant = ([a, ...rest]) => !rest.length && (a.unit === "") && !a.flavor;
  if ( isConstant(left) && isConstant(right) ) {
    const amount = MULTIPLICATIVE_OPERATORS[operator](left[0].amount, right[0].amount);
    if ( Number.isFinite(amount) ) return [{ amount, deterministic: true, unit: "" }];
  }

  if ( (operator === "*") && isConstant(right) && (right[0].amount === -1) ) return _negate(left);

  let sign = 1;
  if ( (left.length === 1) && (left[0].amount < 0) ) {
    left = _negate(left);
    sign *= -1;
  }
  if ( (right.length === 1) && (right[0].amount < 0) && (operator !== "%") ) {
    right = _negate(right);
    sign *= -1;
  }

  const wrap = (operands, multiplicative) => {
    return (operands.length > 1) || multiplicative ? `(${_format(operands)})` : _format(operands);
  };
  const formula = `${wrap(left)} ${operator} ${wrap(right, right[0].multiplicative)}`;
  const deterministic = [...left, ...right].every(operand => operand.deterministic);
  return [{ deterministic, formula, amount: sign, multiplicative: true }];
}

/* -------------------------------------------- */

/**
 * Invert the sign of each operand.
 * @param {FormulaOperand[]} operands  The operands to negate.
 * @returns {FormulaOperand[]}         New operands with the opposite signs.
 */
function _negate(operands) {
  return operands.map(operand => ({ ...operand, amount: -operand.amount }));
}
