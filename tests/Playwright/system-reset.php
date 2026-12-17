<?php

declare(strict_types=1);

/**
 * Resets the database of the system test stack for the Playwright system tests (tests/Playwright/support/system.js).
 * Served by the `reset` service of compose.test.yml, which only exists in that stack and only knows its database.
 */
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);

    return;
}

if (($_SERVER['HTTP_X_PLAYWRIGHT_RESET'] ?? null) !== 'true') {
    http_response_code(403);

    return;
}

exec('php /var/www/html/artisan demo:create --force --disable-bbb-session-check 2>&1', $output, $exitCode);

http_response_code($exitCode === 0 ? 200 : 500);
echo implode("\n", $output);
