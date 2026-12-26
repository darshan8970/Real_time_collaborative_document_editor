const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '../data');
const STORE_FILE = path.join(DATA_DIR, 'store.json');

class FileStore {
  constructor() {
    this.users = new Map(); // normalizedEmail -> user object
    this.documents = new Map(); // documentId -> doc object
    this.revisions = new Map(); // documentId -> Array<revision>
    this.saveTimer = null;
    this.ensureDir();
    this.load();
  }

  ensureDir() {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
    } catch (err) {
      console.warn('FileStore mkdir warning:', err.message);
    }
  }

  load() {
    try {
      if (!fs.existsSync(STORE_FILE)) {
        return;
      }
      const raw = fs.readFileSync(STORE_FILE, 'utf8');
      if (!raw.trim()) return;
      const parsed = JSON.parse(raw);

      if (parsed.users && typeof parsed.users === 'object') {
        Object.entries(parsed.users).forEach(([email, user]) => {
          this.users.set(email, user);
        });
      }

      if (parsed.documents && typeof parsed.documents === 'object') {
        Object.entries(parsed.documents).forEach(([docId, doc]) => {
          this.documents.set(docId, doc);
        });
      }

      if (parsed.revisions && typeof parsed.revisions === 'object') {
        Object.entries(parsed.revisions).forEach(([docId, revs]) => {
          if (Array.isArray(revs)) {
            this.revisions.set(docId, revs);
          }
        });
      }

      console.log(
        `FileStore loaded: ${this.users.size} user(s), ${this.documents.size} document(s).`
      );
    } catch (err) {
      console.warn('FileStore load warning:', err.message);
    }
  }

  scheduleSave() {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
    }
    this.saveTimer = setTimeout(() => {
      this.saveNow();
      this.saveTimer = null;
    }, 200);
  }

  saveNow() {
    try {
      this.ensureDir();
      const payload = {
        users: Object.fromEntries(this.users.entries()),
        documents: Object.fromEntries(this.documents.entries()),
        revisions: Object.fromEntries(this.revisions.entries()),
        updatedAt: new Date().toISOString(),
      };
      const tmpFile = `${STORE_FILE}.tmp`;
      fs.writeFileSync(tmpFile, JSON.stringify(payload, null, 2), 'utf8');
      fs.renameSync(tmpFile, STORE_FILE);
    } catch (err) {
      console.warn('FileStore save warning:', err.message);
    }
  }

  // ---- Users ----
  getUserByEmail(email) {
    return this.users.get(email.toLowerCase().trim()) || null;
  }

  setUser(email, user) {
    this.users.set(email.toLowerCase().trim(), user);
    this.scheduleSave();
  }

  // ---- Documents ----
  getAllDocuments() {
    return Array.from(this.documents.values()).sort(
      (a, b) => new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt)
    );
  }

  getDocument(documentId) {
    return this.documents.get(documentId) || null;
  }

  setDocument(documentId, doc) {
    this.documents.set(documentId, doc);
    this.scheduleSave();
  }

  updateDocumentContent(documentId, deltaOps, version, title) {
    const existing = this.documents.get(documentId);
    const now = new Date().toISOString();
    const ops = Array.isArray(deltaOps) ? deltaOps : deltaOps?.ops || [{ insert: '\n' }];
    if (existing) {
      existing.data = { ops };
      existing.version = version;
      if (title !== undefined) existing.title = title;
      existing.updatedAt = now;
      this.documents.set(documentId, existing);
    } else {
      this.documents.set(documentId, {
        documentId,
        title: title || 'Untitled Document',
        owner: null,
        collaborators: [],
        data: { ops },
        version,
        createdAt: now,
        updatedAt: now,
      });
    }
    this.scheduleSave();
  }

  deleteDocument(documentId) {
    this.documents.delete(documentId);
    this.revisions.delete(documentId);
    this.scheduleSave();
  }

  // ---- Revisions ----
  getRevisions(documentId) {
    return this.revisions.get(documentId) || [];
  }

  addRevision(documentId, revision) {
    const list = this.revisions.get(documentId) || [];
    list.push(revision);
    if (list.length > 50) {
      list.shift();
    }
    this.revisions.set(documentId, list);
    this.scheduleSave();
  }
}

module.exports = new FileStore();
