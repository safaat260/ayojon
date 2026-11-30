/** Error that the API sends to the client as { error: { code, message } }. Codes: docs/api-endpoints.md */
export class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}
