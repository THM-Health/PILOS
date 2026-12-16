// Usage: node release-notes.mjs <version> < CHANGELOG.md > release-notes.md
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const REPOSITORY = "THM-Health/PILOS";

export function createReleaseNotes(changelog, version, getAuthors) {
    const releases = changelog.split(/^(?=## \[)/m);
    const index = releases.findIndex((release) =>
        release.startsWith(`## [v${version}]`),
    );
    if (index === -1) {
        throw new Error(`No section for v${version} found`);
    }
    const previousTag = releases[index + 1].match(/^## \[(.+?)\]/)[1];

    const isPullRequest = (number) =>
        changelog.includes(
            `\n[#${number}]: https://github.com/${REPOSITORY}/pull/${number}\n`,
        );

    const addAuthors = (entry) => {
        const numbers = [...entry.matchAll(/\[#(\d+)\]/g)].map(
            (match) => match[1],
        );
        const authors = new Set(
            numbers.filter(isPullRequest).flatMap(getAuthors),
        );
        if (authors.size === 0) {
            return entry;
        }
        const names = [...authors].map((author) => `@${author}`);
        return `${entry} by ${new Intl.ListFormat("en").format(names)}`;
    };

    const entries = releases[index]
        .replace(/^## .*\n/, "")
        .replace(/\n\[[^\]]+\]: .*$/s, "") // Link definitions after the last release
        .trim()
        .replace(/^- .*$/gm, addAuthors)
        .replace(/\[(#\d+)\](?!\()/g, "$1"); // GitHub links #123 by itself

    return `This update to **PILOS v${version.split(".")[0]}** TODO: Add summary

---

To Install this version check our [Getting Started Guide](https://thm-health.github.io/PILOS/docs/administration/getting-started)

---

${entries}

**Full Changelog**: https://github.com/${REPOSITORY}/compare/${previousTag}...v${version}
`;
}

// PR author first, followed by the other commit authors
function getAuthorsFromGitHub(number) {
    const { author, commits } = JSON.parse(
        execFileSync(
            "gh",
            [
                "pr",
                "view",
                number,
                "--repo",
                REPOSITORY,
                "--json",
                "author,commits",
            ],
            { encoding: "utf8" },
        ),
    );
    return [author, ...commits.flatMap((commit) => commit.authors)]
        .filter(({ login, is_bot }) => login && !is_bot)
        .map(({ login }) => login)
        .filter((login) => !login.endsWith("[bot]") && login !== "claude");
}

if (process.argv[1] === import.meta.filename) {
    process.stdout.write(
        createReleaseNotes(
            readFileSync(0, "utf8"),
            process.argv[2],
            getAuthorsFromGitHub,
        ),
    );
}
