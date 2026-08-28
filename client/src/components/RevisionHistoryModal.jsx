import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { History, X, Clock, User, CheckCircle2 } from 'lucide-react';

export default function RevisionHistoryModal({ documentId, isOpen, onClose, onRestoreVersion }) {
  const [revisions, setRevisions] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (isOpen && documentId) {
      fetchRevisions();
    }
  }, [isOpen, documentId]);

  const fetchRevisions = async () => {
    setLoading(true);
    try {
      const res = await axios.get(`/api/documents/${documentId}/revisions`);
      setRevisions(res.data);
    } catch (err) {
      console.error('Error fetching revision history:', err);
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div class="fixed inset-0 z-50 flex justify-end bg-slate-950/60 backdrop-blur-xs">
      <div class="w-full max-w-md bg-slate-900 border-l border-slate-800 h-full flex flex-col shadow-2xl animate-in slide-in-from-right duration-200">
        {/* Header */}
        <div class="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
          <div class="flex items-center gap-2.5 text-indigo-400 font-semibold text-lg">
            <History class="w-5 h-5" />
            <span>Revision History</span>
          </div>
          <button
            onClick={onClose}
            class="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X class="w-5 h-5" />
          </button>
        </div>

        {/* Content list */}
        <div class="flex-1 overflow-y-auto p-6 space-y-4">
          {loading ? (
            <div class="flex flex-col items-center justify-center py-12 text-slate-400 gap-3">
              <div class="w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
              <p class="text-sm">Loading document history...</p>
            </div>
          ) : revisions.length === 0 ? (
            <div class="text-center py-12 text-slate-400">
              <Clock class="w-10 h-10 mx-auto mb-3 text-slate-600" />
              <p class="font-medium">No revision snapshots yet</p>
              <p class="text-xs text-slate-500 mt-1">Revisions are captured automatically as you edit.</p>
            </div>
          ) : (
            revisions.map((rev, idx) => (
              <div
                key={rev._id || idx}
                class="p-4 rounded-xl bg-slate-800/60 border border-slate-700/50 hover:border-indigo-500/50 transition-colors flex flex-col gap-2"
              >
                <div class="flex items-center justify-between">
                  <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-500/20 text-indigo-300">
                    Version v{rev.version}
                  </span>
                  <span class="text-xs text-slate-400 flex items-center gap-1">
                    <Clock class="w-3.5 h-3.5" />
                    {new Date(rev.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                  </span>
                </div>

                <div class="flex items-center gap-2 text-sm text-slate-300">
                  <User class="w-4 h-4 text-slate-400" />
                  <span>{rev.user?.name || 'Collaborator'}</span>
                </div>

                <div class="text-xs text-slate-400 italic">
                  {new Date(rev.createdAt).toLocaleDateString(undefined, {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
