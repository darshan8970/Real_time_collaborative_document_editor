const Delta = require('quill-delta');
const mongoose = require('mongoose');
const Document = require('../models/Document');
const Revision = require('../models/Revision');
const fileStore = require('../services/fileStore');

class OTEngine {
  constructor() {
    // Map of documentId -> { delta: Delta, version: number, history: Array<{ version: number, delta: Delta, user: object }> }
    this.documents = new Map();
    // Auto-save debounce timeouts
    this.saveTimers = new Map();
  }

  // Load document into OT engine memory cache if not already loaded
  async getOrLoadDocument(documentId) {
    if (this.documents.has(documentId)) {
      return this.documents.get(documentId);
    }

    let docRecord = null;
    try {
      if (mongoose.connection.readyState === 1) {
        docRecord = await Document.findOne({ documentId });
        if (!docRecord) {
          docRecord = new Document({
            documentId,
            title: 'Untitled Document',
            data: { ops: [{ insert: '\n' }] },
            version: 0,
          });
          await docRecord.save();
        }
      } else {
        docRecord = fileStore.getDocument(documentId);
      }
    } catch (err) {
      console.warn('MongoDB query warning in OT Engine (using persistent file store):', err.message);
      docRecord = fileStore.getDocument(documentId);
    }

    const docState = {
      delta: new Delta(docRecord?.data?.ops || [{ insert: '\n' }]),
      version: docRecord?.version || 0,
      history: [], // Store recent revision history for OT transformation
      title: docRecord?.title || 'Untitled Document',
    };

    this.documents.set(documentId, docState);
    if (!docRecord) {
      fileStore.updateDocumentContent(documentId, docState.delta.ops, docState.version, docState.title);
    }
    return docState;
  }

  /**
   * Transforms and applies an incoming client delta against server operations.
   * Implementation of Operational Transformation (OT).
   *
   * @param {string} documentId - Document ID
   * @param {object} incomingDeltaOps - Raw Delta ops sent by client
   * @param {number} clientVersion - Version number client base-edited on
   * @param {object} user - User object who made the edit
   * @returns {Promise<{ transformedDelta: Delta, newVersion: number, fullDelta: Delta }>}
   */
  async applyClientDelta(documentId, incomingDeltaOps, clientVersion, user) {
    const docState = await this.getOrLoadDocument(documentId);
    let incomingDelta = new Delta(incomingDeltaOps);

    // Operational Transformation:
    // If client version is behind current server version, transform incoming delta against missed server ops
    if (clientVersion < docState.version) {
      const missedOps = docState.history.filter((h) => h.version > clientVersion);
      for (const missed of missedOps) {
        // Transform incomingDelta against missed server operation
        // priority = false means server ops take priority in ties
        incomingDelta = missed.delta.transform(incomingDelta, false);
      }
    }

    // Apply transformed delta to server document state
    docState.delta = docState.delta.compose(incomingDelta);
    docState.version += 1;

    // Record in history buffer for concurrent client transformations
    const revisionRecord = {
      version: docState.version,
      delta: incomingDelta,
      user: user || { name: 'Anonymous' },
      timestamp: new Date(),
    };
    docState.history.push(revisionRecord);

    // Keep history buffer capped at last 100 deltas for memory management
    if (docState.history.length > 100) {
      docState.history.shift();
    }

    // Schedule background auto-save to MongoDB
    this.scheduleAutoSave(documentId, docState, user, incomingDelta);

    return {
      transformedDelta: incomingDelta,
      newVersion: docState.version,
      fullDelta: docState.delta,
    };
  }

  // Debounced auto-save to MongoDB
  scheduleAutoSave(documentId, docState, user, lastDelta) {
    if (this.saveTimers.has(documentId)) {
      clearTimeout(this.saveTimers.get(documentId));
    }

    const timer = setTimeout(async () => {
      try {
        // Always persist to disk fileStore so edits survive restarts even without MongoDB
        fileStore.updateDocumentContent(
          documentId,
          docState.delta.ops,
          docState.version,
          docState.title
        );
        fileStore.addRevision(documentId, {
          documentId,
          version: docState.version,
          delta: lastDelta.ops || lastDelta,
          user: user ? { id: user.id, name: user.name, email: user.email } : null,
          summary: `Edit by ${user?.name || 'Anonymous'}`,
          createdAt: new Date().toISOString(),
        });

        if (mongoose.connection.readyState === 1) {
          await Document.findOneAndUpdate(
            { documentId },
            {
              data: docState.delta,
              version: docState.version,
              updatedAt: new Date(),
            }
          );

          // Save a periodic revision record for timeline history
          const revision = new Revision({
            documentId,
            version: docState.version,
            delta: lastDelta,
            user: user ? { id: user.id, name: user.name, email: user.email } : null,
            summary: `Edit by ${user?.name || 'Anonymous'}`,
          });
          await revision.save();
        }
      } catch (err) {
        console.warn(`Auto-save warning for doc ${documentId}:`, err.message);
      } finally {
        this.saveTimers.delete(documentId);
      }
    }, 500); // 0.5-second auto-save debounce interval

    this.saveTimers.set(documentId, timer);
  }

  // Force immediate save
  async saveImmediately(documentId) {
    const docState = this.documents.get(documentId);
    if (docState) {
      fileStore.updateDocumentContent(
        documentId,
        docState.delta.ops,
        docState.version,
        docState.title
      );
      fileStore.saveNow();
      try {
        if (mongoose.connection.readyState === 1) {
          await Document.findOneAndUpdate(
            { documentId },
            {
              data: docState.delta,
              version: docState.version,
              updatedAt: new Date(),
            }
          );
        }
      } catch (err) {
        console.warn(`Immediate save warning for doc ${documentId}:`, err.message);
      }
    }
  }

  // Unload document when all clients leave room
  unloadDocument(documentId) {
    if (this.saveTimers.has(documentId)) {
      this.saveImmediately(documentId);
    }
  }
}

module.exports = new OTEngine();
