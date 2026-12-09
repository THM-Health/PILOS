import { readFileSync } from "node:fs";

/**
 * Reads a JSON fixture from `tests/Playwright/test-data`. Returns a new object each time, so tests can change it.
 * @param {string} name e.g. "room.json"
 * @returns {any}
 */
export function readTestData(name) {
  return JSON.parse(readFileSync(`tests/Playwright/test-data/${name}`, "utf8"));
}
