const kebab = /^([a-z][a-z\d]*)(-[a-z\d]+)*$/;

export default {
  extends: ["stylelint-config-recommended-less", "stylelint-plugin-logical-css/configs/recommended"],
  plugins: ["@stylistic/stylelint-plugin", "stylelint-order", "./utils/stylelint/single-declaration-single-line.mjs"],
  rules: {
    "@stylistic/less/declaration-block-single-line-max-declarations": 1,
    "@stylistic/less/indentation": 2,
    "@stylistic/less/max-line-length": 120,
    "@stylistic/less/string-quotes": "double",
    "custom-property-pattern": /^_?([a-z][a-z\d]*)(-[a-z\d]+)*$/,
    "dnd5e/single-declaration-single-line": true,
    "font-family-name-quotes": "always-where-required",
    "keyframes-name-pattern": kebab,
    "no-descending-specificity": null,
    "order/properties-alphabetical-order": true,
    "selector-attribute-quotes": "never",
    "selector-class-pattern": kebab,
    "selector-id-pattern": kebab
  }
};
