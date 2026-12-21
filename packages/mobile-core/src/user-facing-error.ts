/** Only for copy produced by application code. Never construct this from an upstream diagnostic. */
export class UserFacingError extends Error {
  constructor(readonly publicMessage: string) {
    super(publicMessage)
  }
}
