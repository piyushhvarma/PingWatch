// Errors we throw on purpose; the error handler turns them into clean JSON responses.
class AppError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

module.exports = AppError;
