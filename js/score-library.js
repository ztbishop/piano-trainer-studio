// score-library.js
// Handles loading and managing score files and score-library metadata.
// Does not own rendering layout, trainer playback timing, or feedback note placement.

// ⚠️ WARNING:
// Treat score parsing and score-library persistence as separate from OSMD rendering internals.
// Keep IndexedDB/library changes behavior-preserving unless intentionally changing library UX.

const SCORE_LIBRARY_DB_NAME = 'pianoTrainerLibrary';
const SCORE_LIBRARY_DB_VERSION = 3;
const SCORE_LIBRARY_FOLDER_STORE = 'folders';
const SCORE_LIBRARY_SCORE_STORE = 'scores';
const STARTER_LIBRARY_ASSET_PATH = new URL('assets/Starter_Scores.json', document.baseURI).toString();



// ===== Score library + drawer workflow =====

function makeLibraryId() {
    if (window.crypto?.randomUUID) return window.crypto.randomUUID();
    return `ptlib-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function arrayBufferToByteArray(buffer) {
    return Array.from(new Uint8Array(buffer));
}

function byteArrayToArrayBuffer(bytes) {
    return new Uint8Array(Array.isArray(bytes) ? bytes : []).buffer;
}

function serializeScoreRawData(rawData) {
    if (rawData instanceof ArrayBuffer) {
        return { kind: 'arraybuffer', bytes: arrayBufferToByteArray(rawData) };
    }
    return { kind: 'text', text: String(rawData ?? '') };
}

function deserializeScoreRawData(payload) {
    if (!payload || typeof payload !== 'object') return '';
    if (payload.kind === 'arraybuffer') return byteArrayToArrayBuffer(payload.bytes);
    return String(payload.text ?? '');
}

const ScoreLibrary = {
    dbPromise: null,

    // Narrow the candidates for the drawer's saved status. Only a comparison
    // with the actual stored text/bytes can establish an exact match.
    sourceKey(data) {
        const text = typeof data === 'string';
        const bytes = text ? null : ArrayBuffer.isView(data)
            ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength) : new Uint8Array(data);
        const length = text ? data.length : bytes.length;
        let hash = 2166136261;
        for (let i = 0; i < length; i++) hash = Math.imul(hash ^ (text ? data.charCodeAt(i) : bytes[i]), 16777619);
        return (text ? 't' : 'b') + length + ':' + hash;
    },

    catalogEntry({id, title, folderId, fileName, fileType, updatedAt, lastOpenedAt, rawData, copyId}) {
        return {id, ...(copyId && {copyId}), title, folderId, fileName, fileType, updatedAt, lastOpenedAt, sourceKey:this.sourceKey(rawData)};
    },

    writeScore(stores, score, addOnly = false) {
        if (addOnly) stores.scores.add(score);
        else stores.scores.put(score);
        stores.catalog.put(this.catalogEntry(score));
    },

    async getScoreCatalog() {
        const items = await this.transaction(['catalog'], 'readonly', ({catalog}) => this.requestToPromise(catalog.getAll()));
        return items.sort((a,b) => String(a.title || '').localeCompare(String(b.title || '')));
    },

    async matchCatalogEntry(rawData, entries, preferredId) {
        const key = this.sourceKey(rawData);
        const candidates = entries.filter(entry => entry.sourceKey === key);
        candidates.sort((a,b) => Number(b.id === preferredId) - Number(a.id === preferredId) ||
            Number(!!a.copyId) - Number(!!b.copyId));
        for (const entry of candidates) {
            const saved = await this.getScoreById(entry.id);
            if (saved && this.sameScoreData(saved.rawData, rawData)) return saved;
        }
        return null;
    },

    sameScoreData(a, b) {
        if (typeof a === 'string' && typeof b === 'string') return a === b;
        const bytes = value => value instanceof ArrayBuffer ? new Uint8Array(value)
            : ArrayBuffer.isView(value) ? new Uint8Array(value.buffer, value.byteOffset, value.byteLength) : null;
        const left = bytes(a), right = bytes(b);
        return !!(left && right && left.length === right.length && left.every((value, index) => value === right[index]));
    },

    async findMatchingScore(rawData, scores = null) {
        return (scores || await this.getAllScores()).find(score => this.sameScoreData(score.rawData, rawData)) || null;
    },

    async init() {
        if (!('indexedDB' in window)) {
            throw new Error('IndexedDB is not available in this browser.');
        }

        if (!this.dbPromise) {
            this.dbPromise = new Promise((resolve, reject) => {
                const request = window.indexedDB.open(SCORE_LIBRARY_DB_NAME, SCORE_LIBRARY_DB_VERSION);
                let blocked = false;
                request.onblocked = () => { blocked = true; reject(new Error('Close other Piano Trainer tabs and retry the library upgrade.')); };
                request.onerror = () => reject(request.error || new Error('Could not open the score library database.'));
                request.onupgradeneeded = () => {
                    const db = request.result;

                    if (!db.objectStoreNames.contains(SCORE_LIBRARY_FOLDER_STORE)) {
                        const folderStore = db.createObjectStore(SCORE_LIBRARY_FOLDER_STORE, { keyPath: 'id' });
                        folderStore.createIndex('by_name', 'name', { unique: false });
                    }

                    if (!db.objectStoreNames.contains(SCORE_LIBRARY_SCORE_STORE)) {
                        const scoreStore = db.createObjectStore(SCORE_LIBRARY_SCORE_STORE, { keyPath: 'id' });
                        scoreStore.createIndex('by_folderId', 'folderId', { unique: false });
                        scoreStore.createIndex('by_lastOpenedAt', 'lastOpenedAt', { unique: false });
                        scoreStore.createIndex('by_title', 'title', { unique: false });
                    }
                    if (!db.objectStoreNames.contains('pdfs')) db.createObjectStore('pdfs', {keyPath:'hash'});
                    const scores = request.transaction.objectStore('scores');
                    if (!scores.indexNames.contains('pdfHash')) scores.createIndex('pdfHash', 'pdf.hash');
                    if (!db.objectStoreNames.contains('catalog')) {
                        const catalog = db.createObjectStore('catalog', {keyPath:'id'});
                        catalog.createIndex('by_lastOpenedAt', 'lastOpenedAt');
                        // Backfill one record at a time in the upgrade transaction.
                        scores.openCursor().onsuccess = event => {
                            const cursor = event.target.result;
                            if (!cursor) return;
                            catalog.put(this.catalogEntry(cursor.value));
                            cursor.continue();
                        };
                    }
                };
                request.onsuccess = () => {
                    const db = request.result;
                    if (blocked) { db.close(); return; }
                    db.onversionchange = () => { db.close(); this.dbPromise = null; };
                    resolve(db);
                };
            }).catch(error => { this.dbPromise = null; throw error; });
        }

        return this.dbPromise;
    },

    async transaction(storeNames, mode, executor) {
        const db = await this.init();
        return new Promise((resolve, reject) => {
            const tx = db.transaction(storeNames, mode);
            const stores = Object.fromEntries(storeNames.map(name => [name, tx.objectStore(name)]));
            let result, failure;

            tx.oncomplete = () => resolve(result);
            // Request errors bubble before tx.error is populated. Keep their cause, but
            // don't release the UI busy guard until rollback has actually completed.
            tx.onerror = event => { failure ||= event.target?.error || tx.error; };
            tx.onabort = () => reject(failure || tx.error || new Error('Library transaction was aborted.'));

            try {
                result = executor(stores, tx);
                // Read helpers can reject before the transaction abort event arrives.
                // Observe that promise immediately; the transaction still owns completion.
                if (result && typeof result.catch === 'function') result.catch(error => {
                    failure ||= error;
                    try { tx.abort(); } catch { /* A failed IDB request may already be aborting. */ }
                });
            } catch (err) {
                failure = err;
                try { tx.abort(); } catch (e) { reject(err); }
            }
        });
    },

    requestToPromise(request) {
        return new Promise((resolve, reject) => {
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error || new Error('Library request failed.'));
        });
    },

    async getAllFolders() {
        return this.transaction([SCORE_LIBRARY_FOLDER_STORE], 'readonly', ({ [SCORE_LIBRARY_FOLDER_STORE]: store }) =>
            this.requestToPromise(store.getAll())
        ).then(items => (items || []).sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''))));
    },

    async getAllScores() {
        return this.transaction([SCORE_LIBRARY_SCORE_STORE], 'readonly', ({ [SCORE_LIBRARY_SCORE_STORE]: store }) =>
            this.requestToPromise(store.getAll())
        ).then(items => (items || []).sort((a, b) => String(a.title || '').localeCompare(String(b.title || ''))));
    },

    async getRecentScores(limit = 8) {
        if (limit <= 0) return [];
        return this.transaction(['catalog'], 'readonly', ({catalog}) => {
            // Null lastOpenedAt values are absent from the index. Stop before
            // loading the remaining scores and their potentially large sources.
            const recent = [];
            const request = catalog.index('by_lastOpenedAt').openCursor(IDBKeyRange.lowerBound(0, true), 'prev');
            request.onsuccess = () => {
                const cursor = request.result;
                if (!cursor) return;
                recent.push(cursor.value);
                if (recent.length < limit) cursor.continue();
            };
            return recent;
        });
    },

    async createFolder(name) {
        const trimmed = String(name || '').trim();
        if (!trimmed) throw new Error('Folder name is required.');

        const folder = {
            id: makeLibraryId(),
            name: trimmed,
            createdAt: Date.now(),
            updatedAt: Date.now()
        };

        await this.transaction([SCORE_LIBRARY_FOLDER_STORE], 'readwrite', ({ [SCORE_LIBRARY_FOLDER_STORE]: store }) => {
            store.put(folder);
        });

        return folder;
    },


    async renameFolder(folderId, nextName) {
        const trimmed = String(nextName || '').trim();
        if (!folderId) throw new Error('Folder not found.');
        if (!trimmed) throw new Error('Folder name is required.');

        const folder = await this.transaction([SCORE_LIBRARY_FOLDER_STORE], 'readonly', ({ [SCORE_LIBRARY_FOLDER_STORE]: store }) =>
            this.requestToPromise(store.get(folderId))
        );
        if (!folder) throw new Error('Folder not found.');

        folder.name = trimmed;
        folder.updatedAt = Date.now();

        await this.transaction([SCORE_LIBRARY_FOLDER_STORE], 'readwrite', ({ [SCORE_LIBRARY_FOLDER_STORE]: store }) => {
            store.put(folder);
        });

        return folder;
    },

    async deleteFolder(folderId) {
        if (!folderId) throw new Error('Folder not found.');
        const scores = await this.getScoreCatalog();
        const inFolder = scores.filter(score => score.folderId === folderId);
        if (inFolder.length > 0) throw new Error('Folder must be empty before deleting.');

        await this.transaction([SCORE_LIBRARY_FOLDER_STORE], 'readwrite', ({ [SCORE_LIBRARY_FOLDER_STORE]: store }) => {
            store.delete(folderId);
        });

        return true;
    },

    async deleteFolderAndScores(folderId) {
        const ids = Array.from(new Set([folderId].filter(Boolean)));
        if (!ids.length) throw new Error('Folder not found.');
        await this.deleteFoldersAndScores(ids);
        return true;
    },

    async deleteFoldersAndScores(folderIds) {
        const ids = Array.from(new Set((folderIds || []).filter(Boolean)));
        if (!ids.length) return 0;

        await this.transaction(['folders', 'scores', 'pdfs', 'catalog'], 'readwrite', stores => {
            const {folders:folderStore, scores:scoreStore} = stores;
            const getAllScoresRequest = scoreStore.getAll();
            getAllScoresRequest.onsuccess = () => {
                const allScores = Array.isArray(getAllScoresRequest.result) ? getAllScoresRequest.result : [];
                allScores.forEach((score) => {
                    if (ids.includes(score.folderId)) {
                        scoreStore.delete(score.id);
                        stores.catalog.delete(score.id);
                        if (score.pdf) LibraryPDF.release(stores, score.pdf.hash);
                    }
                });
                ids.forEach((folderId) => folderStore.delete(folderId));
            };
        });

        return ids.length;
    },

    // Older editions shared a single preference key. On first open, keep
    // the oldest entry on that key and snapshot the others before editing.
    async separateLegacyCopies(source) {
        if (source.copyId) return source;
        const key = this.sourceKey(source.rawData);
        const candidates = (await this.getScoreCatalog()).filter(row => !row.copyId && row.sourceKey === key);
        if (candidates.length < 2) return source;
        const rows = (await this.getScoresByIds(candidates.map(row => row.id)))
            .filter(row => row && !row.copyId && this.sameScoreData(source.rawData,row.rawData))
            .sort((a,b) => (a.createdAt || 0) - (b.createdAt || 0) || a.id.localeCompare(b.id));
        if (rows.length < 2) return this.getScoreById(source.id);
        const identity = await HandAssignment.sourceIdentity(source);
        if (!identity) throw Error('Could not identify these saved copies.');
        return this.transaction(['scores','catalog'],'readwrite',async stores => {
            const current = await Promise.all(rows.map(row => this.requestToPromise(stores.scores.get(row.id))));
            if (current.some(row => !row || !this.sameScoreData(source.rawData,row.rawData))) {
                throw Error('The library changed. Open the score again.');
            }
            const entries = {};
            for (const row of current.slice(1)) {
                if (row.copyId) continue;
                row.copyId = 'legacy-' + scoreContentFingerprint(row.id,'saved-edition-v1');
                const target = HandAssignment.copyIdentity(identity,row.copyId);
                for (const [from,to] of [[identity,target],[scoreLoopKey(identity),scoreLoopKey(target)]]) {
                    const value = appLocalStorage.getItem(from);
                    if (value !== null && appLocalStorage.getItem(to) === null) entries[to] = value;
                }
                this.writeScore(stores,row);
            }
            if (Object.keys(entries).length) appLocalStorage.replace(entries);
            return current.find(row => row.id === source.id);
        });
    },

    copyTitle(title, scores) {
        const used = new Set(scores.map(s => s.title.trim().toLowerCase()));
        const base = title.replace(/ \(Copy \d+\)$/i,'');
        for (let n=1;;n++) {
            const candidate = base + ' (Copy ' + n + ')';
            if (!used.has(candidate.toLowerCase())) return candidate;
        }
    },

    async duplicateScore(id) {
        return this.transaction(['scores','catalog'], 'readwrite', async stores => {
            const [source, catalog] = await Promise.all([
                this.requestToPromise(stores.scores.get(id)), this.requestToPromise(stores.catalog.getAll())
            ]);
            if (!source) throw Error('The saved song was deleted.');
            const copy = {...source, id:makeLibraryId(), copyId:makeLibraryId(), title:this.copyTitle(source.title,catalog),
                createdAt:Date.now(), updatedAt:Date.now(), lastOpenedAt:null};
            delete copy.mergeIds;
            this.writeScore(stores,copy,true);
            return {source,copy};
        });
    },

    async saveScore({ copy = false, title, folderId = null, fileName, fileType, rawData, lastOpenedAt = null, attachment, reuseMatching = false, expectedMatch }) {
        const now = Date.now();
        const score = {
            id: makeLibraryId(),
            ...(copy && {copyId:makeLibraryId()}),
            title: String(title || getScoreDisplayTitle(fileName || '') || 'Untitled Score').trim() || 'Untitled Score',
            folderId: folderId || null,
            fileName: fileName || 'Untitled Score.xml',
            fileType: fileType || getScoreFileTypeFromName(fileName || ''),
            rawData,
            createdAt: now,
            updatedAt: now,
            lastOpenedAt
        };

        const bytes = attachment && await attachment.file.arrayBuffer();
        return this.transaction(attachment ? ['scores','catalog','pdfs'] : ['scores','catalog'], 'readwrite', async stores => {
            let target = score;
            if (reuseMatching && attachment && expectedMatch) {
                // Recheck the chosen entry inside the write transaction. An
                // intervening edit must never redirect a PDF to another copy.
                target = await this.requestToPromise(stores.scores.get(expectedMatch.id));
                if (!target || !this.sameScoreData(target.rawData, rawData) ||
                    target.title !== expectedMatch.title || target.folderId !== expectedMatch.folderId ||
                    JSON.stringify(target.pdf) !== JSON.stringify(expectedMatch.pdf)) {
                    throw new Error('The saved score or PDF changed. Check the library and save again.');
                }
            } else if (reuseMatching) {
                const rows = await this.requestToPromise(stores.scores.getAll());
                target = await this.findMatchingScore(rawData, rows) || score;
                if (attachment && target !== score) {
                    throw new Error('A matching score was added. Check the library and save again.');
                }
            }
            const previous = target.pdf?.hash;
            if (attachment) {
                await LibraryPDF.store(stores.pdfs, attachment.pdf.hash, bytes);
                target.pdf = attachment.pdf;
                target.updatedAt = now;
            }
            if (target === score || attachment) this.writeScore(stores, target);
            if (previous && attachment && previous !== attachment.pdf.hash) LibraryPDF.release(stores, previous);
            return target;
        });
    },

    getPdf(hash) {
        return this.transaction(['pdfs'], 'readonly', ({pdfs}) => this.requestToPromise(pdfs.get(hash)));
    },

    detachPdf(id, hash) {
        return this.transaction(['scores','catalog','pdfs'], 'readwrite', async stores => {
            const score = await this.requestToPromise(stores.scores.get(id));
            if (score?.pdf?.hash !== hash) return false;
            delete score.pdf;
            score.updatedAt = Date.now();
            this.writeScore(stores, score);
            LibraryPDF.release(stores, hash);
            return true;
        });
    },

    updatePdfMapping(id, hash, boxes, mapping, options = {}) {
        return this.transaction(['scores','catalog'], 'readwrite', async stores => {
            const score = await this.requestToPromise(stores.scores.get(id));
            if (score?.pdf?.hash !== hash) return false;
            Object.assign(score.pdf, options, {boxes, mapping});
            score.updatedAt = Date.now();
            this.writeScore(stores, score);
            return true;
        });
    },

    async getScoreById(scoreId) {
        if (!scoreId) return null;
        return this.transaction([SCORE_LIBRARY_SCORE_STORE], 'readonly', ({ [SCORE_LIBRARY_SCORE_STORE]: store }) =>
            this.requestToPromise(store.get(scoreId))
        );
    },

    getScoresByIds(ids) {
        return this.transaction(['scores'], 'readonly', ({scores}) =>
            Promise.all(ids.map(id => this.requestToPromise(scores.get(id)))));
    },

    async renameScore(scoreId, nextTitle) {
        const trimmed = String(nextTitle || '').trim();
        if (!scoreId) throw new Error('Score not found.');
        if (!trimmed) throw new Error('Score name is required.');

        const score = await this.updateScoreMetadata(scoreId, {title:trimmed});
        if (!score) throw new Error('Score not found.');
        return score;
    },

    async markScoreOpened(scoreId) {
        return this.updateScoreMetadata(scoreId, {lastOpenedAt:Date.now()});
    },

    updateScoreMetadata(id, changes) {
        return this.transaction(['scores','catalog'], 'readwrite', async stores => {
            const score = await this.requestToPromise(stores.scores.get(id));
            if (!score) return null;
            Object.assign(score, changes, {updatedAt:Date.now()});
            this.writeScore(stores, score);
            return score;
        });
    },

    async moveScoresToFolder(scoreIds, folderId = null) {
        const ids = Array.from(new Set((scoreIds || []).filter(Boolean)));
        if (!ids.length) return 0;

        await this.transaction(['scores','catalog'], 'readwrite', stores => {
            ids.forEach((scoreId) => {
                const request = stores.scores.get(scoreId);
                request.onsuccess = () => {
                    const score = request.result;
                    if (!score) return;
                    score.folderId = folderId || null;
                    score.updatedAt = Date.now();
                    this.writeScore(stores, score);
                };
            });
        });

        return ids.length;
    },

    async deleteScores(scoreIds) {
        const ids = Array.from(new Set((scoreIds || []).filter(Boolean)));
        if (!ids.length) return 0;

        await this.transaction(['scores','pdfs','catalog'], 'readwrite', stores => {
            for (const id of ids) stores.scores.get(id).onsuccess = event => {
                stores.scores.delete(id);
                stores.catalog.delete(id);
                if (event.target.result?.pdf) LibraryPDF.release(stores, event.target.result.pdf.hash);
            };
        });

        return ids.length;
    },

    async exportBackup(scope = null, warn = console.warn) {
        const {kind, ids} = typeof scope === 'string' ? {kind:'folders', ids:[scope]} : scope || {};
        const selectedIds = new Set(ids);
        if (scope && (!selectedIds.size || !['folders','scores'].includes(kind))) throw Error('Select scores or folders to export.');
        const byFolder = kind === 'folders';
        const includesScore = score => !scope || selectedIds.has(byFolder ? score.folderId : score.id);
        const {folders, scores, pdfs = []} = await this.readMergeSnapshot(true, includesScore);
        folders.sort((a,b) => String(a.name || '').localeCompare(String(b.name || '')));
        scores.sort((a,b) => String(a.title || '').localeCompare(String(b.title || '')));
        const selected = scores.filter(includesScore);
        const folderIds = byFolder ? selectedIds : new Set(selected.map(score => score.folderId).filter(Boolean));
        const exportedFolders = folders.filter(folder => !scope || folderIds.has(folder.id));
        if (scope && (exportedFolders.length !== folderIds.size || (!byFolder && selected.length !== selectedIds.size))) {
            throw Error('A selected score or folder no longer exists.');
        }
        const practice = await globalThis.PracticeTransfer?.collect(selected, !!scope, warn);
        return {
            version: selected.some(score=>score.copyId) ? 3 : pdfs.length ? 2 : 1,
            ...(practice && {practice}),
            ...(pdfs.length ? {pdfs:pdfs.map(({hash, bytes}) => ({hash, data:LibraryPDF.encode(bytes)}))} : {}),
            exportedAt: new Date().toISOString(),
            folders: exportedFolders.map(folder => ({ ...folder })),
            scores: selected.map(score => ({
                ...score,
                rawData: serializeScoreRawData(score.rawData)
            }))
        };
    },

    validateBackup(payload) {
        const fail = message => { throw new Error(`Invalid library backup: ${message}`); };
        if (!payload || ![1,2,3].includes(payload.version) || !Array.isArray(payload.folders) || !Array.isArray(payload.scores)) {
            fail('choose a supported Piano Trainer library or folder backup.');
        }
        const pdfs = payload.version === 2 || (payload.version === 3 && payload.pdfs !== undefined) ? LibraryPDF.decodeAssets(payload.pdfs) : new Map();
        const ids = items => {
            const seen = new Set();
            for (const item of items) {
                if (!item || typeof item.id !== 'string' || !item.id.trim() || seen.has(item.id)) fail('missing or duplicate entry ID.');
                seen.add(item.id);
            }
            return seen;
        };
        const folderIds = ids(payload.folders); ids(payload.scores);
        const text = (value, label) => {
            if (typeof value !== 'string' || !value.trim()) fail(`${label} is missing.`);
            return value;
        };
        const aliases = item => {
            if (item.mergeIds !== undefined && (!Array.isArray(item.mergeIds) || item.mergeIds.some(id => typeof id !== 'string' || !id.trim()))) fail('invalid import identities.');
            return [...new Set([item.id, ...(item.mergeIds || [])])];
        };
        const folders = payload.folders.map(folder => ({ id: folder.id, name: text(folder.name, 'folder name'), mergeIds: aliases(folder),
            createdAt: Number(folder.createdAt) || Date.now(), updatedAt: Number(folder.updatedAt) || Date.now() }));
        const copyIds = new Set();
        const scores = payload.scores.map(score => {
            if (score.copyId !== undefined) {
                if (payload.version !== 3 || typeof score.copyId !== 'string' || !/^[a-z0-9-]{8,100}$/i.test(score.copyId) || copyIds.has(score.copyId))
                    fail('invalid or repeated copy identity.');
                copyIds.add(score.copyId);
            }
            if (score.folderId != null && !folderIds.has(score.folderId)) fail('a score refers to a missing folder.');
            const data = score.rawData;
            if (!data || !['text', 'arraybuffer'].includes(data.kind)) fail('unrecognized score data.');
            if (data.kind === 'text' && (typeof data.text !== 'string' || !data.text.length)) fail('empty or invalid score text.');
            if (data.kind === 'arraybuffer' && (!Array.isArray(data.bytes) || !data.bytes.length || data.bytes.some(byte => !Number.isInteger(byte) || byte < 0 || byte > 255))) fail('invalid binary score bytes.');
            return { id: score.id, ...(score.copyId && {copyId:score.copyId}), title: text(score.title, 'score title'), fileName: text(score.fileName, 'filename'),
                ...(score.pdf != null ? {pdf:LibraryPDF.validateAttachment(score.pdf, pdfs)} : {}),
                fileType: typeof score.fileType === 'string' && score.fileType ? score.fileType : getScoreFileTypeFromName(score.fileName),
                folderId: score.folderId ?? null, rawData: deserializeScoreRawData(data), mergeIds: aliases(score),
                createdAt: Number(score.createdAt) || Date.now(), updatedAt: Number(score.updatedAt) || Date.now(), lastOpenedAt: Number(score.lastOpenedAt) || null };
        });
        return { folders, scores, pdfs };
    },

    // Snapshot both stores together. Commit rechecks this snapshot inside its write transaction.
    async readMergeSnapshot(withPdfs = false, includesScore = () => true) {
        const snapshot = { folders: [], scores: [] };
        await this.transaction(withPdfs ? ['folders','scores','pdfs'] : ['folders','scores'], 'readonly', async stores => {
            [snapshot.folders,snapshot.scores] = await Promise.all([
                this.requestToPromise(stores.folders.getAll()), this.requestToPromise(stores.scores.getAll())
            ]);
            if (withPdfs) {
                const selected = snapshot.scores.filter(s => s.pdf && includesScore(s));
                const hashes = new Set(selected.map(s => s.pdf.hash));
                snapshot.pdfs = await Promise.all([...hashes].map(hash => this.requestToPromise(stores.pdfs.get(hash))));
                if (snapshot.pdfs.some(asset => !asset)) throw new Error('The library is missing PDF data for a selected score.');
            }
        });
        return snapshot;
    },

    mergeSnapshotKey({ folders, scores }) {
        const sorted = entries => entries.slice().sort((a, b) => a.id.localeCompare(b.id));
        return JSON.stringify({ folders: sorted(folders), scores: sorted(scores).map(score => ({ ...score, rawData: serializeScoreRawData(score.rawData) })) });
    },

    async prepareBackupMerge(payload) {
        const incoming = this.validateBackup(payload);
        const practice = payload.practice === undefined ? null :
            await globalThis.PracticeTransfer?.prepare(payload.practice, incoming.scores);
        const snapshot = await this.readMergeSnapshot();
        return { incoming, practice, snapshot, snapshotKey: this.mergeSnapshotKey(snapshot) };
    },

    planBackupMerge(prepared, choices = {}) {
        const { incoming, snapshot } = prepared;
        const identities = item => [...new Set([item.id, ...(item.mergeIds || [])])];
        const nameKey = name => name.trim().toLowerCase();
        const indexBy = (items, keys) => {
            const index = new Map();
            for (const item of items) for (const key of keys(item)) {
                if (!index.has(key)) index.set(key, []);
                index.get(key).push(item);
            }
            return index;
        };
        const folderById = new Map(snapshot.folders.map(item => [item.id, item]));
        const scoreById = new Map(snapshot.scores.map(item => [item.id, item]));
        const copies = new Map(snapshot.scores.filter(item=>item.copyId).map(item=>[item.copyId,item]));
        const folderAliases = indexBy(snapshot.folders, identities), scoreAliases = indexBy(snapshot.scores, identities);
        const folderNames = indexBy(snapshot.folders, item => [nameKey(item.name)]);
        const incomingNames = indexBy(incoming.folders, item => [nameKey(item.name)]);
        const scoreOrder = new Map(snapshot.scores.map((item, i) => [item.id, i]));
        const folderOrder = new Map(snapshot.folders.map((item, i) => [item.id, i]));
        const relatedEntries = (item, aliases, order) => [...new Set(identities(item).flatMap(id => aliases.get(id) || []))]
            .sort((a, b) => order.get(a.id) - order.get(b.id));
        const metadataKey = (item, folderId = item.folderId) => JSON.stringify([item.title, item.fileName, item.fileType, folderId ?? null]);
        const scoreMetadata = indexBy(snapshot.scores, item => [metadataKey(item)]);
        const folderRows = [], scoreRows = [], folderMap = new Map();
        const reservedFolders = new Set(), reservedScores = new Set();
        const knownFolder = new Map(), knownScore = new Map();
        // Reserve direct IDs first, then search only related identities. Exact data
        // equality still decides a match; indexes never normalize or hash the music.
        for (const direct of [true, false]) {
            for (const folder of incoming.folders) {
                if (knownFolder.has(folder.id)) continue;
                const candidates = direct ? [folderById.get(folder.id)].filter(Boolean) : relatedEntries(folder, folderAliases, folderOrder);
                const match = candidates.find(local => !reservedFolders.has(local.id));
                if (match) { knownFolder.set(folder.id, match); reservedFolders.add(match.id); }
            }
            for (const score of incoming.scores) {
                if (knownScore.has(score.id)) continue;
                if (score.copyId && copies.has(score.copyId)) {
                    const existing = copies.get(score.copyId);
                    if (!this.sameScoreData(existing.rawData,score.rawData)) throw Error('A copy identity points to different music. Check the backup.');
                    knownScore.set(score.id,existing);
                    reservedScores.add(existing.id);
                    continue;
                }
                const candidates = direct ? [scoreById.get(score.id)].filter(Boolean) : relatedEntries(score, scoreAliases, scoreOrder);
                const match = candidates.find(local => !reservedScores.has(local.id) &&
                    (local.copyId === score.copyId || (!score.copyId && local.copyId?.startsWith('legacy-'))) &&
                    this.sameScoreData(local.rawData, score.rawData));
                if (match) { knownScore.set(score.id, match); reservedScores.add(match.id); }
            }
        }
        for (const folder of incoming.folders) {
            const known = knownFolder.get(folder.id);
            const sameName = folderNames.get(nameKey(folder.name)) || [];
            const uniqueIncoming = incomingNames.get(nameKey(folder.name)).length === 1;
            const suggestion = !known && uniqueIncoming && sameName.length === 1 && !reservedFolders.has(sameName[0].id) ? sameName[0] : null;
            const target = known || (choices.folders?.[folder.id] === 'separate' ? null : suggestion);
            if (target) reservedFolders.add(target.id);
            folderMap.set(folder.id, target?.id || folder.id);
            folderRows.push({ incoming: folder, target, suggestion });
        }
        for (const score of incoming.scores) {
            const known = knownScore.get(score.id);
            const knownDifferent = !known && identities(score).some(id => scoreAliases.has(id));
            const candidates = known || knownDifferent ? [] : (scoreMetadata.get(metadataKey(score, folderMap.get(score.folderId) ?? null)) || [])
                .filter(local => !reservedScores.has(local.id) && local.copyId === score.copyId && this.sameScoreData(local.rawData, score.rawData));
            const choice = Object.prototype.hasOwnProperty.call(choices.scores || {}, score.id) ? choices.scores[score.id] : null;
            const target = known || (choice ? candidates.find(local => local.id === choice) : null);
            if (choice && !known && !target) throw new Error('A selected existing entry is unavailable or used twice. Review the matches again.');
            if (target) reservedScores.add(target.id);
            const replace = prepared.replacements?.get(score.id);
            if (replace && (replace.target!==target?.id || !this.sameScoreData(target.rawData,score.rawData)))
                throw Error('The selected song changed. Review the import again.');
            scoreRows.push({ incoming: score, target, candidates, changed: knownDifferent, replace });
        }
        return { folderRows, scoreRows,
            pdfsAdded: scoreRows.filter(row => row.incoming.pdf && (!row.target?.pdf || row.replace?.pdf)).length,
            added: scoreRows.filter(row => !row.target).length, skipped: scoreRows.filter(row => row.target).length,
            uncertain: scoreRows.filter(row => row.candidates.length).length,
            foldersAdded: folderRows.filter(row => !row.target).length, foldersReused: folderRows.filter(row => row.target).length };
    },

    async applyBackupMerge(prepared, choices = {}, openAfterImport = false) {
        const plan = this.planBackupMerge(prepared, choices);
        let failure, openId;
        try {
            await this.transaction(['folders', 'scores', 'pdfs', 'catalog'], 'readwrite', (stores, tx) => {
                const current = {}; let reads = 0;
                const commit = () => {
                    if (++reads !== 2) return;
                    try {
                        if (this.mergeSnapshotKey(current) !== prepared.snapshotKey) throw new Error('The library changed while the preview was open. Choose the backup again to refresh the preview.');
                        const folderIds = new Set(current.folders.map(item => item.id));
                        const scoreIds = new Set(current.scores.map(item => item.id));
                        const allocate = (wanted, used) => { let id = wanted; while (used.has(id)) id = makeLibraryId(); used.add(id); return id; };
                        const remember = (target, source, store, pdf) => {
                            const mergeIds = [...new Set([...(target.mergeIds || []), source.id, ...(source.mergeIds || [])])];
                            if (pdf || JSON.stringify(mergeIds) !== JSON.stringify(target.mergeIds || []))
                                store.put({ ...target, mergeIds, ...(pdf ? {pdf} : {}) });
                        };
                        const folderMap = new Map();
                        for (const row of plan.folderRows) {
                            if (row.target) {
                                folderMap.set(row.incoming.id, row.target.id);
                                remember(row.target, row.incoming, stores.folders);
                            } else {
                                const id = allocate(row.incoming.id, folderIds);
                                folderMap.set(row.incoming.id, id);
                                stores.folders.add({ ...row.incoming, id });
                            }
                        }
                        const needed = new Set(), retired = new Set();
                        for (const row of plan.scoreRows) {
                            const id = row.target?.id ?? allocate(row.incoming.id, scoreIds);
                            if (openAfterImport && plan.scoreRows.length===1) openId = id;
                            const pdf = (!row.target?.pdf || row.replace?.pdf) && row.incoming.pdf;
                            if (pdf) needed.add(pdf.hash);
                            if (row.replace) {
                                const mergeIds = [...new Set([...(row.target.mergeIds || []), row.incoming.id, ...row.incoming.mergeIds])];
                                this.writeScore(stores,{...row.target,mergeIds,title:row.incoming.title,updatedAt:Date.now(),...(pdf?{pdf}:{})});
                                if (pdf && row.target.pdf && pdf.hash!==row.target.pdf.hash) retired.add(row.target.pdf.hash);
                            } else if (row.target) remember(row.target, row.incoming, stores.scores, pdf);
                            else this.writeScore(stores, { ...row.incoming, id, folderId: folderMap.get(row.incoming.folderId) || null }, true);
                        }
                        for (const hash of retired) LibraryPDF.release(stores,hash);
                        for (const hash of needed) LibraryPDF.store(stores.pdfs, hash, prepared.incoming.pdfs.get(hash)).catch(error => {
                            failure = error;
                            try { tx.abort(); } catch { /* Request already aborted. */ }
                        });
                    } catch (error) { failure = error; tx.abort(); }
                };
                for (const key of ['folders', 'scores']) stores[key].getAll().onsuccess = event => { current[key] = event.target.result; commit(); };
            });
        } catch (error) { throw failure || error; }
        const result = { added: plan.added, skipped: plan.skipped, foldersAdded: plan.foldersAdded, foldersReused: plan.foldersReused };
        if (openId) result.openId = openId;
        if (prepared.practice) {
            try { result.practice = PracticeTransfer.merge(prepared.practice, true); }
            catch { result.practice = 'Library saved. Some practice data could not be restored.'; }
        }
        return result;
    },

    async importBackup(payload) {
        return this.applyBackupMerge(await this.prepareBackupMerge(payload));
    },

    demoPromise: null,
    async getDemoScores() {
        if (!this.demoPromise) {
            this.demoPromise = fetch(STARTER_LIBRARY_ASSET_PATH, { cache: 'no-cache' }).then(response => {
                if (!response.ok) throw new Error('Could not load demo scores.');
                return response.json();
            }).then(payload => payload.scores.map((score, index) => ({
                // Keep the original IDs even when a demo is retired or reordered.
                ...score, id: '__demo_' + (score.demoId ?? index), folderId: '__demos__', isDemo: true,
                rawData: deserializeScoreRawData(score.rawData)
            }))).catch(error => { this.demoPromise = null; throw error; });
        }
        return this.demoPromise;
    }

};


function getScoreLibraryFolderLabel(folderId, folders) {
    if (folderId === '__all__') return 'All Scores';
    if (folderId === '__demos__') return 'Demo Scores';
    if (folderId == null || folderId === '__unfiled__') return 'Unfiled';
    const folder = (folders || []).find(item => item.id === folderId);
    return folder?.name || 'Unknown Folder';
}


window.ScoreLibrary = ScoreLibrary;


