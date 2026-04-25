export class MalformedLogMessageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MalformedLogMessageError";
  }
}
