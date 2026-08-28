const mongoose = require('mongoose');

const revisionSchema = new mongoose.Schema(
  {
    documentId: {
      type: String,
      required: true,
      index: true,
    },
    version: {
      type: Number,
      required: true,
    },
    delta: {
      type: Object,
      required: true,
    },
    user: {
      id: String,
      name: String,
      email: String,
    },
    summary: {
      type: String,
      default: 'Auto-save delta',
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Revision', revisionSchema);
