import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import axios from 'axios';
import Navbar from '../components/Navbar';
import { Plus, Search, FileText, Trash2, Share2, Clock, Users, Globe, ExternalLink } from 'lucide-react';

export default function Dashboard() {
  const [documents, setDocuments] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [copySuccess, setCopySuccess] = useState('');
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
      navigate(`/documents/${res.data.documentId}`);
    } catch (err) {
      console.error('Error creating document:', err);
      alert('Failed to create new document');
    } finally {
      setCreating(false);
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
    <div class="min-h-screen bg-slate-950 flex flex-col">
      <Navbar />

      <main class="flex-1 max-w-7xl w-full mx-auto px-6 py-10">
        {/* Banner Action Bar */}
        <div class="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-8">
          <div>
            <h1 class="text-3xl font-extrabold text-white tracking-tight">Your Documents</h1>
            <p class="text-slate-400 text-sm mt-1">
              Create, manage, and collaborate on shared rich-text documents
            </p>
          </div>

          <button
            onClick={handleCreateDocument}
            disabled={creating}
            class="flex items-center gap-2.5 px-5 py-3 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white font-semibold rounded-xl shadow-lg shadow-indigo-600/30 transition-all cursor-pointer disabled:opacity-50"
          >
            {creating ? (
              <div class="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
            ) : (
              <>
                <Plus class="w-5 h-5" />
                <span>New Document</span>
              </>
            )}
          </button>
        </div>

        {/* Search Bar */}
        <div class="relative mb-8 max-w-md">
          <Search class="w-5 h-5 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            placeholder="Search documents by title..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            class="w-full pl-11 pr-4 py-3 bg-slate-900/80 border border-slate-800 rounded-xl text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition-all text-sm"
          />
        </div>

        {/* Document Grid */}
        {loading ? (
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((n) => (
              <div key={n} class="h-48 rounded-2xl bg-slate-900/60 border border-slate-800 animate-pulse"></div>
            ))}
          </div>
        ) : filteredDocs.length === 0 ? (
          <div class="flex flex-col items-center justify-center py-20 bg-slate-900/40 border border-dashed border-slate-800 rounded-2xl text-center">
            <div class="p-4 rounded-full bg-slate-800/80 text-slate-500 mb-4">
              <FileText class="w-10 h-10" />
            </div>
            <h3 class="text-lg font-semibold text-slate-200">No documents found</h3>
            <p class="text-sm text-slate-400 max-w-sm mt-1 mb-6">
              {search ? 'Try adjusting your search query.' : 'Get started by creating your first real-time collaborative document.'}
            </p>
            {!search && (
              <button
                onClick={handleCreateDocument}
                class="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-medium rounded-xl text-sm transition-colors"
              >
                Create Document Now
              </button>
            )}
          </div>
        ) : (
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredDocs.map((doc) => (
              <Link
                key={doc.documentId}
                to={`/documents/${doc.documentId}`}
                class="group relative bg-slate-900/80 hover:bg-slate-900 border border-slate-800 hover:border-indigo-500/50 rounded-2xl p-6 transition-all duration-200 flex flex-col justify-between shadow-lg hover:shadow-xl hover:shadow-indigo-500/10"
              >
                <div>
                  {/* Card top */}
                  <div class="flex items-center justify-between gap-3 mb-4">
                    <div class="p-3 rounded-xl bg-indigo-500/10 text-indigo-400 group-hover:scale-110 transition-transform">
                      <FileText class="w-6 h-6" />
                    </div>
                    <div class="flex items-center gap-1.5">
                      <button
                        onClick={(e) => handleShareLink(e, doc.documentId)}
                        class="p-2 rounded-lg text-slate-400 hover:text-indigo-400 hover:bg-slate-800 transition-colors"
                        title="Copy share link"
                      >
                        <Share2 class="w-4 h-4" />
                      </button>
                      <button
                        onClick={(e) => handleDeleteDocument(e, doc.documentId)}
                        class="p-2 rounded-lg text-slate-400 hover:text-red-400 hover:bg-slate-800 transition-colors"
                        title="Delete document"
                      >
                        <Trash2 class="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <h2 class="text-lg font-semibold text-white group-hover:text-indigo-400 transition-colors line-clamp-1">
                    {doc.title || 'Untitled Document'}
                  </h2>

                  <p class="text-xs text-slate-400 mt-1 line-clamp-2">
                    Room UUID: {doc.documentId}
                  </p>
                </div>

                {/* Card footer */}
                <div class="mt-6 pt-4 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
                  <div class="flex items-center gap-1.5">
                    <Clock class="w-3.5 h-3.5" />
                    <span>{new Date(doc.updatedAt || doc.createdAt).toLocaleDateString()}</span>
                  </div>

                  {copySuccess === doc.documentId && (
                    <span class="text-emerald-400 font-medium">Link Copied!</span>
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
