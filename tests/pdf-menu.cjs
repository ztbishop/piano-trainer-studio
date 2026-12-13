// Used by the browser regressions to exercise the same Scores menu as a player.
exports.openCursorSetup = async function (page) {
    await page.locator('#pdf-view').waitFor();
    if (!await page.locator('#pdf-resume-positions').isVisible()) await exports.openPdfMenu(page);
    await page.locator('#pdf-resume-positions').click();
    await page.locator('#pdf-cursor-setup').waitFor();
};

exports.openPdfMenu = async function (page) {
    await page.locator('#scores-panel.is-closing').waitFor({state:'hidden'});
    if (!await page.locator('#scores-panel').isVisible()) await page.locator('#btn-scores').click();
    await page.locator('.scores-tools summary', {hasText:/^PDF$/}).click();
};
