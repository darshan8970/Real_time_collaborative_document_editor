import React, { useEffect, useState, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { io } from 'socket.io-client';
import Quill from 'quill';
import QuillCursors from 'quill-cursors';
import 'quill/dist/quill.snow.css';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import RevisionHistoryModal from '../components/RevisionHistoryModal';
import {
  ArrowLeft,
  Share2,
  Download,
  History,
  Cloud,
  CloudOff,
  RefreshCw,
  Users,
  Check,
  FileCode,
  FileText,
} from 'lucide-react';

// Register QuillCursors module with Quill
Quill.register('modules/cursors', QuillCursors);

export default function EditorPage() {
  const { id: documentId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [title, setTitle] = useState('Untitled Document');
  const [saveStatus, setSaveStatus] = useState('Saved to Cloud'); // 'Connected' | 'Saving...' | 'Saved to Cloud' | 'Syncing'
  const [collaborators, setCollaborators] = useState([]);
  const [showShareModal, setShowShareModal] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isRevisionOpen, setIsRevisionOpen] = useState(false);

  const Delta = Quill.import('delta');

  const socketRef = useRef(null);
  const quillRef = useRef(null);
  const editorContainerRef = useRef(null);
  const cursorsModuleRef = useRef(null);
  const versionRef = useRef(0);
  
  // Jupiter OT client state machine:
  // inflightDeltaRef: operations sent to server, waiting for 'change-ack'
  // bufferDeltaRef: local operations typed while waiting for inflightDeltaRef to be acknowledged
  const inflightDeltaRef = useRef(null);
  const bufferDeltaRef = useRef(null);

  useEffect(() => {
    if (!documentId) return;

    // Connect Socket.IO client (uses custom backend URL in decoupled setups, or current host in unified deployments)
    const serverUrl = import.meta.env.VITE_SERVER_URL || window.location.origin;
    const socket = io(serverUrl, {
      transports: ['websocket', 'polling'],
      withCredentials: true,
    });
    socketRef.current = socket;

    // Initialize Quill editor instance safely (prevent duplicate toolbar on React StrictMode re-mount)
    if (editorContainerRef.current && !quillRef.current) {
      // Remove any existing toolbar elements previously created
      const parent = editorContainerRef.current.parentElement;
      if (parent) {
        const existingToolbars = parent.querySelectorAll('.ql-toolbar');
        existingToolbars.forEach((tb) => tb.remove());
      }
      editorContainerRef.current.innerHTML = '';

      const quill = new Quill(editorContainerRef.current, {
        theme: 'snow',
        placeholder: 'Start typing your collaborative document here...',
        modules: {
          cursors: {
            transformOnTextChange: true,
          },
          toolbar: [
            [{ header: [1, 2, 3, 4, false] }],
            ['bold', 'italic', 'underline', 'strike'],
            [{ color: [] }, { background: [] }],
            [{ list: 'ordered' }, { list: 'bullet' }],
            ['blockquote', 'code-block'],
            [{ align: [] }],
            ['link', 'clean'],
          ],
        },
      });

      quillRef.current = quill;
      cursorsModuleRef.current = quill.getModule('cursors');

      // Listen for text changes made by the user locally
      quill.on('text-change', (delta, oldDelta, source) => {
        if (source !== 'user') return;

        setSaveStatus('Saving...');

        const localDelta = new Delta(delta.ops);

        if (inflightDeltaRef.current === null) {
          // No edit currently in-flight to server -> send immediately
          inflightDeltaRef.current = localDelta;
          socket.emit('send-changes', {
            documentId,
            delta: localDelta.ops,
            version: versionRef.current,
          });
        } else {
          // An operation is already in-flight. Buffer subsequent edits without sending stale versions
          if (bufferDeltaRef.current === null) {
            bufferDeltaRef.current = localDelta;
          } else {
            bufferDeltaRef.current = bufferDeltaRef.current.compose(localDelta);
          }
        }

        // Broadcast updated cursor position while typing
        const sel = quill.getSelection();
        if (sel) {
          socket.emit('cursor-move', {
            documentId,
            range: sel,
            user,
          });
        }
      });

      // Listen for cursor movement by user locally
      quill.on('selection-change', (range, oldRange, source) => {
        if (range) {
          socket.emit('cursor-move', {
            documentId,
            range,
            user,
          });
        }
      });
    }

    // Socket Event: Join Document
    socket.emit('join-document', { documentId, user });

    // Socket Event: Load Initial Document state
    socket.on('load-document', ({ delta, version, title: docTitle }) => {
      versionRef.current = version;
      inflightDeltaRef.current = null;
      bufferDeltaRef.current = null;
      if (docTitle) setTitle(docTitle);
      if (quillRef.current && delta) {
        quillRef.current.setContents(delta, 'silent');
        quillRef.current.enable();
      }
      setSaveStatus('Saved to Cloud');
    });

    // Socket Event: Server OT Acknowledge for local edit
    socket.on('change-ack', ({ newVersion }) => {
      versionRef.current = newVersion;
      inflightDeltaRef.current = null;

      // If edits occurred while waiting for ack, dispatch the combined buffer immediately
      if (bufferDeltaRef.current !== null) {
        inflightDeltaRef.current = bufferDeltaRef.current;
        bufferDeltaRef.current = null;
        socket.emit('send-changes', {
          documentId,
          delta: inflightDeltaRef.current.ops,
          version: versionRef.current,
        });
      } else {
        setSaveStatus('Saved to Cloud');
      }
    });

    // Socket Event: Receive transformed deltas from collaborators
    socket.on('receive-changes', ({ delta, version, user: senderUser }) => {
      if (!quillRef.current || !delta) return;

      let remoteDelta = new Delta(delta);

      // Operational Transformation against unacknowledged in-flight edits
      if (inflightDeltaRef.current !== null) {
        const transformedRemote = inflightDeltaRef.current.transform(remoteDelta, false);
        const transformedInflight = remoteDelta.transform(inflightDeltaRef.current, true);
        remoteDelta = transformedRemote;
        inflightDeltaRef.current = transformedInflight;
      }

      // Operational Transformation against buffered pending local edits
      if (bufferDeltaRef.current !== null) {
        const transformedRemote = bufferDeltaRef.current.transform(remoteDelta, false);
        const transformedBuffer = remoteDelta.transform(bufferDeltaRef.current, true);
        remoteDelta = transformedRemote;
        bufferDeltaRef.current = transformedBuffer;
      }

      versionRef.current = version;

      // Retain correct cursor position when applying remote edits to local editor
      const currentSelection = quillRef.current.getSelection();
      if (currentSelection) {
        const newIndex = remoteDelta.transformPosition(currentSelection.index);
        quillRef.current.updateContents(remoteDelta, 'silent');
        quillRef.current.setSelection(newIndex, currentSelection.length, 'silent');
      } else {
        quillRef.current.updateContents(remoteDelta, 'silent');
      }

      if (inflightDeltaRef.current === null && bufferDeltaRef.current === null) {
        setSaveStatus('Saved to Cloud');
      }
    });

    // Socket Event: Presence Update (Active collaborators list)
    socket.on('presence-update', (userList) => {
      setCollaborators(userList);
    });

    // Socket Event: Live Cursor position updates from collaborators
    socket.on('cursor-update', ({ socketId, user: cursorUser, range }) => {
      if (!quillRef.current || !editorContainerRef.current || !socketId || !range) return;

      try {
        const bounds = quillRef.current.getBounds(range.index, range.length || 0);
        if (!bounds) return;

        const userName = cursorUser?.name || 'Collaborator';
        const containerEl = editorContainerRef.current;
        let cursorEl = document.getElementById(`custom-cursor-${socketId}`);

        if (!cursorEl) {
          cursorEl = document.createElement('div');
          cursorEl.id = `custom-cursor-${socketId}`;
          cursorEl.className = 'custom-cursor-overlay';

          const caret = document.createElement('div');
          caret.className = 'custom-cursor-caret';
          caret.style.backgroundColor = cursorUser?.avatarColor || '#60A5FA';
          caret.style.height = `${bounds.height || 22}px`;

          const flag = document.createElement('div');
          flag.className = 'custom-cursor-flag';
          flag.style.backgroundColor = cursorUser?.avatarColor || '#60A5FA';
          flag.innerText = userName;

          cursorEl.appendChild(caret);
          cursorEl.appendChild(flag);

          containerEl.appendChild(cursorEl);
        } else {
          const caret = cursorEl.querySelector('.custom-cursor-caret');
          if (caret) caret.style.height = `${bounds.height || 22}px`;
        }

        // Exact 1:1 pixel alignment on text caret (bounds includes editor padding)
        cursorEl.style.left = `${bounds.left}px`;
        cursorEl.style.top = `${bounds.top}px`;
      } catch (err) {
        console.warn('Error updating live cursor overlay:', err);
      }
    });

    // Socket Event: User disconnect cleanup cursor
    socket.on('user-left', ({ socketId }) => {
      const cursorEl = document.getElementById(`custom-cursor-${socketId}`);
      if (cursorEl) {
        cursorEl.remove();
      }
    });

    socket.on('title-changed', ({ title: newTitle }) => {
      setTitle(newTitle);
    });

    return () => {
      socket.disconnect();
      if (editorContainerRef.current) {
        const parent = editorContainerRef.current.parentElement;
        if (parent) {
          const existingToolbars = parent.querySelectorAll('.ql-toolbar');
          existingToolbars.forEach((tb) => tb.remove());
        }
        editorContainerRef.current.innerHTML = '';
      }
      quillRef.current = null;
    };
  }, [documentId]);

  // Update title handler
  const handleTitleChange = (e) => {
    const newTitle = e.target.value;
    setTitle(newTitle);
    if (socketRef.current) {
      socketRef.current.emit('title-update', { documentId, title: newTitle });
    }
    axios.put(`/api/documents/${documentId}`, { title: newTitle }).catch((err) => {
      console.error('Title save error:', err);
    });
  };

  // Share modal copy link
  const handleCopyLink = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Export Document functions
  const exportAsTxt = () => {
    if (!quillRef.current) return;
    const text = quillRef.current.getText();
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${title || 'document'}.txt`;
    link.click();
  };

  const exportAsHtml = () => {
    if (!quillRef.current) return;
    const html = quillRef.current.root.innerHTML;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${title || 'document'}.html`;
    link.click();
  };

  return (
    <div class="min-h-screen bg-slate-950 flex flex-col">
      {/* Top Header Controls Bar */}
      <header class="bg-slate-900/90 border-b border-slate-800 sticky top-0 z-30 px-6 py-3">
        <div class="max-w-7xl mx-auto flex items-center justify-between gap-4">
          {/* Left section: Back + Title input */}
          <div class="flex items-center gap-3">
            <button
              onClick={() => navigate('/dashboard')}
              class="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              title="Back to Dashboard"
            >
              <ArrowLeft class="w-5 h-5" />
            </button>

            <div>
              <input
                type="text"
                value={title}
                onChange={handleTitleChange}
                placeholder="Untitled Document"
                class="bg-transparent font-bold text-lg text-white focus:outline-none focus:bg-slate-800/60 px-2 py-1 rounded-lg border border-transparent hover:border-slate-700 transition-all w-64 sm:w-80"
              />
              <div class="flex items-center gap-2 px-2 text-xs text-slate-400">
                <span class="flex items-center gap-1 text-emerald-400">
                  <Cloud class="w-3.5 h-3.5" />
                  {saveStatus}
                </span>
                <span>•</span>
                <span>v{versionRef.current}</span>
              </div>
            </div>
          </div>

          {/* Right section: Active Collaborator Avatars & Controls */}
          <div class="flex items-center gap-3">
            {/* Collaborator Avatars list */}
            <div class="hidden sm:flex items-center -space-x-2 mr-2">
              {collaborators.map((c, i) => (
                <div
                  key={c.socketId || i}
                  class="relative group"
                  title={c.user?.name || 'Collaborator'}
                >
                  <div
                    class="w-8 h-8 rounded-full border-2 border-slate-900 flex items-center justify-center font-bold text-xs text-white uppercase shadow-md"
                    style={{ backgroundColor: c.user?.avatarColor || '#60A5FA' }}
                  >
                    {c.user?.name ? c.user.name.charAt(0) : 'U'}
                  </div>
                  <div class="absolute bottom-full left-1/2 -translate-x-1/2 mb-1 hidden group-hover:block px-2 py-1 bg-slate-800 text-white text-xs rounded shadow-lg whitespace-nowrap z-50">
                    {c.user?.name}
                  </div>
                </div>
              ))}
            </div>

            {/* Revision History button */}
            <button
              onClick={() => setIsRevisionOpen(true)}
              class="flex items-center gap-1.5 px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold border border-slate-700/60 transition-colors"
            >
              <History class="w-4 h-4 text-indigo-400" />
              <span class="hidden md:inline">History</span>
            </button>

            {/* Export Dropdown */}
            <div class="relative group">
              <button class="flex items-center gap-1.5 px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold border border-slate-700/60 transition-colors">
                <Download class="w-4 h-4 text-emerald-400" />
                <span class="hidden md:inline">Export</span>
              </button>
              <div class="absolute right-0 top-full mt-2 w-40 bg-slate-800 border border-slate-700 rounded-xl shadow-xl py-1 hidden group-hover:block z-50">
                <button
                  onClick={exportAsTxt}
                  class="w-full px-4 py-2 text-left text-xs text-slate-200 hover:bg-slate-700 flex items-center gap-2"
                >
                  <FileText class="w-4 h-4 text-slate-400" />
                  <span>Text (.txt)</span>
                </button>
                <button
                  onClick={exportAsHtml}
                  class="w-full px-4 py-2 text-left text-xs text-slate-200 hover:bg-slate-700 flex items-center gap-2"
                >
                  <FileCode class="w-4 h-4 text-indigo-400" />
                  <span>HTML (.html)</span>
                </button>
              </div>
            </div>

            {/* Share Room Button */}
            <button
              onClick={() => setShowShareModal(true)}
              class="flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold shadow-md shadow-indigo-600/30 transition-colors"
            >
              <Share2 class="w-4 h-4" />
              <span>Share</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Editor Surface */}
      <main class="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 flex flex-col">
        <div class="bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex-1 flex flex-col">
          <div ref={editorContainerRef} class="flex-1"></div>
        </div>
      </main>

      {/* Share Modal Dialog */}
      {showShareModal && (
        <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm">
          <div class="bg-slate-900 border border-slate-800 rounded-2xl p-6 max-w-md w-full shadow-2xl">
            <h3 class="text-lg font-bold text-white mb-2">Share Collaborative Room</h3>
            <p class="text-xs text-slate-400 mb-4">
              Anyone with this shareable link can join this document room and edit in real-time.
            </p>

            <div class="flex items-center gap-2 mb-6">
              <input
                type="text"
                readOnly
                value={window.location.href}
                class="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-300 focus:outline-none"
              />
              <button
                onClick={handleCopyLink}
                class="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold rounded-xl flex items-center gap-1.5 transition-colors"
              >
                {copied ? <Check class="w-4 h-4" /> : <Share2 class="w-4 h-4" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
            </div>

            <div class="flex justify-end">
              <button
                onClick={() => setShowShareModal(false)}
                class="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold rounded-xl transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Revision History Side Drawer */}
      <RevisionHistoryModal
        documentId={documentId}
        isOpen={isRevisionOpen}
        onClose={() => setIsRevisionOpen(false)}
      />
    </div>
  );
}
