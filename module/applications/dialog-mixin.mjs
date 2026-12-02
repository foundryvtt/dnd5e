/**
 * Mixin method for v2-style dialogs.
 * @param {typeof Application} Base   Application class being extended.
 * @returns {class}
 * @mixin
 */
export default Base => class extends Base {
  constructor(...args) {
    foundry.utils.logCompatibilityWarning(
      "`DialogMixin` has been deprecated without replacement.",
      { since: "DnD5e 6.2", until: "DnD5e 6.3" }
    );
    super(...args);
  }
};
