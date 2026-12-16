import { test as base } from "../test.js";

/**
 * @typedef {object} BrowserApisFixtures
 * @property {() => Promise<{ types: string[], text: string|null, html: string|null, readText: string }>} readClipboard
 * @property {(options?: { permission?: "default"|"granted"|"denied", requestPermissionResult?: "default"|"granted"|"denied" }) => Promise<() => Promise<any>>} stubNotification
 * @property {(options?: { throwOnConstruct?: boolean }) => Promise<() => Promise<any>>} stubBrowserApis
 */

/**
 * - `readClipboard()`: returns `{ types, text, html, readText }` from the page's clipboard.
 *   The fixture grants clipboard permissions only in Chromium.
 * - `stubNotification({ permission, requestPermissionResult })`: call before `page.goto()`. Fakes only
 *   `Notification` and returns a getter for what the app did with it.
 * - `stubBrowserApis({ throwOnConstruct })`: call before `page.goto()`. Fakes `Notification` (granted, throws on
 *   construct if requested), `Audio` and `window.focus` and returns a getter for what the app did with them
 *   (`notifications`, `closed`, `requestPermission`, `listeners`, `handlers`, `audios`, `plays`, `focus`).
 *
 * @type {typeof base extends import("@playwright/test").TestType<infer Args extends {}, infer WorkerArgs extends {}> ? import("@playwright/test").TestType<Args & BrowserApisFixtures, WorkerArgs> : never}
 */
export const test = base.extend({
  readClipboard: async ({ page, context, browserName, baseURL }, use) => {
    if (browserName === "chromium") {
      await context.grantPermissions(["clipboard-read", "clipboard-write"], {
        origin: baseURL,
      });
    }

    await use(() =>
      page.evaluate(async () => {
        const [item] = await navigator.clipboard.read();
        const read = async (type) =>
          item.types.includes(type) ? (await item.getType(type)).text() : null;
        return {
          types: item.types,
          text: await read("text/plain"),
          html: await read("text/html"),
          readText: await navigator.clipboard.readText(),
        };
      }),
    );
  },
  stubNotification: async ({ page }, use) => {
    await use(
      async ({
        permission = "granted",
        requestPermissionResult = permission,
      } = {}) =>
        installBrowserApiStubs(page, {
          permission,
          requestPermissionResult,
        }),
    );
  },
  stubBrowserApis: async ({ page }, use) => {
    await use(async ({ throwOnConstruct = false } = {}) => {
      return installBrowserApiStubs(page, {
        throwOnConstruct,
        stubAudioAndFocus: true,
      });
    });
  },
});

/**
 * @param {import("@playwright/test").Page} page
 * @param {{
 *   permission?: "default"|"granted"|"denied",
 *   requestPermissionResult?: "default"|"granted"|"denied",
 *   throwOnConstruct?: boolean,
 *   stubAudioAndFocus?: boolean
 * }} options
 */
async function installBrowserApiStubs(
  page,
  {
    permission = "granted",
    requestPermissionResult = permission,
    throwOnConstruct = false,
    stubAudioAndFocus = false,
  } = {},
) {
  await page.addInitScript(
    ({
      permission,
      requestPermissionResult,
      throwOnConstruct,
      stubAudioAndFocus,
    }) => {
      const state = {
        notifications: [],
        closed: [],
        requestPermission: 0,
        listeners: [],
        handlers: [],
        audios: [],
        plays: 0,
        focus: 0,
      };
      window.__browserApis = state;
      window.Notification = class {
        static permission = permission;
        static requestPermission = async () => {
          state.requestPermission++;
          return requestPermissionResult;
        };
        constructor(...args) {
          state.notifications.push(args);
          if (throwOnConstruct) {
            throw new TypeError("test");
          }
          this.index = state.notifications.length - 1;
          state.handlers[this.index] = {};
        }
        close() {
          state.closed.push(this.index);
        }
        addEventListener(event, callback) {
          state.listeners.push([this.index, event]);
          state.handlers[this.index][event] = callback;
        }
      };

      if (stubAudioAndFocus) {
        window.focus = () => state.focus++;
        window.Audio = class {
          constructor(...args) {
            state.audios.push(args);
          }
          play() {
            state.plays++;
          }
        };
      }
    },
    {
      permission,
      requestPermissionResult,
      throwOnConstruct,
      stubAudioAndFocus,
    },
  );
  return () => page.evaluate(() => window.__browserApis);
}
