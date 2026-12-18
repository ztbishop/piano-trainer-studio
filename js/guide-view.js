import {guideInfo, readGuide} from './quick-start-content.js';

const article = document.querySelector('article');
const contents = document.querySelector('#contents');
const phone = matchMedia('(max-width: 840px)');
const {key, source} = guideInfo(document.body.dataset.guide === 'led' ? 'led'
    : new URLSearchParams(location.search).get('guide'));
article.querySelector('a').href = source;
document.querySelector(`header a[data-guide="${key}"]`)?.setAttribute('aria-current', 'page');

const appearance = typeof appLocalStorage !== 'undefined' && appLocalStorage.getItem('pt_appearance');
if (appearance) document.documentElement.dataset.theme = appearance === 'dark' ? 'dark' : 'light';

function addNavigation() {
    const nav = contents.querySelector('nav');
    const links = new Map();
    const ids = new Set();
    let section;
    for (const heading of article.querySelectorAll('h1,h2,h3,h4,h5,h6')) {
        const label = heading.textContent.trim();
        const base = label.toLowerCase().replace(/[^\p{L}\p{N} _-]/gu, '').replaceAll(' ', '-');
        let id = base, count = 0;
        while (ids.has(id)) id = base + '-' + (++count);
        heading.id = id;
        ids.add(id);
        if (heading.tagName === 'H2') section = id;
        else if (heading.tagName !== 'H3' || (key !== 'pdf' && section !== 'built-in-pdf-tools')) continue;
        const link = document.createElement('a');
        if (heading.tagName === 'H3') link.className = 'subheading';
        link.href = '#' + id;
        link.textContent = label;
        nav.append(link);
        links.set(heading, link);
    }
    if (!links.size) return;
    contents.hidden = false;
    function switchLayout() {
        contents.open = !phone.matches;
    }
    switchLayout();
    phone.addEventListener('change', switchLayout);
    nav.addEventListener('click', event => {
        if (phone.matches && event.target.closest('a')) contents.open = false;
    });
    let current;
    function highlight() {
        let active;
        for (const [heading, link] of links) {
            if (heading.getBoundingClientRect().top > 160) break;
            active = link;
        }
        if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) {
            active = nav.lastElementChild;
        }
        if (active === current) return;
        current?.removeAttribute('aria-current');
        current = active;
        current?.setAttribute('aria-current', 'location');
        if (current && !phone.matches) {
            const row = current.getBoundingClientRect();
            const panel = contents.getBoundingClientRect();
            if (row.bottom > panel.bottom) contents.scrollTop += row.bottom - panel.bottom;
            if (row.top < panel.top) contents.scrollTop += row.top - panel.top;
        }
    }
    window.addEventListener('scroll', highlight, {passive:true});
    highlight();
}

function enableZoom() {
    const dialog = document.createElement('dialog');
    dialog.setAttribute('aria-label', 'Enlarged image');
    dialog.innerHTML = '<button type="button" aria-label="Close image">×</button><img alt="">';
    const large = dialog.querySelector('img');
    document.body.append(dialog);
    dialog.addEventListener('click', () => dialog.close());
    function enlarge(link, description) {
        link.classList.add('zoom');
        link.addEventListener('click', event => {
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            large.src = link.href;
            large.alt = description;
            dialog.showModal();
            dialog.scrollTo(0, 0);
        });
    }
    for (const image of article.querySelectorAll('img')) {
        if (image.closest('a')) continue;
        const link = document.createElement('a');
        link.href = image.src;
        link.setAttribute('aria-label', 'Enlarge ' + image.alt);
        image.replaceWith(link);
        link.append(image);
    }
    for (const link of article.querySelectorAll('a[href]')) {
        if (/\.(png|jpe?g|webp)$/i.test(link.pathname)) {
            enlarge(link, link.querySelector('img')?.alt || link.textContent);
        }
    }
}

async function displayGuide() {
    const fragment = await readGuide(key);
    const title = fragment.querySelector('h1');
    if (!title) throw Error('Missing guide title');
    if (key !== document.body.dataset.guide) {
        document.title = title.textContent + ' · Piano Trainer Studio';
    }
    article.replaceChildren(fragment);
    addNavigation();
    enableZoom();
    for (const table of article.querySelectorAll('table')) {
        const labels = [...table.querySelectorAll('th')].map(th => th.textContent);
        for (const cell of table.querySelectorAll('td')) cell.dataset.label = labels[cell.cellIndex] || '';
        const wrap = document.createElement('div');
        wrap.className = 'table-wrap';
        table.replaceWith(wrap);
        wrap.append(table);
    }
    // Also handle a contents click while screenshots above the target are loading.
    await Promise.allSettled([...article.querySelectorAll('img')].map(img => img.decode()));
    if (location.hash) {
        const id = decodeURIComponent(location.hash.slice(1));
        const target = key === 'piano' && id === 'ipad-and-iphone' ? 'connect-your-tablet' : id;
        document.getElementById(target)?.scrollIntoView();
    }
}

displayGuide().catch(() => {
    const status = article.querySelector('[role=status]');
    if (status) status.textContent = 'The guide could not load. Open the trainer through its web address or local launcher and try again.';
});
