// Usage: node release-changelog.mjs <version> <date> < CHANGELOG.md > new-changelog.md
import { readFileSync } from "node:fs";

const [version, date] = process.argv.slice(2);
const changelog = readFileSync(0, "utf8");

const latest = changelog.match(/^## \[v(.+?)\]/m)[1];
if (version.localeCompare(latest, "en", { numeric: true }) <= 0) {
    throw new Error(
        `The version must be higher than the latest one (${latest})`,
    );
}

const unreleased = changelog.match(/^## \[Unreleased\]\n(.*?)^## \[/ms)[1];
if (!unreleased.includes("\n- ")) {
    throw new Error("The [Unreleased] section has no entries");
}

const released = changelog
    .replace(
        "## [Unreleased]\n",
        `## [Unreleased]\n\n## [v${version}] - ${date}\n`,
    )
    .replace(/^(\[unreleased\]: .*\/compare\/).*$/m, `$1v${version}...develop`);

process.stdout.write(
    `${released.trimEnd()}\n[v${version}]: https://github.com/THM-Health/PILOS/releases/tag/v${version}\n`,
);
