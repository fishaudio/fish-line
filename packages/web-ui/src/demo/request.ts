import { ApiError } from "../lib/transport";
import type { DemoState } from "./types";

export type JsonObject = Record<string, unknown>;

/** What a route handler receives: the state, already advanced to `now`, and the parsed request. */
export interface DemoRequest {
  state: DemoState;
  now: number;
  /** Path parameters, in the order they appear in the route. */
  params: string[];
  query: URLSearchParams;
  body: JsonObject;
  form: FormData | null;
}

export function badRequest(message: string, code = "invalid_request"): ApiError {
  return new ApiError(400, code, message);
}

export function isJsonObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** A text field: `undefined` when absent, `null` when explicitly cleared. */
export function readString(body: JsonObject, key: string): string | null | undefined {
  const value = body[key];
  if (value === undefined || value === null) return value;
  if (typeof value !== "string") throw badRequest(`The value for ${key} must be text.`);
  return value;
}

export function readBoolean(body: JsonObject, key: string): boolean | undefined {
  const value = body[key];
  if (value === undefined) return undefined;
  if (typeof value !== "boolean") throw badRequest(`The value for ${key} must be true or false.`);
  return value;
}
