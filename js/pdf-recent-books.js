// Local source history is independent of the score library and backups.
// The index is small. Page turns update only the index, never the PDF bytes.
const oldKey = 'pt_excerptBookPosition';
const limit = 5;
const bookKey = file=>JSON.stringify([file.name,file.size,file.lastModified]);

function openDatabase() {
  return new Promise((resolve,reject)=>{
    const request = indexedDB.open('pianoTrainerRecentPDFs',1);
    request.onupgradeneeded = () => request.result.createObjectStore('files');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

// Read the latest order inside the same transaction as insert and eviction.
// Separate tabs cannot overwrite each other's stars with a stale list.
async function update(change) {
  const db = await openDatabase();
  try {
    return await new Promise((resolve,reject)=>{
      const tx = db.transaction('files',change?'readwrite':'readonly');
      const store = tx.objectStore('files');
      const index = store.get('index');
      let rows;
      index.onsuccess = () => {
        rows = index.result || [];
        if (!change) return;
        rows = change(rows,store);
        let recent = 0;
        rows = rows.filter(row=>{
          if (row.starred || ++recent<=limit) return true;
          store.delete(row.key);
          return false;
        });
        store.put(rows,'index');
      };
      tx.oncomplete = () => resolve(rows);
      tx.onabort = () => reject(tx.error);
    });
  } finally { db.close(); }
}

export function recentPdfBooks() {
  // Save in the background. If a browser disallows storage or runs out of
  // space, keep the selected source usable and label it as tab-only.
  const temporary = new Map();
  let pending = Promise.resolve();
  function enqueue(task) {
    const result = pending.then(task);
    pending = result.catch(()=>{});
    return result;
  }
  async function list() {
    await pending;
    const saved = await update().catch(()=>[]);
    return [...Array.from(temporary.values()).reverse(),...saved.filter(row=>!temporary.has(row.key))];
  }
  function remember(file) {
    const key = bookKey(file);
    return enqueue(async ()=>{
      const initial = {key,name:file.name,page:0,zoom:'1'};
      const previous = temporary.get(key);
      if (previous) Object.assign(initial,{id:previous.id,page:previous.page,zoom:previous.zoom});
      try {
        await update((rows,store)=>{
          const row = rows.find(item=>item.key===key);
          if (!row) store.put(file,key);
          return [row || initial,...rows.filter(item=>item.key!==key)];
        });
        temporary.delete(key);
      } catch {
        temporary.delete(key);
        temporary.set(key,{...initial,file});
        if (temporary.size>limit) temporary.delete(temporary.keys().next().value);
      }
    });
  }
  async function bookmarks(file) {
    const key = bookKey(file);
    const saved = (await list()).find(row=>row.key===key);
    if (!saved) return;
    let legacy;
    try { legacy = JSON.parse(appLocalStorage.getItem(oldKey)); } catch { /* Ignore a damaged preference. */ }
    return {
      read(id) {
        if (saved.id===id) return saved;
        if (legacy?.id===id) return legacy;
      },
      write(id,position) {
        const patch = {id,...position};
        if (temporary.has(key)) return Object.assign(temporary.get(key),patch);
        enqueue(async ()=>{
          await update(rows=>rows.map(row=>row.key===key?{...row,...patch}:row));
          if (legacy?.id===id) {
            appLocalStorage.removeItem(oldKey);
            legacy = null;
          }
        });
      }
    };
  }
  function star(key,starred) {
    return enqueue(()=>update(rows=>{
      const row = rows.find(item=>item.key===key);
      if (!row) return rows;
      return [{...row,starred},...rows.filter(item=>item.key!==key)];
    }));
  }
  function forget(key) {
    return enqueue(()=>{
      if (temporary.delete(key)) return;
      return update((rows,store)=>{
        store.delete(key);
        return rows.filter(item=>item.key!==key);
      });
    });
  }
  async function reopen(row) {
    if (row.file) return row.file;
    const db = await openDatabase();
    try {
      return await new Promise((resolve,reject)=>{
        const request = db.transaction('files').objectStore('files').get(row.key);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    } finally { db.close(); }
  }
  return {list,remember,bookmarks,star,forget,reopen};
}
