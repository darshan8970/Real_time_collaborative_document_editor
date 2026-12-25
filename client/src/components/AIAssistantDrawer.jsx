import React, { useState, useEffect, useRef } from 'react';
import {
  Bot,
  X,
  Send,
  Check,
  Copy,
  Plus,
  RotateCcw,
  AlertCircle
} from 'lucide-react';

/**
 * Universal AI caller: calls Gemini, OpenAI, or Groq directly from client
 * so it works 100% reliably even if the backend server process wasn't restarted.
 */
async function requestAIChat({ messages, provider, apiKey, documentContext }) {
  const cleanKey = apiKey ? apiKey.trim() : '';

  // 1. Google Gemini Direct Call
  if (provider === 'gemini') {
    if (!cleanKey) {
      throw new Error('Please enter your Google Gemini API key above and click Apply.');
    }

    const contents = [];
    if (documentContext && documentContext.trim()) {
      contents.push({
        role: 'user',
        parts: [
          {
            text: `You are a helpful AI writing assistant in a collaborative document editor.\nHere is the current text of the document for context:\n"""\n${documentContext.slice(0, 8000)}\n"""`,
          },
        ],
      });
      contents.push({
        role: 'model',
        parts: [{ text: 'I have read your document. How can I help you with it?' }],
      });
    }

    const filtered = messages.filter((m) => m.id !== 'welcome');
    for (const m of filtered) {
      contents.push({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }],
      });
    }

    const candidateModels = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-flash-latest', 'gemini-1.5-flash'];
    let lastError = null;

    for (const model of candidateModels) {
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${cleanKey}`;
        const response = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents,
            generationConfig: {
              temperature: 0.7,
              maxOutputTokens: 2500,
            },
          }),
        });

        const data = await response.json();
        if (!response.ok) {
          const errMsg = data.error?.message || `Gemini API error (${response.status})`;
          if (response.status === 404 || errMsg.includes('not found')) {
            lastError = new Error(errMsg);
            continue;
          }
          throw new Error(errMsg);
        }

        const reply = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (!reply) throw new Error('Gemini returned an empty response.');
        return reply;
      } catch (err) {
        if (err.message && (err.message.includes('not found') || err.message.includes('404'))) {
          lastError = err;
          continue;
        }
        throw err;
      }
    }

    if (lastError) throw lastError;
    throw new Error('Gemini request failed.');
  }

  // 2. OpenAI Direct Call
  if (provider === 'openai') {
    if (!cleanKey) {
      throw new Error('Please enter your OpenAI API key above and click Apply.');
    }

    const systemPrompt = `You are a helpful AI assistant in a collaborative document editor.${
      documentContext && documentContext.trim()
        ? `\nCurrent Document Content:\n"""\n${documentContext.slice(0, 6000)}\n"""`
        : ''
    }`;

    const apiMessages = [
      { role: 'system', content: systemPrompt },
      ...messages
        .filter((m) => m.id !== 'welcome')
        .map((m) => ({ role: m.role, content: m.content })),
    ];

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cleanKey}`,
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        messages: apiMessages,
        temperature: 0.7,
      }),
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error?.message || `OpenAI error (${response.status})`);
    }

    const reply = data.choices?.[0]?.message?.content?.trim();
    if (!reply) throw new Error('OpenAI returned an empty response.');
    return reply;
  }

  // 3. Groq Direct Call
  if (provider === 'groq') {
    if (!cleanKey) {
      throw new Error('Please enter your Groq API key above and click Apply.');
    }

    const systemPrompt = `You are a helpful AI assistant in a collaborative document editor.${
      documentContext && documentContext.trim()
        ? `\nCurrent Document Content:\n"""\n${documentContext.slice(0, 6000)}\n"""`
        : ''
    }`;

    const apiMessages = [
      { role: 'system', content: systemPrompt },
      ...messages
        .filter((m) => m.id !== 'welcome')
        .map((m) => ({ role: m.role, content: m.content })),
    ];

    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cleanKey}`,
      },
      body: JSON.stringify({
        model: 'llama-3.1-8b-instant',
        messages: apiMessages,
        temperature: 0.7,
      }),
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error?.message || `Groq error (${response.status})`);
    }

    const reply = data.choices?.[0]?.message?.content?.trim();
    if (!reply) throw new Error('Groq returned an empty response.');
    return reply;
  }

  // 4. Built-in fallback
  const lastUserMsg = messages[messages.length - 1]?.content || '';
  if (/summarize|summary/i.test(lastUserMsg)) {
    if (documentContext && documentContext.trim()) {
      const sentences = documentContext.trim().split(/(?<=[.!?])\s+/).filter(Boolean);
      return `Summary of document:\n• ${sentences.slice(0, 3).join('\n• ')}`;
    }
    return 'Your document is currently empty. Add some text first to summarize!';
  }

  return `[Built-in Engine]: I received: "${lastUserMsg}". To enable real-time generative responses and translations with Google Gemini, select Google Gemini above, enter your Gemini API key, and click Apply.`;
}

export default function AIAssistantDrawer({ isOpen, onClose, quill }) {
  // Provider & API key configuration state
  const [provider, setProvider] = useState(() => localStorage.getItem('collab_ai_provider') || 'gemini');
  const [apiKey, setApiKey] = useState(() => localStorage.getItem('collab_ai_key') || '');
  const [appliedProvider, setAppliedProvider] = useState(() => localStorage.getItem('collab_ai_provider') || 'gemini');
  const [appliedKey, setAppliedKey] = useState(() => localStorage.getItem('collab_ai_key') || '');
  const [justApplied, setJustApplied] = useState(false);

  // Chat conversation state
  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      role: 'assistant',
      content:
        "Hello! I'm your AI writing assistant.\n\nChoose your model above, enter your API key, click **Apply**, and ask me anything — drafting, translating, summarizing, or editing!",
    },
  ]);
  const [inputMessage, setInputMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copiedId, setCopiedId] = useState(null);
  const [insertedId, setInsertedId] = useState(null);

  const messagesEndRef = useRef(null);
  const chatInputRef = useRef(null);

  // Auto-scroll chat to latest message
  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, loading, isOpen]);

  // Focus input when opened
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => chatInputRef.current?.focus(), 150);
    }
  }, [isOpen]);

  // Apply chosen model & API key
  const handleApplyConfig = (e) => {
    if (e) e.preventDefault();
    const cleanKey = apiKey.trim();
    setAppliedProvider(provider);
    setAppliedKey(cleanKey);

    localStorage.setItem('collab_ai_provider', provider);
    if (cleanKey) {
      localStorage.setItem('collab_ai_key', cleanKey);
    } else {
      localStorage.removeItem('collab_ai_key');
    }

    setJustApplied(true);
    setError('');
    setTimeout(() => setJustApplied(false), 2500);
  };

  // Send message to chatbot
  const handleSendMessage = async (e) => {
    if (e) e.preventDefault();
    if (!inputMessage.trim() || loading) return;

    const userText = inputMessage.trim();
    setInputMessage('');
    setError('');

    const newMessages = [
      ...messages,
      { id: Date.now().toString(), role: 'user', content: userText },
    ];
    setMessages(newMessages);
    setLoading(true);

    try {
      // Pass document text as context so AI is aware of the current document
      const docText = quill ? quill.getText() : '';

      const reply = await requestAIChat({
        messages: newMessages,
        provider: appliedProvider,
        apiKey: appliedKey,
        documentContext: docText.trim() ? docText : undefined,
      });

      setMessages([
        ...newMessages,
        {
          id: (Date.now() + 1).toString(),
          role: 'assistant',
          content: reply,
        },
      ]);
    } catch (err) {
      console.error('AI Chat Error:', err);
      setError(err.message || 'Chat request failed.');
    } finally {
      setLoading(false);
    }
  };

  // Insert AI reply directly into Quill editor (triggers OT sync via source='user')
  const handleInsertToDocument = (msgId, text) => {
    if (!quill || !text) return;

    const sel = quill.getSelection();
    if (sel && sel.length > 0) {
      // Replace active selection
      quill.deleteText(sel.index, sel.length, 'user');
      quill.insertText(sel.index, text, 'user');
      quill.setSelection(sel.index + text.length, 0, 'user');
    } else {
      // Insert at current cursor index or at end
      const cursorIdx = sel ? sel.index : quill.getLength();
      quill.insertText(cursorIdx, text, 'user');
      quill.setSelection(cursorIdx + text.length, 0, 'user');
    }

    setInsertedId(msgId);
    setTimeout(() => setInsertedId(null), 2000);
  };

  // Copy AI response to clipboard
  const handleCopyText = (msgId, text) => {
    navigator.clipboard.writeText(text);
    setCopiedId(msgId);
    setTimeout(() => setCopiedId(null), 2000);
  };

  // Reset chat
  const handleClearChat = () => {
    setMessages([
      {
        id: 'welcome',
        role: 'assistant',
        content: "Chat cleared. What would you like to work on next?",
      },
    ]);
    setError('');
  };

  if (!isOpen) return null;

  return (
    <div class="fixed inset-0 z-50 flex justify-end bg-slate-950/60 backdrop-blur-xs">
      <div class="w-full max-w-md sm:max-w-lg bg-slate-900 border-l border-slate-800 h-full flex flex-col shadow-2xl animate-in slide-in-from-right duration-200">
        
        {/* Header */}
        <div class="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between bg-slate-900/95">
          <div class="flex items-center gap-2.5">
            <div class="p-2 rounded-xl bg-gradient-to-tr from-violet-600 to-indigo-500 text-white shadow-md shadow-indigo-500/20">
              <Bot class="w-5 h-5 text-white" />
            </div>
            <div>
              <h3 class="font-bold text-white text-base leading-tight">AI Assistant</h3>
              <p class="text-[11px] text-slate-400">
                Active: <span class="text-indigo-400 font-semibold uppercase">{appliedProvider}</span>
                {appliedKey ? ' (Key applied)' : appliedProvider === 'builtin' ? ' (No key needed)' : ' (No key)'}
              </p>
            </div>
          </div>

          <div class="flex items-center gap-1.5">
            <button
              onClick={handleClearChat}
              class="p-2 rounded-xl text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors"
              title="Clear chat history"
            >
              <RotateCcw class="w-4 h-4" />
            </button>
            <button
              onClick={onClose}
              class="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              title="Close"
            >
              <X class="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Model Selection & API Key Configuration Bar */}
        <form onSubmit={handleApplyConfig} class="p-3.5 bg-slate-950/90 border-b border-slate-800 space-y-2.5">
          <div class="flex items-center gap-2">
            {/* Model Selector Dropdown */}
            <div class="w-40 shrink-0">
              <select
                value={provider}
                onChange={(e) => setProvider(e.target.value)}
                class="w-full bg-slate-900 border border-slate-700 text-slate-200 text-xs rounded-xl px-2.5 py-2 font-medium focus:outline-none focus:border-indigo-500 cursor-pointer"
              >
                <option value="gemini">Google Gemini</option>
                <option value="openai">OpenAI (GPT-4o)</option>
                <option value="groq">Groq (LLaMA 3)</option>
                <option value="builtin">Built-in (Free)</option>
              </select>
            </div>

            {/* API Key Input */}
            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder={provider === 'builtin' ? 'No key needed for Built-in' : `Enter ${provider} API Key...`}
              disabled={provider === 'builtin'}
              class="flex-1 bg-slate-900 border border-slate-700 disabled:opacity-50 text-white placeholder-slate-500 text-xs rounded-xl px-3 py-2 focus:outline-none focus:border-indigo-500"
            />

            {/* Apply Button */}
            <button
              type="submit"
              class={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all shrink-0 ${
                justApplied
                  ? 'bg-emerald-600 text-white'
                  : 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-sm'
              }`}
            >
              {justApplied ? (
                <>
                  <Check class="w-3.5 h-3.5" />
                  <span>Applied!</span>
                </>
              ) : (
                <span>Apply</span>
              )}
            </button>
          </div>
        </form>

        {/* Chat Messages Conversation Area */}
        <div class="flex-1 overflow-y-auto p-4 space-y-3.5">
          {messages.map((m) => {
            const isUser = m.role === 'user';
            return (
              <div
                key={m.id}
                class={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
              >
                <div
                  class={`max-w-[88%] rounded-2xl px-4 py-3 text-xs leading-relaxed ${
                    isUser
                      ? 'bg-indigo-600 text-white rounded-br-xs shadow-md'
                      : 'bg-slate-800/80 border border-slate-700/60 text-slate-200 rounded-bl-xs shadow-sm'
                  }`}
                >
                  <div class="whitespace-pre-wrap">{m.content}</div>

                  {/* Actions for Assistant messages: Insert & Copy */}
                  {!isUser && m.id !== 'welcome' && (
                    <div class="mt-2.5 pt-2 border-t border-slate-700/50 flex items-center gap-2 text-[11px]">
                      <button
                        onClick={() => handleInsertToDocument(m.id, m.content)}
                        class="px-2.5 py-1 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 rounded-lg flex items-center gap-1 transition-colors font-medium"
                        title="Insert this response into the collaborative document"
                      >
                        {insertedId === m.id ? (
                          <>
                            <Check class="w-3 h-3 text-emerald-400" />
                            <span>Inserted!</span>
                          </>
                        ) : (
                          <>
                            <Plus class="w-3 h-3" />
                            <span>Insert to doc</span>
                          </>
                        )}
                      </button>

                      <button
                        onClick={() => handleCopyText(m.id, m.content)}
                        class="px-2 py-1 bg-slate-700/50 hover:bg-slate-700 text-slate-300 rounded-lg flex items-center gap-1 transition-colors"
                        title="Copy to clipboard"
                      >
                        {copiedId === m.id ? (
                          <>
                            <Check class="w-3 h-3 text-emerald-400" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy class="w-3 h-3" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          {/* Loading indicator */}
          {loading && (
            <div class="flex items-center gap-2 text-slate-400 text-xs py-2 px-1">
              <div class="w-4 h-4 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
              <span>AI is thinking...</span>
            </div>
          )}

          {/* Error banner */}
          {error && (
            <div class="p-3 rounded-xl bg-red-950/40 border border-red-800/50 text-red-300 text-xs flex items-center gap-2">
              <AlertCircle class="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Chat Input Bar */}
        <form onSubmit={handleSendMessage} class="p-3.5 bg-slate-900 border-t border-slate-800">
          <div class="flex items-center gap-2 bg-slate-950 border border-slate-700/80 rounded-2xl px-3 py-1.5 focus-within:border-indigo-500 transition-colors">
            <input
              ref={chatInputRef}
              type="text"
              value={inputMessage}
              onChange={(e) => setInputMessage(e.target.value)}
              placeholder="Ask AI anything about your document..."
              disabled={loading}
              class="flex-1 bg-transparent text-xs text-white placeholder-slate-500 py-1.5 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!inputMessage.trim() || loading}
              class="p-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white transition-colors"
              title="Send message"
            >
              <Send class="w-3.5 h-3.5" />
            </button>
          </div>
        </form>

      </div>
    </div>
  );
}
