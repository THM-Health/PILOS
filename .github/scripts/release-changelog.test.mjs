import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { test } from "node:test";

const script = `${import.meta.dirname}/release-changelog.mjs`;

function release(changelog, version, date) {
    return execFileSync("node", [script, version, date], {
        input: changelog,
        encoding: "utf8",
        stdio: "pipe",
    });
}

test("moves the unreleased entries to the new version and updates the links", () => {
    const before = `# Changelog

## [Unreleased]

### Added

- New feature ([#20])

## [v1.0.0] - 2026-01-01

### Fixed

- Some bug ([#10])

[#10]: https://github.com/THM-Health/PILOS/pull/10
[#20]: https://github.com/THM-Health/PILOS/pull/20
[unreleased]: https://github.com/THM-Health/PILOS/compare/v1.0.0...develop
[v1.0.0]: https://github.com/THM-Health/PILOS/releases/tag/v1.0.0
`;

    const after = `# Changelog

## [Unreleased]

## [v1.1.0] - 2026-02-01

### Added

- New feature ([#20])

## [v1.0.0] - 2026-01-01

### Fixed

- Some bug ([#10])

[#10]: https://github.com/THM-Health/PILOS/pull/10
[#20]: https://github.com/THM-Health/PILOS/pull/20
[unreleased]: https://github.com/THM-Health/PILOS/compare/v1.1.0...develop
[v1.0.0]: https://github.com/THM-Health/PILOS/releases/tag/v1.0.0
[v1.1.0]: https://github.com/THM-Health/PILOS/releases/tag/v1.1.0
`;

    assert.equal(release(before, "1.1.0", "2026-02-01"), after);
});

test("fails if there is nothing to release", () => {
    const changelog = `# Changelog

## [Unreleased]

## [v1.0.0] - 2026-01-01

- Some entry
`;

    assert.throws(
        () => release(changelog, "1.1.0", "2026-02-01"),
        /has no entries/,
    );
});

test("fails if the version is not higher than the latest one", () => {
    const changelog = `# Changelog

## [Unreleased]

### Fixed

- Late fix

## [v1.10.0] - 2026-02-01

- Some entry
`;

    for (const version of ["1.10.0", "1.9.1", "0.11.0"]) {
        assert.throws(
            () => release(changelog, version, "2026-02-02"),
            /must be higher than the latest one \(1\.10\.0\)/,
        );
    }
    for (const version of ["1.10.1", "1.11.0", "2.0.0"]) {
        assert.match(
            release(changelog, version, "2026-02-02"),
            new RegExp(`## \\[v${version}\\] - 2026-02-02`),
        );
    }
});
