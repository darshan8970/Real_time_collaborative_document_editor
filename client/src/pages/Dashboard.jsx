import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import axios from 'axios';
import Navbar from '../components/Navbar';
import { parseImportedFile, ACCEPTED_IMPORT_EXTENSIONS } from '../utils/fileImport';
import {
  Plus,
  Upload,
  Search,
  FileText,
  Trash2,
  Share2,
  Clock,
  Sparkles,
  Mic,
  Zap,
  ArrowUpRight,
} from 'lucide-react';

export default function Dashboard() {
  const [documents, setDocuments] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [importing, setImporting] = useState(false);
  const [copySuccess, setCopySuccess] = useState('');
  const importInputRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    fetchDocuments();
  }, []);

  const fetchDocuments = async () => {
    try {
      const res = await axios.get('/api/documents');
      setDocuments(res.data);
    } catch (err) {
      console.error('Error fetching documents:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateDocument = async () => {
    setCreating(true);
    try {
      const res = await axios.post('/api/documents', {
        title: 'Untitled Document',
      });
      if (res.data && res.data.documentId) {
        navigate(`/documents/${res.data.documentId}`);
      } else {
        throw new Error('Invalid document response from server');
      }
    } catch (err) {
      console.error('Error creating document:', err);
      const msg = err.response?.data?.message || err.message || 'Failed to create new document';
      alert(`Could not create document: ${msg}`);
    } finally {
      setCreating(false);
    }
  };

  const handleImportFromLocal = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setImporting(true);
    try {
      const parsed = await parseImportedFile(file);
      const res = await axios.post('/api/documents', {
        title: parsed.title || 'Imported Document',
      });
      if (res.data && res.data.documentId) {
        if (!window.__syncDocsPendingImport) {
          window.__syncDocsPendingImport = {};
        }
        window.__syncDocsPendingImport[res.data.documentId] = parsed;
        navigate(`/documents/${res.data.documentId}`);
      } else {
        throw new Error('Invalid document response from server');
      }
    } catch (err) {
      console.error('Error importing local file:', err);
      alert(err.message || 'Could not import the selected file.');
    } finally {
      setImporting(false);
    }
  };

  const handleDeleteDocument = async (e, docId) => {
    e.stopPropagation();
    e.preventDefault();
    if (!window.confirm('Are you sure you want to delete this document?')) return;

    try {
      await axios.delete(`/api/documents/${docId}`);
      setDocuments(documents.filter((d) => d.documentId !== docId));
    } catch (err) {
      console.error('Error deleting document:', err);
    }
  };

  const handleShareLink = (e, docId) => {
    e.stopPropagation();
    e.preventDefault();
    const shareUrl = `${window.location.origin}/documents/${docId}`;
    navigator.clipboard.writeText(shareUrl);
    setCopySuccess(docId);
    setTimeout(() => setCopySuccess(''), 2500);
  };

  const filteredDocs = documents.filter((doc) =>
    doc.title.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="min-h-screen aurora-bg flex flex-col">
      {/* Ambient Aurora Orbs */}
      <div className="aurora-orb aurora-orb-1" />
      <div className="aurora-orb aurora-orb-2" />
      <div className="aurora-orb aurora-orb-3" />

      <Navbar />

      <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-10">
        {/* Hero Header Action Bar */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5 mb-8 animate-fade-up">
          <div>
            <h1 className="text-4xl font-extrabold tracking-tight bg-gradient-to-r from-white via-indigo-200 to-violet-300 bg-clip-text text-transparent animate-gradient-text">
              Your Workspace
            </h1>
            <p className="text-slate-400 text-sm mt-1.5">
              Collaborate in real time with Operational Transformation, AI Writing & Multi-Language Voice Dictation
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={handleCreateDocument}
              disabled={creating}
              className="btn-3d flex items-center gap-2.5 px-6 py-3.5 bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 text-white font-semibold rounded-2xl shadow-xl shadow-indigo-600/35 border border-indigo-400/30 cursor-pointer disabled:opacity-50"
            >
              {creating ? (
                <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                <>
                  <Plus className="w-5 h-5" />
                  <span>New Document</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* 3D Glass Quick-Stats Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8 perspective-stage">
          <div className="card-3d rounded-2xl p-4 flex items-center gap-3.5 animate-fade-up" style={{ animationDelay: '0.05s' }}>
            <div className="p-3 rounded-xl bg-indigo-500/15 text-indigo-300 border border-indigo-400/20 animate-float-slow">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <div className="text-2xl font-bold text-white leading-none">{documents.length}</div>
              <div className="text-xs text-slate-400 mt-1">Total Documents</div>
            </div>
          </div>

          <div className="card-3d rounded-2xl p-4 flex items-center gap-3.5 animate-fade-up" style={{ animationDelay: '0.12s' }}>
            <div className="p-3 rounded-xl bg-emerald-500/15 text-emerald-300 border border-emerald-400/20 animate-float-slow" style={{ animationDelay: '0.4s' }}>
              <Zap className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-bold text-white flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                Live OT Sync Active
              </div>
              <div className="text-xs text-slate-400 mt-1">Zero-conflict real-time editing</div>
            </div>
          </div>

          <div className="card-3d rounded-2xl p-4 flex items-center gap-3.5 animate-fade-up" style={{ animationDelay: '0.19s' }}>
            <div className="p-3 rounded-xl bg-rose-500/15 text-rose-300 border border-rose-400/20 animate-float-slow" style={{ animationDelay: '0.8s' }}>
              <div className="flex items-center gap-1">
                <Sparkles className="w-4 h-4 text-amber-300" />
                <Mic className="w-4 h-4 text-rose-400" />
              </div>
            </div>
            <div>
              <div className="text-sm font-bold text-white">AI & 12 Voice Languages</div>
              <div className="text-xs text-slate-400 mt-1">Kannada, Hindi, English, Tamil & more</div>
            </div>
          </div>
        </div>

        {/* Search Bar */}
        <div className="relative mb-8 max-w-md animate-fade-up" style={{ animationDelay: '0.22s' }}>
          <Search className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search documents by title..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-11 pr-4 py-3 glass-panel rounded-2xl text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500/60 focus:ring-2 focus:ring-indigo-500/20 transition-all text-sm"
          />
        </div>

        {/* Document Grid */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-48 rounded-2xl glass-panel animate-pulse" />
            ))}
          </div>
        ) : filteredDocs.length === 0 ? (
          <div className="glass-panel flex flex-col items-center justify-center py-20 rounded-3xl text-center animate-fade-up border-dashed">
            <div className="p-5 rounded-2xl bg-indigo-500/10 text-indigo-400 mb-5 border border-indigo-400/20 animate-float-slow">
              <FileText className="w-10 h-10" />
            </div>
            <h3 className="text-xl font-bold text-slate-100">No documents found</h3>
            <p className="text-sm text-slate-400 max-w-sm mt-1.5 mb-6">
              {search
                ? 'Try adjusting your search query.'
                : 'Get started by creating your first real-time collaborative document.'}
            </p>
            {!search && (
              <button
                onClick={handleCreateDocument}
                className="btn-3d px-5 py-2.5 bg-gradient-to-r from-indigo-600 to-violet-600 text-white font-semibold rounded-xl text-sm shadow-lg shadow-indigo-600/30 cursor-pointer"
              >
                Create Document Now
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 perspective-stage">
            {filteredDocs.map((doc, idx) => (
              <Link
                key={doc.documentId}
                to={`/documents/${doc.documentId}`}
                style={{ animationDelay: `${Math.min(idx * 0.06, 0.45)}s` }}
                className="card-3d group rounded-2xl p-6 flex flex-col justify-between animate-fade-up"
              >
                <div>
                  {/* Card top */}
                  <div className="flex items-center justify-between gap-3 mb-5">
                    <div className="p-3 rounded-xl bg-gradient-to-br from-indigo-500/20 to-violet-500/20 border border-indigo-400/25 text-indigo-300 group-hover:scale-110 group-hover:rotate-3 transition-transform duration-300 shadow-lg shadow-indigo-900/30">
                      <FileText className="w-6 h-6" />
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={(e) => handleShareLink(e, doc.documentId)}
                        className="p-2 rounded-lg text-slate-400 hover:text-indigo-300 hover:bg-slate-800/80 transition-colors cursor-pointer"
                        title="Copy share link"
                      >
                        <Share2 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={(e) => handleDeleteDocument(e, doc.documentId)}
                        className="p-2 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-800/80 transition-colors cursor-pointer"
                        title="Delete document"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-lg font-bold text-white group-hover:text-indigo-300 transition-colors line-clamp-1">
                      {doc.title || 'Untitled Document'}
                    </h2>
                    <ArrowUpRight className="w-4 h-4 text-slate-500 group-hover:text-indigo-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all shrink-0" />
                  </div>

                  <p className="text-xs text-slate-400 mt-1.5 line-clamp-1 font-mono">
                    ID: {doc.documentId}
                  </p>
                </div>

                {/* Card footer */}
                <div className="mt-6 pt-4 border-t border-slate-700/50 flex items-center justify-between text-xs text-slate-400">
                  <div className="flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-indigo-400" />
                    <span>{new Date(doc.updatedAt || doc.createdAt).toLocaleDateString()}</span>
                  </div>

                  {copySuccess === doc.documentId ? (
                    <span className="text-emerald-400 font-semibold">Link Copied!</span>
                  ) : (
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-300 border border-indigo-400/20">
                      Open
                    </span>
                  )}
                </div>
              </Link>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
