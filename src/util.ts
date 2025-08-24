import { JSONPath, JSONPathOptions } from "./deps.ts";
import { ERROR_CODE, MuseError } from "./errors.ts";
import { get_option } from "./setup.ts";

type JSON = string | number | boolean | object | any[] | null;

/**
 * Wait a given number of milliseconds, then resolve
 */
export const wait = (ms: number) =>
  new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Logs debug messages to the console
 */
export const debug = (...args: unknown[]) => {
  if (get_option("debug")) console.debug(...args);
};

export interface JSONPathAllItem {
  path: string;
  value: any;
  parent: any;
  parentProperty: string;
  hasArrExpr: boolean;
  pointer: string;
}

export const jm: {
  (json: unknown, path: string, resultType?: "value"): any[];
  (json: unknown, path: string, resultType: "all"): JSONPathAllItem[];
} = (json: unknown, path: string, resultType): any =>
  JSONPath({ path, json: json as JSON, resultType });
export const jo = (json: unknown, ...paths: [string, ...string[]]): any => {
  const result = jm(json, paths.join("."));
  return result.length ? result[0] : null;
};
export const j = (json: unknown, ...paths: [string, ...string[]]) => {
  const result = jo(json, ...paths);

  if (result == null) {
    throw new MuseError(
      ERROR_CODE.PARSING_INVALID_JSON,
      `JSONPath expression "${paths.join(".")}" returned nothing`,
    );
  }

  return result;
};

export function sum_total_duration(item: any) {
  if (!("tracks" in item)) {
    return 0;
  } else {
    return item.tracks.reduce(
      (acc: number, track: any) => acc + track.duration_seconds || 0,
      0,
    );
  }
}
