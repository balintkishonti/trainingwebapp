/**
 * Import error types, in their own module to avoid an import cycle between
 * {@link file://./portService.ts} (which performs the restore) and
 * {@link file://./importValidator.ts} (the validation trust boundary). Both
 * import from here; neither imports the other's runtime values.
 */

/**
 * Thrown when a JSON import is not a valid export document. Thrown before the
 * restore transaction begins, so stored data is never mutated on bad input
 * (Requirement 15.4). {@link ImportValidationError} extends this, so a handler
 * that catches `ImportFormatError` also catches a strict-validation failure.
 */
export class ImportFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ImportFormatError";
    // Preserve the prototype chain when targeting older runtimes.
    Object.setPrototypeOf(this, ImportFormatError.prototype);
  }
}

/**
 * Thrown when imported JSON fails strict schema validation or sanitization.
 * The message names the offending field path so the UI can surface a precise,
 * actionable error.
 */
export class ImportValidationError extends ImportFormatError {
  constructor(message: string) {
    super(message);
    this.name = "ImportValidationError";
    Object.setPrototypeOf(this, ImportValidationError.prototype);
  }
}
