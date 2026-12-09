import { test as base } from "../test.js";
import { mockApiCollection } from "../api.js";
import { readTestData } from "../testData.js";

/**
 * @typedef {object} RecordingControllerFixtures
 * @property {any} roomRecordingsResponse
 * @property {import("../api.js").ApiMock} getRoomRecordingsApiMock
 */

/**
 * Mocks of the `RecordingController`, automatic fixtures served in every test (change the objects before the page
 * requests them).
 *
 * - `roomRecordingsResponse`: the recordings of the room, paginated by `getRoomRecordingsApiMock`
 *   (GET /api/v1/rooms/abc-def-123/recordings) if `meta.per_page` is small
 *
 * @type {typeof base extends import("@playwright/test").TestType<infer Args extends {}, infer WorkerArgs extends {}> ? import("@playwright/test").TestType<Args & RecordingControllerFixtures, WorkerArgs> : never}
 */
export const test = base.extend({
  roomRecordingsResponse: async ({}, use) => {
    await use(readTestData("roomRecordings.json"));
  },
  getRoomRecordingsApiMock: [
    async ({ page, roomRecordingsResponse }, use) => {
      await use(
        await mockApiCollection(
          page,
          "rooms/abc-def-123/recordings*",
          roomRecordingsResponse,
        ),
      );
    },
    { auto: true },
  ],
});
