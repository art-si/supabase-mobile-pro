/** Only for copy produced by application code. Never construct this from an upstream diagnostic. */
export class UserFacingError extends Error {
  readonly publicMessage: string

  constructor(publicMessage: string) {
    super(publicMessage)
    this.publicMessage = publicMessage
  }
}
