import stylelint from "stylelint";

const { createPlugin, utils: { report, ruleMessages } } = stylelint;

const ruleName = "dnd5e/single-declaration-single-line";

const messages = ruleMessages(ruleName, {
  expected: "Expected a block with a single declaration to be on one line."
});

/**
 * Enforce that single-property declarations are written on one line.
 * @param {boolean} enabled
 * @param {object} [options]
 * @param {number} [options.maxLineLength=120]
 * @returns {Function}
 */
function rule(enabled, { maxLineLength=120 }={}) {
  return (root, result) => {
    if ( !enabled ) return;
    root.walk(node => {
      if ( (node.type !== "rule") && (node.type !== "atrule") ) return;
      if ( (node.nodes?.length !== 1) || (node.first.type !== "decl") ) return;
      const decl = node.first;
      if ( decl.toString().includes("\n") ) return;
      if ( !decl.raws.before.includes("\n") && !node.raws.after.includes("\n") ) return;
      const joined = node.clone();
      joined.first.raws.before = joined.raws.after = " ";
      if ( (node.source.start.column - 1 + joined.toString().length) > maxLineLength ) return;
      report({
        node, result, ruleName,
        fix: {
          node,
          apply: () => {
            decl.raws.before = " ";
            node.raws.after = " ";
          }
        },
        message: messages.expected
      });
    });
  };
}

rule.ruleName = ruleName;
rule.messages = messages;
rule.meta = { fixable: true };

export default createPlugin(ruleName, rule);
