export type AppErrorCode =
  | "forbidden"
  | "not_found"
  | "campus_required"
  | "conflict"
  | "invalid"
  | "locked"
  | "rate_limited";

/** A problem we expect and can explain. The message is safe to show and never holds personal details. */
export class AppError extends Error {
  readonly code: AppErrorCode;

  constructor(code: AppErrorCode, message: string) {
    super(message);
    this.name = "AppError";
    this.code = code;
  }
}

export const forbiddenError = () => new AppError("forbidden", "You do not have permission to do that.");
export const notFoundError = () => new AppError("not_found", "We could not find that record.");
export const campusRequiredError = () => new AppError("campus_required", "Choose a campus first.");
