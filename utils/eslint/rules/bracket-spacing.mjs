import { CustomRule } from "./custom.mjs";

/**
 * @import { AST, Rule } from "eslint";
 */

/**
 * Disallows spaces inside single-line array literal and destructuring square brackets, and requires spaces inside
 * non-empty, single-line object literal and destructing curly braces.
 */
class BracketSpacing extends CustomRule {

  /* -------------------------------------------- */
  /*  Configuration                               */
  /* -------------------------------------------- */

  /** @override */
  static meta = {
    fixable: "whitespace",
    messages: {
      missingSpace: "Expected a space {{position}} '{{bracket}}'.",
      unexpectedSpace: "Unexpected whitespace {{position}} '{{bracket}}'."
    },
    schema: [],
    type: "layout"
  };

  /* -------------------------------------------- */
  /*  Methods                                     */
  /* -------------------------------------------- */

  /** @override */
  _listeners() {
    return {
      ArrayExpression: this.#onArray.bind(this),
      ArrayPattern: this.#onArray.bind(this),
      ExportAllDeclaration: this.#onModule.bind(this),
      ExportNamedDeclaration: this.#onModule.bind(this),
      ImportDeclaration: this.#onModule.bind(this),
      ObjectExpression: this.#onObject.bind(this),
      ObjectPattern: this.#onObject.bind(this)
    };
  }

  /* -------------------------------------------- */

  /**
   * Check the whitespace just inside a given pair of brackets.
   * @param {AST.Token} open    The opening bracket.
   * @param {AST.Token} close   The closing bracket.
   * @param {boolean} exploded  Whether whitespace is required rather than disallowed.
   */
  #check(open, close, exploded) {
    const first = this.src.getTokenAfter(open, { includeComments: true });
    this.#checkGap(open, first, open, exploded);
    if ( first === close ) return;
    this.#checkGap(this.src.getTokenBefore(close, { includeComments: true }), close, close, exploded);
  }

  /* -------------------------------------------- */

  /**
   * Check the whitespace between a bracket and its adjacent token on the same line.
   * @param {AST.Token|object} before  The earlier token or comment.
   * @param {AST.Token|object} after   The later token or comment.
   * @param {AST.Token} bracket        The bracket being checked.
   * @param {boolean} exploded         Whether whitespace is required rather than disallowed.
   */
  #checkGap(before, after, bracket, exploded) {
    if ( before.loc.end.line !== after.loc.start.line ) return;
    if ( !exploded && (after.type === "Line") ) return;
    const range = [before.range[1], after.range[0]];
    if ( exploded === (range[0] < range[1]) ) return;
    this.context.report({
      data: { bracket: bracket.value, position: bracket === before ? "after" : "before" },
      fix: fixer => fixer.replaceTextRange(range, exploded ? " " : ""),
      loc: bracket.loc,
      messageId: exploded ? "missingSpace" : "unexpectedSpace"
    });
  }

  /* -------------------------------------------- */

  /**
   * Check the braces surrounding a non-empty list.
   * @param {object[]} items  The nodes inside the braces.
   */
  #checkList(items) {
    if ( !items.length ) return;
    const open = this.src.getTokenBefore(items[0]);
    const close = this.src.getTokenAfter(items.at(-1), token => token.value !== ",");
    this.#check(open, close, true);
  }

  /* -------------------------------------------- */
  /*  Events                                      */
  /* -------------------------------------------- */

  /**
   * Check an array literal or destructure.
   * @param {object} node  The array node.
   */
  #onArray(node) {
    this.#check(this.src.getFirstToken(node), this.src.getLastToken(node), false);
  }

  /* -------------------------------------------- */

  /**
   * Check braces around import and export statements.
   * @param {object} node  The module declaration.
   */
  #onModule(node) {
    const specifiers = node.specifiers?.filter(({ type }) => {
      return (type === "ImportSpecifier") || (type === "ExportSpecifier");
    }) ?? [];
    this.#checkList(specifiers);
    this.#checkList(node.attributes ?? []);
  }

  /* -------------------------------------------- */

  /**
   * Check a non-empty object literal or destructure.
   * @param {object} node  The object node.
   */
  #onObject(node) {
    if ( node.properties.length ) this.#check(this.src.getFirstToken(node), this.src.getLastToken(node), true);
  }
}

/* -------------------------------------------- */

export default BracketSpacing.rule();
