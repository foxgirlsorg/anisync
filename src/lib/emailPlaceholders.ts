/**
 * Placeholder substitution for editable email templates. No imports, so the admin editor can use the
 * same function for its live preview without pulling the message catalogues into the client bundle.
 */

const PLACEHOLDER_TOKEN = /\{([A-Za-z][A-Za-z0-9]*)\}/g;

/** Matches a whole {name} token. Used with split(), where the token is kept in the result. */
export const PLACEHOLDER_SPLIT = /(\{[A-Za-z][A-Za-z0-9]*\})/;

export function hasPlaceholderValue(values: Record<string, string>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(values, key);
}

/**
 * Fills {key} tokens from values in a single pass. Substituted text is never scanned again, so a
 * value that contains "{link}" stays literal. Unknown tokens are left as written. The output is plain
 * text: escape it before it goes into HTML.
 */
export function applyPlaceholders(template: string, values: Record<string, string>): string {
  return template.replace(PLACEHOLDER_TOKEN, (token: string, key: string) =>
    hasPlaceholderValue(values, key) ? values[key] : token
  );
}
