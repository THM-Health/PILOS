import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { test } from "node:test";

const script = `${import.meta.dirname}/changelog-bbb-player.mjs`;

function bumpPlayer(changelog, version, pr) {
    return execFileSync("node", [script, version, pr], {
        input: changelog,
        encoding: "utf8",
    });
}

test("adds the entry to the existing changed section", () => {
    const before = `# Changelog

## [Unreleased]

### Added

- New feature

### Changed

- Other change

### Fixed

- Some bug

## [v1.0.0] - 2026-01-01

[unreleased]: https://example.org
`;

    const after = `# Changelog

## [Unreleased]

### Added

- New feature

### Changed

- Bumped BBB Recording Player to 5.6.0 ([#20])
- Other change

### Fixed

- Some bug

## [v1.0.0] - 2026-01-01

[#20]: https://github.com/THM-Health/PILOS/pull/20
[unreleased]: https://example.org
`;

    assert.equal(bumpPlayer(before, "5.6.0", "20"), after);
});

test("creates a missing changed section between added and fixed", () => {
    const before = `# Changelog

## [Unreleased]

### Added

- New feature

### Fixed

- Some bug

## [v1.0.0] - 2026-01-01

[unreleased]: https://example.org
`;

    const after = `# Changelog

## [Unreleased]

### Added

- New feature

### Changed

- Bumped BBB Recording Player to 5.6.0 ([#20])

### Fixed

- Some bug

## [v1.0.0] - 2026-01-01

[#20]: https://github.com/THM-Health/PILOS/pull/20
[unreleased]: https://example.org
`;

    assert.equal(bumpPlayer(before, "5.6.0", "20"), after);
});

test("creates the changed section if unreleased is empty", () => {
    const before = `# Changelog

## [Unreleased]

## [v1.0.0] - 2026-01-01

[unreleased]: https://example.org
`;

    const after = `# Changelog

## [Unreleased]

### Changed

- Bumped BBB Recording Player to 5.6.0 ([#20])

## [v1.0.0] - 2026-01-01

[#20]: https://github.com/THM-Health/PILOS/pull/20
[unreleased]: https://example.org
`;

    assert.equal(bumpPlayer(before, "5.6.0", "20"), after);
});

test("replaces the unreleased entry, keeps its PR link and ignores older releases", () => {
    const before = `# Changelog

## [Unreleased]

### Changed

- Bumped BBB Recording Player to 5.6.0 ([#20])

## [v1.0.0] - 2026-01-01

### Changed

- Bumped BBB Recording Player to 5.5.0 ([#10])

[#10]: https://github.com/THM-Health/PILOS/pull/10
[#20]: https://github.com/THM-Health/PILOS/pull/20
[unreleased]: https://example.org
`;

    const after = `# Changelog

## [Unreleased]

### Changed

- Bumped BBB Recording Player to 5.7.0 ([#20], [#30])

## [v1.0.0] - 2026-01-01

### Changed

- Bumped BBB Recording Player to 5.5.0 ([#10])

[#10]: https://github.com/THM-Health/PILOS/pull/10
[#20]: https://github.com/THM-Health/PILOS/pull/20
[#30]: https://github.com/THM-Health/PILOS/pull/30
[unreleased]: https://example.org
`;

    assert.equal(bumpPlayer(before, "5.7.0", "30"), after);
});
