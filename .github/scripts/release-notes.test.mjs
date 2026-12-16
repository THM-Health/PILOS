import assert from "node:assert/strict";
import { test } from "node:test";
import { createReleaseNotes } from "./release-notes.mjs";

test("creates the release notes with short links and authors", () => {
    const changelog = `# Changelog

## [Unreleased]

## [v1.1.0] - 2026-02-01

### Added

- Feature with issue and PR ([#19], [#20])
- Feature with two PRs ([#20], [#21])

### Security

- Entry with a full link ([GHSA-1234](https://example.org/GHSA-1234))

## [v1.0.0] - 2026-01-01

- Older entry ([#10])

[#10]: https://github.com/THM-Health/PILOS/pull/10
[#19]: https://github.com/THM-Health/PILOS/issues/19
[#20]: https://github.com/THM-Health/PILOS/pull/20
[#21]: https://github.com/THM-Health/PILOS/pull/21
[unreleased]: https://github.com/THM-Health/PILOS/compare/v1.1.0...develop
`;
    const authors = { 20: ["alice"], 21: ["bob", "alice"] };

    const notes = `This update to **PILOS v1** TODO: Add summary

---

To Install this version check our [Getting Started Guide](https://thm-health.github.io/PILOS/docs/administration/getting-started)

---

### Added

- Feature with issue and PR (#19, #20) by @alice
- Feature with two PRs (#20, #21) by @alice and @bob

### Security

- Entry with a full link ([GHSA-1234](https://example.org/GHSA-1234))

**Full Changelog**: https://github.com/THM-Health/PILOS/compare/v1.0.0...v1.1.0
`;

    assert.equal(
        createReleaseNotes(changelog, "1.1.0", (number) => authors[number]),
        notes,
    );
});
