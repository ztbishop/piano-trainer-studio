// Used by the browser regressions to exercise the same Scores menu as a player.
exports.showAdvancedTools = async function (page) {
    const tools = page.locator('#pdf-advanced');
    if (!await tools.evaluate(node=>node.open)) await tools.locator('summary').click();
};
exports.openCursorSetup = async function (page) {
    await page.locator('#pdf-view').waitFor();
    if (!await page.locator('#pdf-resume-positions').isVisible()) await exports.openPdfMenu(page);
    await page.locator('#pdf-resume-positions').click();
    await page.locator('#pdf-cursor-setup').waitFor();
};

exports.scrollToPdfPage = async function (page,number) {
    await page.locator('#pdf-scroll').evaluate((pane,n)=>{
        const paper = pane.querySelector('.pdf-reading-page[data-page="'+n+'"]');
        pane.scrollTop += paper.getBoundingClientRect().top - pane.getBoundingClientRect().top;
    },number);
    await page.waitForFunction(n=>Number(document.querySelector('#pdf-page').value)===n,number);
};

exports.openPdfMenu = async function (page) {
    await page.locator('#scores-panel.is-closing').waitFor({state:'hidden'});
    if (!await page.locator('#scores-panel').isVisible()) await page.locator('#btn-scores').click();
    await page.locator('.scores-tools summary', {hasText:/^PDF$/}).click();
};
