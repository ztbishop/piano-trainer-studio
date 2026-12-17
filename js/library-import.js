// Shared library preview. Only the caller can commit the returned plan.
window.previewTrainerImport = async function(files, {folders, current, read, plan, extras}) {
    const dialog = document.createElement('dialog');
    dialog.className = 'trainer-import scores-merge-dialog';
    dialog.setAttribute('aria-labelledby','transfer-heading');
    dialog.innerHTML = `
      <header><h2 id="transfer-heading">Import library</h2>
        <button data-add>Add files</button><input data-picker type="file" multiple accept=".json,application/json" hidden>
      </header>
      <section>
        <div data-files></div>
        <p data-count></p>
        <label><input name="transfer-mode" type="radio" checked> Everything</label>
        <label><input name="transfer-mode" type="radio" data-custom> Choose songs and folders</label>
        <div data-selection hidden>
          <input type="search" placeholder="Search songs and folders" aria-label="Search songs and folders">
          <div><button data-all>Select all</button> <button data-none>Deselect all</button></div>
          <div data-tree></div>
        </div>
        <div data-destination></div>
        <details><summary>Advanced options</summary>
          <div data-options></div>
          <details><summary>Map individual folders</summary><div data-maps></div></details>
        </details>
        <p>Existing songs stay in place. Local edits take priority. For repeated entries, the first selected version supplies the music and later versions can fill missing details.</p>
        <details data-overlaps hidden><summary></summary><div></div></details>
        <div data-review></div>
      </section>
      <footer><span role="status"></span><button data-cancel>Cancel</button><button data-import disabled>Import</button></footer>`;
    const get = key => dialog.querySelector('[data-'+key+']');
    const node = (tag, text) => {
        const el = document.createElement(tag);
        if (text != null) el.textContent = text;
        return el;
    };
    const check = (text, checked, change, parent) => {
        const input = node('input'), label = node('label');
        input.type = 'checkbox';
        input.checked = checked;
        input.onchange = () => change(input.checked);
        label.append(input, text);
        parent.append(label);
        return input;
    };
    const select = (parent, labelText, choices, value, change) => {
        const label = node('label',labelText), input = node('select');
        for (const [key,title] of choices) input.add(new Option(title,key));
        input.value = value;
        input.onchange = () => change(input.value);
        label.append(input);
        parent.append(label);
        return input;
    };
    const batches = [], options = {}, controls = {};
    const search = dialog.querySelector('[type=search]');
    const status = dialog.querySelector('[role=status]');
    const custom = get('custom');
    const local = folders.map((folder,i)=>['local'+i,folder.name]);
    const destinations = [['original','Keep original folders'],['unfiled','Unfiled'],...local,['new','Create new folder…']];
    let revision = 0, result, loading = false, manualDestination = false, manualHistory = false;
    const destination = (parent,title,individual) => {
        const wrapper = node('div');
        parent.append(wrapper);
        const input = select(wrapper,title,individual ? [['default','Use main destination'],...destinations] : destinations,
            individual ? 'default' : 'original', value => {
                if (!individual) manualDestination = true;
                name.hidden = value !== 'new';
                if (!name.hidden) name.focus();
                update();
            });
        const name = node('input');
        name.hidden = true;
        name.placeholder = 'New folder name';
        name.maxLength = 240;
        name.setAttribute('aria-label','New folder name for '+title);
        name.oninput = () => update();
        wrapper.append(name);
        return {input, name};
    };
    const main = destination(get('destination'),'Destination',false);
    for (const [key,title] of [['pdf','Attached PDFs and markings'],['loops','Saved loops'],...extras,
        ['history','Personal history from full backups (all songs)']]) {
        options[key] = key !== 'history';
        controls[key] = check(title, options[key], value=>{
            options[key] = value;
            if (key==='history') manualHistory = true;
            update();
        }, get('options'));
    }
    const groups = () => batches.flatMap(batch=>batch.groups || []);
    const matched = group => {
        const term = search.value.trim().toLowerCase();
        if (group.title.toLowerCase().includes(term)) return group.scores;
        return group.scores.filter(s => (s.title+' '+s.fileName).toLowerCase().includes(term));
    };
    function toggle(group, rows, on) {
        for (const row of rows) on ? group.selected.add(row) : group.selected.delete(row);
        if (!group.scores.length) group.empty = on;
    }
    function tree() {
        const root = get('tree');
        root.replaceChildren();
        if (!custom.checked) return;
        for (const group of groups()) {
            const rows = matched(group);
            if (!rows.length && (group.scores.length || !group.title.toLowerCase().includes(search.value.trim().toLowerCase()))) continue;
            const block = node('div');
            const header = node('strong');
            const title = group.title+' ('+group.scores.length+') · '+group.batch.name;
            const box = check(title,false,on=>{
                toggle(group,group.scores,on);
                for (const input of block.querySelectorAll('input')) input.checked = on;
                update();
            },header);
            function sync() {
                box.checked = group.scores.length ? group.selected.size===group.scores.length : group.empty;
                box.indeterminate = !box.checked && !!group.selected.size;
            }
            sync();
            block.append(header);
            for (const row of rows) check(row.title,group.selected.has(row),on=>{
                toggle(group,[row],on); sync(); update();
            },block);
            root.append(block);
        }
        if (!root.children.length) root.textContent = 'No matches';
    }
    function bulk(on) {
        for (const group of groups()) {
            const rows = matched(group);
            if (rows.length || group.title.toLowerCase().includes(search.value.trim().toLowerCase())) toggle(group,rows,on);
        }
        tree(); update();
    }
    get('all').onclick = () => bulk(true);
    get('none').onclick = () => bulk(false);
    search.oninput = () => {
        get('all').textContent = search.value ? 'Select matches' : 'Select all';
        get('none').textContent = search.value ? 'Deselect matches' : 'Deselect all';
        tree();
    };
    for (const radio of dialog.querySelectorAll('[type=radio]')) radio.onchange = () => {
        get('selection').hidden = !custom.checked;
        manualHistory = false;
        tree(); update();
    };
    function refresh() {
        get('files').replaceChildren();
        get('maps').replaceChildren();
        for (const batch of batches) {
            const line = node('div');
            const remove = node('button','Remove');
            remove.setAttribute('aria-label','Remove '+batch.name);
            remove.onclick = () => {
                batches.splice(batches.indexOf(batch),1);
                refresh();
            };
            const info = node('span',batch.name+' · '+(batch.error || batch.data.scores.length+' scores'));
            if (batch.error) info.className = 'transfer-error';
            line.append(info,remove);
            get('files').append(line);
            for (const group of batch.groups || []) {
                group.target ??= destination(get('maps'),group.title+' · '+batch.name,true);
                get('maps').append(group.target.input.parentElement.parentElement);
            }
        }
        if (!manualDestination) {
            const index = folders.findIndex(f=>f.id===current);
            const singles = batches.length && batches.every(b=>b.data?.scores.length===1 && !b.full && b.data.folders.length<=1);
            main.input.value = singles && index>=0 ? 'local'+index : singles && current==='__unfiled__' ? 'unfiled' : 'original';
        }
        manualHistory = false;
        tree(); update();
    }
    async function add(list) {
        if (loading || !list.length) return;
        loading = true; revision++; result = null;
        get('import').disabled = get('add').disabled = true;
        dialog.querySelector('section').inert = true;
        for (const file of list) {
            if (!dialog.open) return;
            status.textContent = 'Checking '+file.name+'…';
            try {
                const payload = JSON.parse(await file.text());
                const data = await read(payload);
                const batch = {name:file.name,data,practice:payload.practice,full:Array.isArray(payload.practice?.history)};
                const byFolder = new Map(data.folders.map(f=>[f.id,{folder:f,title:f.name,scores:[]}]));
                byFolder.set(null,{title:'Unfiled',scores:[]});
                for (const score of data.scores) byFolder.get(score.folderId ?? null).scores.push(score);
                batch.groups = [...byFolder.values()].filter(g=>g.folder || g.scores.length);
                for (const g of batch.groups) Object.assign(g,{batch,selected:new Set(g.scores),empty:!g.scores.length});
                batches.push(batch);
            } catch (error) {
                batches.push({name:file.name,error:error instanceof SyntaxError ? 'Invalid JSON' : error.message || 'Unreadable file'});
            }
        }
        loading = get('add').disabled = dialog.querySelector('section').inert = false;
        refresh();
    }
    async function update(choices) {
        const token = ++revision;
        get('import').disabled = true;
        result = null;
        get('review').replaceChildren();
        get('overlaps').hidden = true;
        const active = groups().map(g=>({...g,rows:custom.checked ? g.scores.filter(s=>g.selected.has(s)) : g.scores}))
            .filter(g=>g.rows.length || (!g.scores.length && (!custom.checked || g.empty)));
        const count = active.reduce((n,g)=>n+g.rows.length,0);
        get('count').textContent = count+' scores selected · '+active.filter(g=>g.folder).length+' source folders';
        controls.history.disabled = !batches.some(b=>b.full);
        if (!manualHistory || controls.history.disabled)
            controls.history.checked = options.history = !custom.checked && batches.length===1 && !!batches[0].full;
        status.textContent = 'Checking selection…';
        try {
            if (!batches.length) throw Error('Add a Trainer File or library backup.');
            if (batches.some(b=>b.error)) throw Error('Remove invalid files to continue.');
            if (!active.length && (custom.checked || !batches.some(b=>b.full || b.data.mediaProfiles?.length)))
                throw Error('Select a song or folder.');
            for (const g of active) {
                const target = g.target.input.value==='default' ? main : g.target;
                const value = target.input.value;
                g.original = value==='original';
                g.destination = g.original ? g.folder : value==='unfiled' ? null :
                    value==='new' ? {name:target.name.value.trim()} : folders[Number(value.slice(5))];
                if (g.destination && !g.destination.name) throw Error('Enter a new folder name.');
                if (value==='new' && folders.some(f=>f.name.trim().toLowerCase()===g.destination.name.toLowerCase()))
                    throw Error('That folder exists. Choose it in the destination list.');
            }
            const preview = await plan(active,batches,{...options,all:!custom.checked},choices);
            if (token!==revision || !dialog.open) return;
            const {summary,overlaps,review} = preview;
            if (overlaps.length) {
                const details = get('overlaps');
                details.hidden = false;
                details.querySelector('summary').textContent = 'Review overlaps ('+overlaps.length+')';
                details.querySelector('div').replaceChildren(...overlaps.map(text=>node('p',text)));
            }
            if (review) review(get('review'),select,update);
            status.textContent = summary;
            result = preview;
            get('import').disabled = false;
        } catch (error) {
            if (token===revision) status.textContent = error.message;
        }
    }
    return new Promise(resolve=>{
        const finish = value=>{ revision++; dialog.close(); dialog.remove(); resolve(value); };
        get('cancel').onclick = () => finish(null);
        dialog.oncancel = event=>{event.preventDefault();finish(null);};
        get('import').onclick = () => { if (result) finish(result); };
        get('add').onclick = () => get('picker').click();
        get('picker').onchange = event => {
            const list = [...event.target.files]; event.target.value = ''; add(list);
        };
        document.body.append(dialog); dialog.showModal();
        get('cancel').focus();
        add(files);
    });
};
