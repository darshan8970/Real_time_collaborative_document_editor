const express = require('express');
const { v4: uuidv4 } = require('uuid');
const mongoose = require('mongoose');
const Document = require('../models/Document');
const Revision = require('../models/Revision');
const { authMiddleware } = require('../middleware/auth');
const fileStore = require('../services/fileStore');

const router = express.Router();

// Get list of documents for logged in user
router.get('/', authMiddleware, async (req, res) => {
  try {
    if (mongoose.connection.readyState === 1) {
      const documents = await Document.find({
        $or: [
          { owner: req.user.id },
          { collaborators: req.user.id },
          { isPublic: true },
        ],
      })
        .populate('owner', 'name email avatarColor')
        .sort({ updatedAt: -1 });

      return res.json(documents);
    }
  } catch (error) {
    console.warn('MongoDB query warning (using in-memory fallback):', error.message);
  }

  return res.json(fileStore.getAllDocuments());
});

// Create new document
router.post('/', authMiddleware, async (req, res) => {
  try {
    const { title } = req.body || {};
    const documentId = uuidv4();
    const userId = req.user?.id || req.user?._id || 'anon_user';

    const newDocObj = {
      documentId,
      title: title || 'Untitled Document',
      owner: {
        _id: userId,
        name: req.user?.name || 'Anonymous User',
        email: req.user?.email || '',
        avatarColor: req.user?.avatarColor || '#60A5FA',
      },
      collaborators: [userId],
      data: { ops: [{ insert: 'Welcome to your collaborative document!\n' }] },
      version: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    try {
      if (mongoose.connection.readyState === 1) {
        const document = new Document({
          documentId,
          title: newDocObj.title,
          owner: userId,
          collaborators: [userId],
          data: newDocObj.data,
        });

        await document.save();
        const populated = await Document.findById(document._id).populate('owner', 'name email avatarColor');
        const docObject = populated ? populated.toObject() : newDocObj;
        fileStore.setDocument(documentId, docObject);
        return res.status(201).json(docObject);
      }
    } catch (error) {
      console.warn('MongoDB save warning (using persistent file store):', error.message);
    }

    fileStore.setDocument(documentId, newDocObj);
    fileStore.saveNow();
    return res.status(201).json(newDocObj);
  } catch (fatalErr) {
    console.error('Fatal document creation error:', fatalErr);
    return res.status(500).json({ message: 'Internal server error while creating document' });
  }
});

// Get single document by documentId UUID
router.get('/:id', authMiddleware, async (req, res) => {
  const docId = req.params.id;

  try {
    if (mongoose.connection.readyState === 1) {
      let document = await Document.findOne({ documentId: docId }).populate(
        'owner',
        'name email avatarColor'
      );

      if (!document) {
        document = new Document({
          documentId: docId,
          title: 'Untitled Shared Document',
          owner: req.user.id,
          collaborators: [req.user.id],
          data: { ops: [{ insert: '\n' }] },
        });
        await document.save();
        document = await Document.findById(document._id).populate('owner', 'name email avatarColor');
      }

      const docObject = document.toObject();
      fileStore.setDocument(docId, docObject);
      return res.json(docObject);
    }
  } catch (error) {
    console.warn('MongoDB fetch warning (using persistent file store):', error.message);
  }

  let document = fileStore.getDocument(docId);
  if (!document) {
    document = {
      documentId: docId,
      title: 'Untitled Shared Document',
      owner: {
        _id: req.user.id,
        name: req.user.name,
        email: req.user.email,
        avatarColor: req.user.avatarColor,
      },
      collaborators: [req.user.id],
      data: { ops: [{ insert: '\n' }] },
      version: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    fileStore.setDocument(docId, document);
  }
  return res.json(document);
});

// Update document title or settings
router.put('/:id', authMiddleware, async (req, res) => {
  const { title, isPublic } = req.body;
  const docId = req.params.id;

  try {
    if (mongoose.connection.readyState === 1) {
      const document = await Document.findOneAndUpdate(
        { documentId: docId },
        { $set: { title, isPublic, updatedAt: new Date() } },
        { new: true }
      ).populate('owner', 'name email avatarColor');

      if (document) {
        const docObject = document.toObject();
        fileStore.setDocument(docId, docObject);
        return res.json(docObject);
      }
    }
  } catch (error) {
    console.warn('MongoDB update warning (using persistent file store):', error.message);
  }

  const document = fileStore.getDocument(docId);
  if (!document) return res.status(404).json({ message: 'Document not found' });
  if (title !== undefined) document.title = title;
  if (isPublic !== undefined) document.isPublic = isPublic;
  document.updatedAt = new Date().toISOString();
  fileStore.setDocument(docId, document);
  return res.json(document);
});

// Delete document
router.delete('/:id', authMiddleware, async (req, res) => {
  const docId = req.params.id;

  try {
    if (mongoose.connection.readyState === 1) {
      await Document.findOneAndDelete({ documentId: docId });
      await Revision.deleteMany({ documentId: docId });
    }
  } catch (error) {
    console.warn('MongoDB delete warning:', error.message);
  }

  fileStore.deleteDocument(docId);
  return res.json({ message: 'Document deleted successfully' });
});

// Get document revision history timeline
router.get('/:id/revisions', authMiddleware, async (req, res) => {
  const docId = req.params.id;

  try {
    if (mongoose.connection.readyState === 1) {
      const revisions = await Revision.find({ documentId: docId })
        .sort({ createdAt: -1 })
        .limit(30);
      return res.json(revisions);
    }
  } catch (error) {
    console.warn('MongoDB revision query warning:', error.message);
  }

  const revs = fileStore.getRevisions(docId);
  return res.json(revs.slice().reverse());
});

module.exports = router;
