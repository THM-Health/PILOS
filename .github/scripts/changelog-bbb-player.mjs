// Usage: node changelog-bbb-player.mjs <version> <pr-number> < CHANGELOG.md > new-changelog.md
import { readFileSync } from "node:fs";

const [version, pr] = process.argv.slice(2);
const [, before, unreleased, after] = readFileSync(0, "utf8").match(
    /^(.*?\n## \[Unreleased\]\n)(.*?\n)(## \[.*)$/s,
);

// One entry per release: a later bump replaces the version and keeps the previous PR links
const existing = /^- Bumped BBB Recording Player .*\n/m;
const refs = unreleased.match(existing)?.[0].match(/\[#\d+\]/g) ?? [];
const entry = `- Bumped BBB Recording Player to ${version} (${[...refs, `[#${pr}]`].join(", ")})\n`;

let updated;
if (existing.test(unreleased)) {
    updated = unreleased.replace(existing, entry);
} else if (unreleased.includes("### Changed\n\n")) {
    updated = unreleased.replace("### Changed\n\n", `$&${entry}`);
} else {
    // Before the first section other than "Added", or at the end
    updated = unreleased.replace(
        /(?=### (?!Added))|$/,
        `### Changed\n\n${entry}\n`,
    );
}

const link = `[#${pr}]: https://github.com/THM-Health/PILOS/pull/${pr}\n`;
process.stdout.write(
    before + updated + after.replace("[unreleased]: ", `${link}$&`),
);
