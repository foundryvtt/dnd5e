/**
 * A specialized StringField subclass that maintains an existing value even if it is no longer available in the provided
 * options.
 */
export default class CompatibilityStringField extends foundry.data.fields.StringField {
  /** @inheritDoc */
  _toInput(config) {
    const select = super._toInput(config);
    if ( !config.value || (select.tagName !== "SELECT") ) return select;
    if ( !Iterator.from(select.options).some(o => o.value === config.value) ) {
      select.add(new Option(config.value, config.value, true, true));
    }
    return select;
  }
}
