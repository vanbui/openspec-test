/**
 * The authoring validation error. Admin route handlers map it to HTTP 400; its name matches the framework's
 * ValidationError so existing error middleware treats it the same way.
 */
export class AuthoringValidationError extends Error {
  readonly status = 400;
  readonly expose = true;
  constructor(message: string) {
    super(message);
    this.name = "ValidationError";
  }
}
