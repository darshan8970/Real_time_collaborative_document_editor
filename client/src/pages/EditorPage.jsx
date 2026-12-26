import React, { useEffect, useState, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { io } from 'socket.io-client';
import Quill from 'quill';
import QuillCursors from 'quill-cursors';
import 'quill/dist/quill.snow.css';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import RevisionHistoryModal from '../components/RevisionHistoryModal';
import AIAssistantDrawer from '../components/AIAssistantDrawer';
import SpreadsheetView from '../components/SpreadsheetView';
import { parseImportedFile, ACCEPTED_IMPORT_EXTENSIONS } from '../utils/fileImport';
import {
  ArrowLeft,
  Share2,
  Download,
  Upload,
  History,
  Image as ImageIcon,
  Cloud,
  CloudOff,
  RefreshCw,
  Users,
  Check,
  FileCode,
  FileText,
  Sparkles,
  Mic,
  MicOff,
  X,
} from 'lucide-react';

// Register QuillCursors module with Quill
Quill.register('modules/cursors', QuillCursors);

// Supported Voice-to-Text languages (BCP-47 codes for Web Speech API)
const VOICE_LANGUAGES = [
  { code: 'en-IN', label: 'English', native: 'English' },
  { code: 'kn-IN', label: 'Kannada', native: 'ಕನ್ನಡ' },
  { code: 'hi-IN', label: 'Hindi', native: 'हिन्दी' },
  { code: 'ml-IN', label: 'Malayalam', native: 'മലയാളം' },
  { code: 'te-IN', label: 'Telugu', native: 'తెలుగు' },
  { code: 'ta-IN', label: 'Tamil', native: 'தமிழ்' },
  { code: 'bho-IN', label: 'Bhojpuri', native: 'भोजपुरी', fallbackCode: 'hi-IN' },
  { code: 'mr-IN', label: 'Marathi', native: 'मराठी' },
  { code: 'bn-IN', label: 'Bengali', native: 'বাংলা' },
  { code: 'gu-IN', label: 'Gujarati', native: 'ગુજરાતી' },
  { code: 'pa-IN', label: 'Punjabi', native: 'ਪੰਜਾਬੀ' },
  { code: 'ur-IN', label: 'Urdu', native: 'اردو' },
];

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
  const [isAIOpen, setIsAIOpen] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [voiceError, setVoiceError] = useState('');
  const [voiceLang, setVoiceLang] = useState(() => localStorage.getItem('collab_voice_lang') || 'en-IN');
  const [docStats, setDocStats] = useState({ words: 0, chars: 0, readMin: 1 });
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [importNotice, setImportNotice] = useState({ type: '', message: '' });
  const [activeFileView, setActiveFileView] = useState(null); // null | { type: 'spreadsheet'|'pdf'|'image', ... }
  const exportMenuRef = useRef(null);
  const fileInputRef = useRef(null);
  const recognitionRef = useRef(null);
  const isListeningRef = useRef(false);
  const activeLangCodeRef = useRef(voiceLang);

  const updateDocStats = () => {
    const quill = quillRef.current;
    if (!quill) return;
    const raw = quill.getText().replace(/\n$/, '');
    const trimmed = raw.trim();
    const words = trimmed ? trimmed.split(/\s+/).length : 0;
    const chars = trimmed.length;
    const readMin = Math.max(1, Math.ceil(words / 200));
    setDocStats({ words, chars, readMin });
  };

  const Delta = Quill.import('delta');

  const socketRef = useRef(null);
  const quillRef = useRef(null);
  const editorContainerRef = useRef(null);
  const cursorsModuleRef = useRef(null);
  const versionRef = useRef(0);
  const userRef = useRef(user);
  const [docVersion, setDocVersion] = useState(0);
  const [isConnected, setIsConnected] = useState(false);

  useEffect(() => {
    userRef.current = user;
  }, [user]);
  
  // Jupiter OT client state machine:
  // inflightDeltaRef: operations sent to server, waiting for 'change-ack'
  // bufferDeltaRef: local operations typed while waiting for inflightDeltaRef to be acknowledged
  const inflightDeltaRef = useRef(null);
  const bufferDeltaRef = useRef(null);
  const pendingCursorRef = useRef(null);
  const ackWatchdogRef = useRef(null);
  const remoteCursorsRef = useRef(new Map()); // socketId -> { user, range }

  // Exact caret index right after a Quill delta is applied
  const getCursorAfterDelta = (ops) => {
    let pos = 0;
    if (!Array.isArray(ops)) return { index: 0, length: 0 };
    for (const op of ops) {
      if (typeof op.retain === 'number') pos += op.retain;
      else if (typeof op.insert === 'string') pos += op.insert.length;
      else if (op.insert) pos += 1;
    }
    return { index: pos, length: 0 };
  };

  useEffect(() => {
    if (!documentId) return;

    // Connect Socket.IO client (uses WebSocket first for lowest word-by-word latency, polling fallback)
    const serverUrl = import.meta.env.VITE_SERVER_URL || window.location.origin;
    const socket = io(serverUrl, {
      transports: ['websocket', 'polling'],
      withCredentials: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 500,
    });
    socketRef.current = socket;

    // Helper: position/create/update a remote collaborator's cursor caret with pixel accuracy
    const renderRemoteCursor = (socketId, cursorUser, range) => {
      const quill = quillRef.current;
      const containerEl = editorContainerRef.current;
      if (!quill || !containerEl || !socketId || !range || socketId === socket.id) return;

      remoteCursorsRef.current.set(socketId, { user: cursorUser, range });

      try {
        const maxIndex = Math.max(0, quill.getLength() - 1);
        const safeIndex = Math.min(Math.max(0, range.index || 0), maxIndex);
        const bounds = quill.getBounds(safeIndex, 0);
        if (!bounds) return;

        const userName = cursorUser?.name || 'Collaborator';
        const userColor = cursorUser?.avatarColor || '#60A5FA';
        let cursorEl = document.getElementById(`custom-cursor-${socketId}`);

        if (!cursorEl) {
          cursorEl = document.createElement('div');
          cursorEl.id = `custom-cursor-${socketId}`;
          cursorEl.className = 'custom-cursor-overlay';

          const caret = document.createElement('div');
          caret.className = 'custom-cursor-caret';
          caret.style.backgroundColor = userColor;
          caret.style.height = `${bounds.height || 22}px`;

          const flag = document.createElement('div');
          flag.className = 'custom-cursor-flag';
          flag.style.backgroundColor = userColor;
          flag.innerText = userName;

          cursorEl.appendChild(caret);
          cursorEl.appendChild(flag);

          containerEl.appendChild(cursorEl);
        } else {
          const caret = cursorEl.querySelector('.custom-cursor-caret');
          if (caret) {
            caret.style.backgroundColor = userColor;
            caret.style.height = `${bounds.height || 22}px`;
          }
          const flag = cursorEl.querySelector('.custom-cursor-flag');
          if (flag) {
            flag.style.backgroundColor = userColor;
            flag.innerText = userName;
          }
        }

        cursorEl.style.left = `${bounds.left}px`;
        cursorEl.style.top = `${bounds.top}px`;
      } catch (err) {
        console.warn('Error updating live cursor overlay:', err);
      }
    };

    const repositionAllRemoteCursors = () => {
      remoteCursorsRef.current.forEach((entry, sId) => {
        renderRemoteCursor(sId, entry.user, entry.range);
      });
    };

    // Helper: flush next buffered delta with safety watchdog so sync never stalls
    const scheduleAckWatchdog = () => {
      if (ackWatchdogRef.current) clearTimeout(ackWatchdogRef.current);
      ackWatchdogRef.current = setTimeout(() => {
        if (bufferDeltaRef.current !== null) {
          const nextDelta = bufferDeltaRef.current;
          const nextCursor = pendingCursorRef.current;
          inflightDeltaRef.current = nextDelta;
          bufferDeltaRef.current = null;
          pendingCursorRef.current = null;
          socket.emit('send-changes', {
            documentId,
            delta: nextDelta.ops,
            version: versionRef.current,
            cursor: nextCursor,
          });
          scheduleAckWatchdog();
        } else {
          inflightDeltaRef.current = null;
        }
      }, 1500);
    };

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

      // Attach descriptive hover tooltips to all Quill toolbar buttons
      const applyToolbarTooltips = () => {
        const toolbar = parent ? parent.querySelector('.ql-toolbar') : null;
        if (!toolbar) return;

        const tooltips = [
          { selector: '.ql-bold', text: 'Bold (Ctrl+B)' },
          { selector: '.ql-italic', text: 'Italic (Ctrl+I)' },
          { selector: '.ql-underline', text: 'Underline (Ctrl+U)' },
          { selector: '.ql-strike', text: 'Strikethrough' },
          { selector: '.ql-header', text: 'Heading / Paragraph' },
          { selector: '.ql-color', text: 'Text Color' },
          { selector: '.ql-background', text: 'Highlight Color' },
          { selector: '.ql-list[value="ordered"]', text: 'Numbered List' },
          { selector: '.ql-list[value="bullet"]', text: 'Bulleted List' },
          { selector: '.ql-blockquote', text: 'Quote Block' },
          { selector: '.ql-code-block', text: 'Code Block' },
          { selector: '.ql-align', text: 'Text Alignment' },
          { selector: '.ql-link', text: 'Insert Link' },
          { selector: '.ql-clean', text: 'Clear Formatting' },
        ];

        tooltips.forEach(({ selector, text }) => {
          const els = toolbar.querySelectorAll(selector);
          els.forEach((el) => {
            el.setAttribute('title', text);
            el.setAttribute('aria-label', text);
            el.setAttribute('data-tooltip', text);
          });
        });
      };

      applyToolbarTooltips();
      setTimeout(applyToolbarTooltips, 250);

      // Listen for text changes made by the user locally
      quill.on('text-change', (delta, oldDelta, source) => {
        updateDocStats();
        if (source !== 'user') return;

        setSaveStatus('Saving...');

        const localDelta = new Delta(delta.ops);
        // Compute exact caret right after the typed character(s) — never lags behind fast typing
        const exactCursor = getCursorAfterDelta(localDelta.ops);

        if (inflightDeltaRef.current === null) {
          // No edit currently in-flight to server -> send immediately with exact caret position
          inflightDeltaRef.current = localDelta;
          socket.emit('send-changes', {
            documentId,
            delta: localDelta.ops,
            version: versionRef.current,
            cursor: exactCursor,
          });
          scheduleAckWatchdog();
        } else {
          // Buffer subsequent edits while waiting for ACK, keeping latest exact caret
          if (bufferDeltaRef.current === null) {
            bufferDeltaRef.current = localDelta;
          } else {
            bufferDeltaRef.current = bufferDeltaRef.current.compose(localDelta);
          }
          pendingCursorRef.current = exactCursor;
        }

        // Shift other collaborators' cursor overlays immediately so they stay aligned locally
        remoteCursorsRef.current.forEach((entry, sId) => {
          const shiftedIndex = localDelta.transformPosition(entry.range.index);
          renderRemoteCursor(sId, entry.user, { index: shiftedIndex, length: 0 });
        });
      });

      // Listen for cursor movement by user locally (clicking / arrow keys)
      quill.on('selection-change', (range, oldRange, source) => {
        if (range) {
          socket.emit('cursor-move', {
            documentId,
            range: { index: range.index, length: 0 },
            user: userRef.current,
          });
        }
      });

      // Keep collaborator cursors aligned when scrolling inside the editor
      quill.root.addEventListener('scroll', repositionAllRemoteCursors);
      window.addEventListener('resize', repositionAllRemoteCursors);
    }

    // Join (and automatically re-join on reconnect) so socket is always in the room
    const emitJoin = () => {
      setIsConnected(true);
      socket.emit('join-document', {
        documentId,
        user: userRef.current,
      });
    };

    socket.on('connect', emitJoin);
    socket.on('disconnect', () => setIsConnected(false));
    socket.on('connect_error', () => setIsConnected(false));
    if (socket.connected) {
      emitJoin();
    }

    // Socket Event: Load Initial Document state
    socket.on('load-document', ({ delta, version, title: docTitle }) => {
      versionRef.current = version;
      setDocVersion(version);
      inflightDeltaRef.current = null;
      bufferDeltaRef.current = null;
      if (docTitle) setTitle(docTitle);
      if (quillRef.current && delta) {
        quillRef.current.setContents(delta, 'silent');
        quillRef.current.enable();
        updateDocStats();

        // Check if Dashboard redirected here with a freshly imported local file
        const pendingMap = window.__syncDocsPendingImport;
        if (pendingMap && pendingMap[documentId]) {
          const parsed = pendingMap[documentId];
          delete pendingMap[documentId];
          applyImportedContent(parsed, false);
        } else {
          const pendingKey = `collab_pending_import_${documentId}`;
          const pendingRaw = sessionStorage.getItem(pendingKey);
          if (pendingRaw) {
            sessionStorage.removeItem(pendingKey);
            try {
              const parsed = JSON.parse(pendingRaw);
              applyImportedContent(parsed, false);
            } catch (err) {
              console.warn('Could not apply pending imported file:', err);
            }
          }
        }
      }
      setSaveStatus('Saved to Cloud');
    });

    // Socket Event: Server OT Acknowledge for local edit
    socket.on('change-ack', ({ newVersion }) => {
      if (ackWatchdogRef.current) {
        clearTimeout(ackWatchdogRef.current);
        ackWatchdogRef.current = null;
      }
      versionRef.current = newVersion;
      setDocVersion(newVersion);
      inflightDeltaRef.current = null;

      // If edits occurred while waiting for ack, dispatch the combined buffer immediately
      if (bufferDeltaRef.current !== null) {
        inflightDeltaRef.current = bufferDeltaRef.current;
        const nextCursor = pendingCursorRef.current;
        bufferDeltaRef.current = null;
        pendingCursorRef.current = null;
        socket.emit('send-changes', {
          documentId,
          delta: inflightDeltaRef.current.ops,
          version: versionRef.current,
          cursor: nextCursor,
        });
        scheduleAckWatchdog();
      } else {
        setSaveStatus('Saved to Cloud');
      }
    });

    // Socket Event: Receive transformed deltas from collaborators
    socket.on('receive-changes', ({ delta, version, user: senderUser, socketId: senderSocketId, cursor: senderCursor }) => {
      if (!quillRef.current || !delta) return;

      const deltaOps = Array.isArray(delta) ? delta : delta.ops || [];
      let remoteDelta = new Delta(deltaOps);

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
      setDocVersion(version);

      // Retain correct cursor position when applying remote edits to local editor
      const currentSelection = quillRef.current.getSelection();
      if (currentSelection) {
        const newIndex = remoteDelta.transformPosition(currentSelection.index);
        quillRef.current.updateContents(remoteDelta, 'silent');
        quillRef.current.setSelection(newIndex, currentSelection.length, 'silent');
      } else {
        quillRef.current.updateContents(remoteDelta, 'silent');
      }

      // Snap sender's live cursor EXACTLY next to the character just typed!
      if (senderSocketId && senderSocketId !== socket.id) {
        const exactEnd = getCursorAfterDelta(remoteDelta.ops);
        renderRemoteCursor(senderSocketId, senderUser, exactEnd.index > 0 || !senderCursor ? exactEnd : senderCursor);
      }

      // Reposition all other remote cursors after text shift
      remoteCursorsRef.current.forEach((entry, sId) => {
        if (sId !== senderSocketId) {
          const shifted = remoteDelta.transformPosition(entry.range.index);
          renderRemoteCursor(sId, entry.user, { index: shifted, length: 0 });
        }
      });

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
      renderRemoteCursor(socketId, cursorUser, range);
    });

    // Socket Event: User disconnect cleanup cursor
    socket.on('user-left', ({ socketId }) => {
      remoteCursorsRef.current.delete(socketId);
      const cursorEl = document.getElementById(`custom-cursor-${socketId}`);
      if (cursorEl) {
        cursorEl.remove();
      }
    });

    socket.on('title-changed', ({ title: newTitle }) => {
      setTitle(newTitle);
    });

    return () => {
      if (ackWatchdogRef.current) clearTimeout(ackWatchdogRef.current);
      window.removeEventListener('resize', repositionAllRemoteCursors);
      remoteCursorsRef.current.clear();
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

  // Cleanup speech recognition on unmount
  useEffect(() => {
    return () => {
      isListeningRef.current = false;
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch (err) {
          // ignore stop errors on unmount
        }
        recognitionRef.current = null;
      }
    };
  }, []);

  // Insert finalized voice transcript into Quill editor (triggers OT sync via 'user' source)
  const insertTranscriptIntoEditor = (rawText) => {
    const quill = quillRef.current;
    const text = (rawText || '').trim();
    if (!quill || !text) return;

    const sel = quill.getSelection();
    const docLength = quill.getLength();
    const insertIndex = sel ? sel.index : Math.max(0, docLength - 1);

    // If user has a selection range, replace it
    if (sel && sel.length > 0) {
      quill.deleteText(sel.index, sel.length, 'user');
    }

    const prevChar = insertIndex > 0 ? quill.getText(insertIndex - 1, 1) : '';
    const needsLeadingSpace = insertIndex > 0 && prevChar && !/\s/.test(prevChar);
    const textToInsert = (needsLeadingSpace ? ' ' : '') + text;

    quill.insertText(insertIndex, textToInsert, 'user');
    quill.setSelection(insertIndex + textToInsert.length, 0, 'silent');
  };

  // Start speech recognition with a specific BCP-47 language code
  const startVoiceRecognition = (langCode) => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setVoiceError('Voice-to-text is not supported in this browser. Please use Chrome, Edge, or Safari.');
      return;
    }

    // Stop any previous instance cleanly before starting a new one
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch (err) {
        // ignore stop errors
      }
      recognitionRef.current = null;
    }

    const langOption = VOICE_LANGUAGES.find((l) => l.code === langCode);
    activeLangCodeRef.current = langCode;

    try {
      const recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = langCode;

      recognition.onstart = () => {
        isListeningRef.current = true;
        setIsListening(true);
        setInterimTranscript('');
      };

      recognition.onresult = (event) => {
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          const transcript = result[0]?.transcript || '';
          if (result.isFinal) {
            insertTranscriptIntoEditor(transcript);
          } else {
            interim += transcript;
          }
        }
        setInterimTranscript(interim.trim());
      };

      recognition.onerror = (event) => {
        if (event.error === 'no-speech' || event.error === 'aborted') {
          return;
        }
        if (event.error === 'language-not-supported') {
          if (langOption?.fallbackCode && langOption.fallbackCode !== langCode) {
            setVoiceError(
              `${langOption.label} (${langCode}) is not natively supported by this browser — switched to Hindi (hi-IN) recognition.`
            );
            startVoiceRecognition(langOption.fallbackCode);
            return;
          }
          setVoiceError(`Language "${langOption?.label || langCode}" is not supported by your browser.`);
        } else if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setVoiceError('Microphone access was denied. Please allow microphone permission in your browser.');
        } else {
          setVoiceError(`Voice recognition error: ${event.error}`);
        }
        isListeningRef.current = false;
        setIsListening(false);
        setInterimTranscript('');
      };

      recognition.onend = () => {
        // Restart seamlessly if user didn't stop manually
        if (isListeningRef.current) {
          try {
            recognition.start();
          } catch (err) {
            isListeningRef.current = false;
            setIsListening(false);
            setInterimTranscript('');
          }
        } else {
          setIsListening(false);
          setInterimTranscript('');
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch (err) {
      console.error('Failed to start voice recognition:', err);
      setVoiceError('Could not start microphone dictation. Please try again.');
      isListeningRef.current = false;
      setIsListening(false);
    }
  };

  // Toggle Voice-to-Text dictation using browser Web Speech API
  const handleToggleVoice = () => {
    setVoiceError('');

    if (isListeningRef.current) {
      isListeningRef.current = false;
      setIsListening(false);
      setInterimTranscript('');
      if (recognitionRef.current) {
        try {
          recognitionRef.current.onend = null;
          recognitionRef.current.stop();
        } catch (err) {
          console.warn('Error stopping speech recognition:', err);
        }
        recognitionRef.current = null;
      }
      return;
    }

    startVoiceRecognition(voiceLang);
  };

  // Change voice dictation language (persisted & hot-swaps if actively listening)
  const handleVoiceLangChange = (e) => {
    const newLang = e.target.value;
    setVoiceLang(newLang);
    localStorage.setItem('collab_voice_lang', newLang);
    setVoiceError('');

    if (isListeningRef.current) {
      startVoiceRecognition(newLang);
    }
  };

  const selectedVoiceLangObj = VOICE_LANGUAGES.find((l) => l.code === voiceLang) || VOICE_LANGUAGES[0];

  // Close export dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(event.target)) {
        setShowExportMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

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

  // Apply parsed local file content into Quill (for text/HTML/DOCX/MD/code) or dedicated viewer (Excel/PDF/Image)
  const applyImportedContent = (parsed, updateTitleIfDefault = true) => {
    if (!parsed) return;

    const maybeUpdateTitle = () => {
      if (
        updateTitleIfDefault &&
        parsed.title &&
        (!title || title === 'Untitled Document' || title === 'Untitled Shared Document')
      ) {
        setTitle(parsed.title);
        if (socketRef.current) {
          socketRef.current.emit('title-update', { documentId, title: parsed.title });
        }
        axios.put(`/api/documents/${documentId}`, { title: parsed.title }).catch((err) => {
          console.error('Title save error after import:', err);
        });
      }
    };

    // Dedicated interactive viewers for Excel, PDF, and Images
    if (parsed.type === 'spreadsheet' || parsed.type === 'pdf' || parsed.type === 'image') {
      setActiveFileView(parsed);
      maybeUpdateTitle();
      const labelMap = {
        spreadsheet: 'Excel Spreadsheet View',
        pdf: 'PDF Viewer',
        image: 'Image Preview',
      };
      setImportNotice({
        type: 'success',
        message: `Opened "${parsed.filename}" in ${labelMap[parsed.type]}.`,
      });
      setTimeout(() => setImportNotice({ type: '', message: '' }), 4000);
      return;
    }

    // Rich-text editor import (DOCX, DOC, HTML, MD, JSON, code, TXT)
    setActiveFileView(null);
    const quill = quillRef.current;
    if (!quill) return;

    const currentLength = quill.getLength();
    if (currentLength > 1) {
      quill.deleteText(0, currentLength - 1, 'user');
    }

    if (parsed.type === 'html' || parsed.mode === 'html') {
      const convertedDelta = quill.clipboard.convert(parsed.content || '');
      const fullReplaceDelta = new Delta().compose(convertedDelta);
      quill.updateContents(fullReplaceDelta, 'user');
    } else {
      quill.insertText(0, parsed.content || '', 'user');
    }

    quill.setSelection(0, 0, 'silent');
    updateDocStats();
    maybeUpdateTitle();

    setImportNotice({
      type: 'success',
      message: `Imported "${parsed.filename}" — ready to edit and synced live!`,
    });
    setTimeout(() => setImportNotice({ type: '', message: '' }), 4000);
  };

  // Insert an imported image directly into the collaborative Quill editor
  const handleInsertImageIntoDoc = (dataUrl, filename) => {
    const quill = quillRef.current;
    if (!quill || !dataUrl) return;
    setActiveFileView(null);
    const sel = quill.getSelection();
    const index = sel ? sel.index : Math.max(0, quill.getLength() - 1);
    quill.insertEmbed(index, 'image', dataUrl, 'user');
    quill.insertText(index + 1, '\n', 'user');
    quill.setSelection(index + 2, 0, 'silent');
    updateDocStats();
    setImportNotice({
      type: 'success',
      message: `Inserted "${filename}" into the document!`,
    });
    setTimeout(() => setImportNotice({ type: '', message: '' }), 3500);
  };

  // Insert spreadsheet text rows into the collaborative Quill editor
  const handleInsertSheetIntoDoc = (text, sheetName) => {
    const quill = quillRef.current;
    if (!quill || !text) return;
    setActiveFileView(null);
    const sel = quill.getSelection();
    const index = sel ? sel.index : Math.max(0, quill.getLength() - 1);
    quill.insertText(index, `${text}\n`, 'user');
    quill.setSelection(index + text.length + 1, 0, 'silent');
    updateDocStats();
    setImportNotice({
      type: 'success',
      message: `Inserted sheet "${sheetName}" into the document!`,
    });
    setTimeout(() => setImportNotice({ type: '', message: '' }), 3500);
  };

  // Handle local file import from file picker or drag-and-drop
  const handleImportFile = async (file) => {
    if (!file) return;
    try {
      const parsed = await parseImportedFile(file);
      applyImportedContent(parsed, true);
    } catch (err) {
      console.error('File import error:', err);
      setImportNotice({
        type: 'error',
        message: err.message || 'Could not import this file. Please try a .txt, .md, or .html file.',
      });
      setTimeout(() => setImportNotice({ type: '', message: '' }), 6000);
    }
  };

  const handleFileInputChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      handleImportFile(file);
    }
    e.target.value = '';
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDraggingFile) setIsDraggingFile(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.currentTarget === e.target) setIsDraggingFile(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingFile(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) {
      handleImportFile(file);
    }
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

  // Export as PDF (Clean printable vector PDF dialog with title and margins)
  const exportAsPdf = () => {
    if (!quillRef.current) return;
    const html = quillRef.current.root.innerHTML;
    const docTitle = title || 'Untitled Document';

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow.document;
    doc.open();
    doc.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8">
          <title>${docTitle}</title>
          <style>
            @page {
              size: A4;
              margin: 20mm;
            }
            body {
              font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
              color: #111827;
              line-height: 1.65;
              padding: 0;
              margin: 0;
            }
            h1.doc-title {
              font-size: 26px;
              font-weight: 700;
              margin-bottom: 20px;
              padding-bottom: 10px;
              border-bottom: 2px solid #e2e8f0;
              color: #0f172a;
            }
            p { margin: 0 0 0.9em 0; }
            h1, h2, h3, h4 { color: #0f172a; margin-top: 1.1em; margin-bottom: 0.5em; }
            blockquote {
              border-left: 4px solid #6366f1;
              padding-left: 14px;
              color: #4b5563;
              font-style: italic;
              margin: 1em 0;
            }
            pre {
              background: #f1f5f9;
              padding: 12px;
              border-radius: 6px;
              font-family: monospace;
              font-size: 13px;
              overflow-x: auto;
            }
            code {
              background: #f1f5f9;
              padding: 2px 5px;
              border-radius: 4px;
              font-family: monospace;
              font-size: 13px;
            }
            ul, ol { padding-left: 24px; margin: 0 0 1em 0; }
            li { margin-bottom: 0.3em; }
            img { max-width: 100%; height: auto; }
            a { color: #4f46e5; text-decoration: underline; }
          </style>
        </head>
        <body>
          <h1 class="doc-title">${docTitle}</h1>
          <div>${html}</div>
        </body>
      </html>
    `);
    doc.close();

    setTimeout(() => {
      iframe.contentWindow.focus();
      iframe.contentWindow.print();
      setTimeout(() => iframe.remove(), 2500);
    }, 250);
  };

  // Export as Word Document (.docx)
  const exportAsDocx = () => {
    if (!quillRef.current) return;
    const html = quillRef.current.root.innerHTML;
    const docTitle = title || 'Untitled Document';

    const content = `
      <html xmlns:o='urn:schemas-microsoft-com:office:office'
            xmlns:w='urn:schemas-microsoft-com:office:word'
            xmlns='http://www.w3.org/TR/REC-html40'>
      <head>
        <meta charset='utf-8'>
        <title>${docTitle}</title>
        <!--[if gte mso 9]>
        <xml>
          <w:WordDocument>
            <w:View>Print</w:View>
            <w:Zoom>100</w:Zoom>
            <w:DoNotOptimizeForBrowser/>
          </w:WordDocument>
        </xml>
        <![endif]-->
        <style>
          body {
            font-family: Calibri, 'Segoe UI', Arial, sans-serif;
            font-size: 11pt;
            line-height: 1.5;
            color: #111;
          }
          h1.doc-title {
            font-size: 22pt;
            font-weight: bold;
            color: #1e3a8a;
            margin-bottom: 16pt;
            padding-bottom: 6pt;
            border-bottom: 1.5pt solid #cbd5e1;
          }
          h1 { font-size: 18pt; font-weight: bold; color: #1e3a8a; margin-top: 14pt; margin-bottom: 6pt; }
          h2 { font-size: 14pt; font-weight: bold; color: #1e3a8a; margin-top: 12pt; margin-bottom: 5pt; }
          h3 { font-size: 12pt; font-weight: bold; color: #1e3a8a; margin-top: 10pt; margin-bottom: 4pt; }
          p { margin: 0 0 6pt 0; }
          blockquote {
            border-left: 3pt solid #6366f1;
            padding-left: 10pt;
            color: #4b5563;
            font-style: italic;
            margin: 8pt 0;
          }
          pre, code {
            font-family: Consolas, 'Courier New', monospace;
            background: #f1f5f9;
            padding: 2pt 4pt;
          }
          ul, ol { margin: 0 0 8pt 0; padding-left: 20pt; }
          li { margin-bottom: 3pt; }
          a { color: #2563eb; text-decoration: underline; }
        </style>
      </head>
      <body>
        <h1 class="doc-title">${docTitle}</h1>
        <div>${html}</div>
      </body>
      </html>
    `;

    const blob = new Blob(['\ufeff' + content], {
      type: 'application/vnd.ms-word;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${docTitle}.docx`;
    link.click();
    URL.revokeObjectURL(url);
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
    <div class="min-h-screen aurora-bg flex flex-col">
      {/* Ambient Aurora Background Orbs */}
      <div className="aurora-orb aurora-orb-1" />
      <div className="aurora-orb aurora-orb-2" />
      <div className="aurora-orb aurora-orb-3" />

      {/* Top Header Controls Bar */}
      <header class="glass-panel border-x-0 border-t-0 sticky top-0 z-40 px-6 py-3">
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
                <span>v{docVersion}</span>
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

            {/* AI Assistant Button */}
            <button
              onClick={() => setIsAIOpen(true)}
              class="btn-3d flex items-center gap-1.5 px-3.5 py-2 bg-gradient-to-r from-violet-600 via-indigo-600 to-fuchsia-600 text-white rounded-xl text-xs font-semibold shadow-lg shadow-indigo-600/35 border border-indigo-400/30 cursor-pointer"
              title="AI Writing Assistant"
            >
              <Sparkles class="w-4 h-4 text-amber-300 animate-pulse" />
              <span>AI Assistant</span>
            </button>

            {/* Voice to Text Button + Language Dropdown */}
            <div className="flex items-center rounded-xl overflow-hidden border border-slate-700/60 bg-slate-800 shadow-sm">
              <button
                type="button"
                onClick={handleToggleVoice}
                className={`flex items-center gap-1.5 px-3 py-2 text-xs font-semibold transition-all cursor-pointer ${
                  isListening
                    ? 'bg-rose-600 hover:bg-rose-500 text-white animate-pulse'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                }`}
                title={
                  isListening
                    ? `Stop Voice Dictation (${selectedVoiceLangObj.label})`
                    : `Start Voice to Text (${selectedVoiceLangObj.label})`
                }
              >
                {isListening ? (
                  <>
                    <MicOff className="w-4 h-4 text-white" />
                    <span className="hidden sm:inline">Listening...</span>
                  </>
                ) : (
                  <>
                    <Mic className="w-4 h-4 text-rose-400" />
                    <span className="hidden sm:inline">Voice</span>
                  </>
                )}
              </button>
              <select
                value={voiceLang}
                onChange={handleVoiceLangChange}
                aria-label="Select voice dictation language"
                title="Select voice dictation language"
                className="bg-slate-900 hover:bg-slate-800 text-slate-200 text-xs font-medium px-2 py-2 border-l border-slate-700/60 focus:outline-none cursor-pointer"
              >
                {VOICE_LANGUAGES.map((lang) => (
                  <option key={lang.code} value={lang.code} className="bg-slate-900 text-slate-100">
                    {lang.label}
                  </option>
                ))}
              </select>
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
            <div
              ref={exportMenuRef}
              class="relative"
              onMouseEnter={() => setShowExportMenu(true)}
              onMouseLeave={() => setShowExportMenu(false)}
            >
              <button
                type="button"
                onClick={() => setShowExportMenu((prev) => !prev)}
                class={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-all ${
                  showExportMenu
                    ? 'bg-slate-700 text-white border-slate-600 shadow-md'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700/60'
                }`}
                title="Export Document"
              >
                <Download class="w-4 h-4 text-emerald-400" />
                <span class="hidden md:inline">Export</span>
              </button>
              {showExportMenu && (
                <div class="absolute right-0 top-full pt-1.5 z-50">
                  <div class="w-56 bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl py-1.5 overflow-hidden backdrop-blur-xl">
                    <div class="px-3.5 py-1.5 border-b border-slate-800 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Export Document As
                    </div>

                    <button
                      onClick={() => {
                        exportAsPdf();
                        setShowExportMenu(false);
                      }}
                      class="w-full px-3.5 py-2.5 text-left text-xs text-slate-200 hover:bg-slate-800 hover:text-white flex items-center gap-2.5 transition-colors group cursor-pointer"
                    >
                      <div class="p-1.5 rounded-lg bg-rose-500/10 text-rose-400 group-hover:bg-rose-500/20">
                        <FileText class="w-4 h-4" />
                      </div>
                      <div>
                        <div class="font-medium text-slate-200 group-hover:text-white">PDF Document</div>
                        <div class="text-[10px] text-slate-400">Print or Save as PDF (.pdf)</div>
                      </div>
                    </button>

                    <button
                      onClick={() => {
                        exportAsDocx();
                        setShowExportMenu(false);
                      }}
                      class="w-full px-3.5 py-2.5 text-left text-xs text-slate-200 hover:bg-slate-800 hover:text-white flex items-center gap-2.5 transition-colors group cursor-pointer"
                    >
                      <div class="p-1.5 rounded-lg bg-blue-500/10 text-blue-400 group-hover:bg-blue-500/20">
                        <FileText class="w-4 h-4" />
                      </div>
                      <div>
                        <div class="font-medium text-slate-200 group-hover:text-white">Word Document</div>
                        <div class="text-[10px] text-slate-400">Microsoft Word (.docx)</div>
                      </div>
                    </button>

                    <button
                      onClick={() => {
                        exportAsHtml();
                        setShowExportMenu(false);
                      }}
                      class="w-full px-3.5 py-2.5 text-left text-xs text-slate-200 hover:bg-slate-800 hover:text-white flex items-center gap-2.5 transition-colors group cursor-pointer"
                    >
                      <div class="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-400 group-hover:bg-indigo-500/20">
                        <FileCode class="w-4 h-4" />
                      </div>
                      <div>
                        <div class="font-medium text-slate-200 group-hover:text-white">HTML Webpage</div>
                        <div class="text-[10px] text-slate-400">Full structured file (.html)</div>
                      </div>
                    </button>

                    <button
                      onClick={() => {
                        exportAsTxt();
                        setShowExportMenu(false);
                      }}
                      class="w-full px-3.5 py-2.5 text-left text-xs text-slate-200 hover:bg-slate-800 hover:text-white flex items-center gap-2.5 transition-colors group cursor-pointer"
                    >
                      <div class="p-1.5 rounded-lg bg-slate-700/50 text-slate-400 group-hover:bg-slate-700">
                        <FileText class="w-4 h-4" />
                      </div>
                      <div>
                        <div class="font-medium text-slate-200 group-hover:text-white">Plain Text</div>
                        <div class="text-[10px] text-slate-400">Raw unformatted (.txt)</div>
                      </div>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Share Room Button */}
            <button
              onClick={() => setShowShareModal(true)}
              class="btn-3d flex items-center gap-1.5 px-4 py-2 bg-gradient-to-r from-indigo-600 to-cyan-600 text-white rounded-xl text-xs font-semibold shadow-lg shadow-indigo-600/30 border border-indigo-400/25 cursor-pointer"
            >
              <Share2 class="w-4 h-4" />
              <span>Share</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Editor Surface */}
      <main class="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 flex flex-col">
        {/* Live Voice Dictation Indicator */}
        {isListening && (
          <div className="mb-3 px-4 py-2.5 rounded-2xl glass-panel border-rose-500/40 bg-rose-950/40 text-rose-200 text-xs flex items-center justify-between gap-3 animate-fade-up shadow-lg shadow-rose-950/40">
            <div className="flex items-center gap-3 min-w-0">
              <div className="voice-waveform shrink-0" aria-hidden="true">
                <span />
                <span />
                <span />
                <span />
                <span />
              </div>
              <span className="font-semibold text-rose-300 shrink-0">
                Listening ({selectedVoiceLangObj.label}):
              </span>
              <span className="truncate italic text-slate-100">
                {interimTranscript || 'Speak now — your voice will be typed into the document...'}
              </span>
            </div>
            <button
              type="button"
              onClick={handleToggleVoice}
              className="btn-3d px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold shrink-0 cursor-pointer"
            >
              Stop
            </button>
          </div>
        )}

        {/* Voice Error Banner */}
        {voiceError && (
          <div className="mb-3 px-4 py-2.5 rounded-xl bg-amber-950/60 border border-amber-500/40 text-amber-200 text-xs flex items-center justify-between gap-3">
            <span>{voiceError}</span>
            <button
              type="button"
              onClick={() => setVoiceError('')}
              className="p-1 rounded-lg hover:bg-amber-900/50 text-amber-300 transition-colors cursor-pointer"
              title="Dismiss"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Import Status Banner */}
        {importNotice.message && (
          <div
            className={`mb-3 px-4 py-2.5 rounded-2xl glass-panel text-xs flex items-center justify-between gap-3 animate-fade-up ${
              importNotice.type === 'error'
                ? 'border-amber-500/40 bg-amber-950/40 text-amber-200'
                : 'border-emerald-500/40 bg-emerald-950/40 text-emerald-200'
            }`}
          >
            <span>{importNotice.message}</span>
            <button
              type="button"
              onClick={() => setImportNotice({ type: '', message: '' })}
              className="p-1 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
              title="Dismiss"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <div
          className="editor-3d-wrapper flex-1 flex flex-col relative"
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
        >
          {isDraggingFile && (
            <div className="absolute inset-0 z-50 rounded-[1.25rem] bg-indigo-950/80 backdrop-blur-md border-2 border-dashed border-cyan-400 flex flex-col items-center justify-center text-center pointer-events-none">
              <div className="p-4 rounded-2xl bg-cyan-500/15 border border-cyan-400/30 mb-3 animate-float-slow">
                <Upload className="w-9 h-9 text-cyan-300" />
              </div>
              <p className="text-base font-bold text-white">Drop any file here to open & edit</p>
              <p className="text-xs text-slate-300 mt-1">
                Excel (.xlsx/.xls/.csv), Word (.docx), PDF, Images, Markdown, HTML, Code, TXT
              </p>
            </div>
          )}

          {/* Dedicated Excel Spreadsheet Viewer/Editor */}
          {activeFileView?.type === 'spreadsheet' && (
            <SpreadsheetView
              sheets={activeFileView.sheets}
              filename={activeFileView.filename}
              onClose={() => setActiveFileView(null)}
              onInsertAsText={handleInsertSheetIntoDoc}
            />
          )}

          {/* Dedicated PDF Inline Viewer */}
          {activeFileView?.type === 'pdf' && (
            <div className="editor-3d-shell rounded-[1.25rem] overflow-hidden flex-1 flex flex-col min-h-[650px]">
              <div className="px-4 py-3 border-b border-slate-700/60 bg-gradient-to-r from-rose-950/60 via-slate-900/90 to-slate-900/90 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="p-2 rounded-xl bg-rose-500/15 border border-rose-400/30 text-rose-300 shrink-0">
                    <FileText className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-white truncate flex items-center gap-2">
                      {activeFileView.filename}
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-300 border border-rose-400/25">
                        PDF View
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400">Interactive document preview</div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href={activeFileView.url}
                    download={activeFileView.filename}
                    className="btn-3d px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => setActiveFileView(null)}
                    className="btn-3d px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700/70 text-xs font-medium flex items-center gap-1 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Editor</span>
                  </button>
                </div>
              </div>
              <iframe
                src={activeFileView.url}
                title={activeFileView.filename}
                className="w-full flex-1 bg-slate-900 min-h-[580px]"
              />
            </div>
          )}

          {/* Dedicated Image Preview Studio */}
          {activeFileView?.type === 'image' && (
            <div className="editor-3d-shell rounded-[1.25rem] overflow-hidden flex-1 flex flex-col min-h-[520px]">
              <div className="px-4 py-3 border-b border-slate-700/60 bg-gradient-to-r from-cyan-950/60 via-slate-900/90 to-slate-900/90 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="p-2 rounded-xl bg-cyan-500/15 border border-cyan-400/30 text-cyan-300 shrink-0">
                    <ImageIcon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-white truncate flex items-center gap-2">
                      {activeFileView.filename}
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-400/25">
                        Image Preview
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400">Preview or embed directly into your document</div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleInsertImageIntoDoc(activeFileView.dataUrl, activeFileView.filename)}
                    className="btn-3d px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold cursor-pointer"
                  >
                    Insert into Doc
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveFileView(null)}
                    className="btn-3d px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700/70 text-xs font-medium flex items-center gap-1 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Editor</span>
                  </button>
                </div>
              </div>
              <div className="flex-1 flex items-center justify-center p-8 bg-[#0b1120] overflow-auto">
                <img
                  src={activeFileView.dataUrl}
                  alt={activeFileView.filename}
                  className="max-w-full max-h-[60vh] rounded-xl shadow-2xl border border-slate-700/60"
                />
              </div>
            </div>
          )}

          {/* Keep Quill mounted while another viewer is active so OT session stays intact */}
          <div
            className={`editor-3d-shell rounded-[1.25rem] overflow-hidden flex-1 flex flex-col ${
              activeFileView ? 'hidden' : ''
            }`}
          >
            <div ref={editorContainerRef} class="flex-1"></div>
          </div>
        </div>

        {/* Floating Live Document Stats Bar */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 px-4 py-2 rounded-2xl glass-panel text-[11px] text-slate-400 animate-fade-up">
          <div className="flex items-center gap-4">
            <span>
              <strong className="text-slate-200 font-semibold">{docStats.words}</strong> words
            </span>
            <span>
              <strong className="text-slate-200 font-semibold">{docStats.chars}</strong> chars
            </span>
            <span>
              ~<strong className="text-slate-200 font-semibold">{docStats.readMin}</strong> min read
            </span>
          </div>
          <div className="flex items-center gap-3">
            <span
              className={`flex items-center gap-1.5 font-medium ${
                isConnected ? 'text-emerald-400' : 'text-amber-400'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full animate-pulse ${
                  isConnected ? 'bg-emerald-400' : 'bg-amber-400'
                }`}
              />
              {isConnected ? `${collaborators.length || 1} online` : 'Reconnecting...'}
            </span>
            <span className="text-slate-600">|</span>
            <span>OT v{docVersion}</span>
          </div>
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

      {/* AI Assistant Side Drawer */}
      <AIAssistantDrawer
        isOpen={isAIOpen}
        onClose={() => setIsAIOpen(false)}
        quill={quillRef.current}
        documentTitle={title}
      />

      {/* Revision History Side Drawer */}
      <RevisionHistoryModal
        documentId={documentId}
        isOpen={isRevisionOpen}
        onClose={() => setIsRevisionOpen(false)}
      />
    </div>
  );
}
