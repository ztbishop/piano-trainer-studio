// The app and both guide pages read the same checked-in Markdown. Never accept
// an arbitrary document path from a query string or a score.
const root = new URL('../', import.meta.url);
const guides = new Map([
    ['piano', ['README.md', 'README.html']],
    ['led', ['docs/LED-Setup.md', 'docs/LED-Setup.html']],
    ['pdf', ['docs/COMPANION_PDF.md', 'README.html?guide=pdf']],
    ['controls', ['docs/UI_CONTROLS.md', 'README.html?guide=controls']],
    ['storage', ['docs/SCORES_AND_STORAGE.md', 'README.html?guide=storage']],
    ['audio', ['docs/MIDI_AUDIO_LED.md', 'README.html?guide=audio']]
]);

export function guideInfo(key) {
    if (!guides.has(key)) key = 'piano';
    return {key, source: new URL(guides.get(key)[0], root)};
}

// Resolve links relative to the source file, including when a docs/ chapter
// is being read in the root viewer. Developer references can open on GitHub.
function resolveLinks(fragment, source) {
    for (const image of fragment.querySelectorAll('img[src]')) {
        image.src = new URL(image.getAttribute('src'), source);
    }
    for (const link of fragment.querySelectorAll('a[href]')) {
        const path = link.getAttribute('href');
        if (path.startsWith('#')) continue;
        const url = new URL(path, source);
        link.href = url;
        if (!url.href.startsWith(root.href)) continue;
        const file = url.pathname.slice(root.pathname.length);
        if (file.startsWith('docs/examples/')) link.download = '';
        // Source files and sample fixtures outside the launcher's public folders
        // are available in the repository. Keep the local server restricted.
        if (!/\.(md|js)$|^tests\/|^LICENSE$/.test(file)) continue;
        const guide = [...guides.values()].find(([name]) => name === file);
        link.href = guide ? new URL(guide[1] + url.hash, root)
            : 'https://github.com/ztbishop/piano-trainer-studio/blob/main/' + file + url.hash;
    }
}

export async function readGuide(key, quick = false) {
    const {source} = guideInfo(key);
    const [response, {marked}] = await Promise.all([
        fetch(source, {cache:'no-cache'}),
        import('../assets/vendor/marked/marked.esm.js')
    ]);
    if (!response.ok) throw Error('Guide unavailable: ' + source.pathname);
    const text = await response.text();
    const template = document.createElement('template');
    // Parse just the Quick start section in the app. No screenshot requests,
    // duplicate article IDs or full-guide layout work on the practice page.
    const section = quick ? text.split(/^## Quick start[ \t]*\r?$/m)[1]?.split(/^## /m)[0] : text;
    if (!section?.trim()) throw Error('Missing guide content');
    template.innerHTML = marked.parse(section);
    resolveLinks(template.content, source);
    return template.content;
}

let loading;
export function showQuickStart(container) {
    if (loading) return;
    loading = readGuide('piano', true).then(fragment => {
        for (const link of fragment.querySelectorAll('a')) {
            if (link.getAttribute('href').startsWith('#')) link.href = 'README.html' + link.hash;
            link.target = '_blank';
            link.rel = 'noopener';
        }
        container.replaceChildren(fragment);
    }).catch(() => {
        container.textContent = 'Could not load the steps. Reopen Help to retry, or use the player guide below.';
        loading = null;
    });
}


