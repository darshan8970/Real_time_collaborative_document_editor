/**
 * AI Service for Real-Time Collaborative Document Editor
 * Supports: Google Gemini, OpenAI, Groq, and a High-Quality Built-in Smart Fallback Engine.
 */

// Common grammar/spelling rules and patterns for the built-in intelligent engine
const COMMON_GRAMMAR_RULES = [
  {
    regex: /\b(their|there|they're)\b/gi,
    validator: (match, before, after) => {
      const lower = match.toLowerCase();
      const nextWord = after.trim().split(/\s+/)[0]?.toLowerCase() || '';
      // "their is" or "their are" -> "there is" / "there are"
      if (lower === 'their' && /^(is|are|was|were|will|has|have|had|seems|exists)\b/.test(nextWord)) {
        return {
          suggestion: match[0] === 'T' ? 'There' : 'there',
          type: 'grammar',
          message: `Use 'there' to refer to a place or existence, instead of possessive 'their'.`
        };
      }
      // "they're book" / "they're car" (followed by noun) -> "their"
      if (lower === "they're" && /^(car|house|book|work|team|code|system|project|idea|data|document|computer)\b/.test(nextWord)) {
        return {
          suggestion: match[0] === 'T' ? 'Their' : 'their',
          type: 'grammar',
          message: `Use possessive 'their' instead of the contraction 'they're' (they are).`
        };
      }
      return null;
    }
  },
  {
    regex: /\b(its|it's)\b/gi,
    validator: (match, before, after) => {
      const lower = match.toLowerCase();
      const nextWord = after.trim().split(/\s+/)[0]?.toLowerCase() || '';
      // "it's" followed by noun -> possessive "its"
      if (lower === "it's" && /^(feature|color|version|state|speed|name|value|performance|implementation)\b/.test(nextWord)) {
        return {
          suggestion: match[0] === 'I' ? 'Its' : 'its',
          type: 'grammar',
          message: `'Its' is possessive. 'It's' is a contraction for 'it is'.`
        };
      }
      // "its" followed by verb/adjective -> "it's"
      if (lower === 'its' && /^(a|an|the|very|important|working|running|crucial|essential|great|easy|hard)\b/.test(nextWord)) {
        return {
          suggestion: match[0] === 'I' ? "It's" : "it's",
          type: 'grammar',
          message: `Use the contraction \"it's\" (it is) here.`
        };
      }
      return null;
    }
  },
  {
    regex: /\b(your|you're)\b/gi,
    validator: (match, before, after) => {
      const lower = match.toLowerCase();
      const nextWord = after.trim().split(/\s+/)[0]?.toLowerCase() || '';
      if (lower === 'your' && /^(welcome|going|right|doing|invited|able|expected|allowed)\b/.test(nextWord)) {
        return {
          suggestion: match[0] === 'Y' ? "You're" : "you're",
          type: 'grammar',
          message: `Use \"you're\" (contraction for 'you are') instead of possessive \"your\".`
        };
      }
      return null;
    }
  },
  {
    regex: /\b(then|than)\b/gi,
    validator: (match, before, after) => {
      const lower = match.toLowerCase();
      const prevWord = before.trim().split(/\s+/).pop()?.toLowerCase() || '';
      if (lower === 'then' && /^(better|faster|smarter|more|less|greater|worse|easier|higher|lower|rather)\b/.test(prevWord)) {
        return {
          suggestion: match[0] === 'T' ? 'Than' : 'than',
          type: 'grammar',
          message: `Use 'than' for comparisons instead of 'then' (time indicator).`
        };
      }
      return null;
    }
  },
  {
    regex: /\b(could|should|would)\s+of\b/gi,
    validator: (match) => {
      const parts = match.split(/\s+/);
      return {
        suggestion: `${parts[0]} have`,
        type: 'grammar',
        message: `Replace '${match}' with '${parts[0]} have'.`
      };
    }
  },
  {
    regex: /\b(affect|effect)\b/gi,
    validator: (match, before, after) => {
      const prevWord = before.trim().split(/\s+/).pop()?.toLowerCase() || '';
      const lower = match.toLowerCase();
      if (lower === 'effect' && /^(will|can|could|should|to|would|might|may)\b/.test(prevWord)) {
        return {
          suggestion: match[0] === 'E' ? 'Affect' : 'affect',
          type: 'grammar',
          message: `'Affect' is usually a verb (to influence), while 'effect' is usually a noun (a result).`
        };
      }
      return null;
    }
  },
  {
    regex: /\b(\w+)\s+\1\b/gi,
    validator: (match, before, after) => {
      const word = match.split(/\s+/)[0];
      // Skip intentional repeats like "had had"
      if (word.toLowerCase() === 'had') return null;
      return {
        suggestion: word,
        type: 'grammar',
        message: `Duplicate consecutive word '${word}' detected.`
      };
    }
  }
];

// Common typo corrections dictionary
const COMMON_TYPOS = {
  'teh': 'the',
  'recieve': 'receive',
  'recieved': 'received',
  'seperate': 'separate',
  'definately': 'definitely',
  'occured': 'occurred',
  'untill': 'until',
  'tommorrow': 'tomorrow',
  'alot': 'a lot',
  'colaberative': 'collaborative',
  'colaborative': 'collaborative',
  'documnt': 'document',
  'grammer': 'grammar',
  'suggesion': 'suggestion',
  'actualy': 'actually',
  'beleive': 'believe',
  'accomodate': 'accommodate',
  'wierd': 'weird',
  'calender': 'calendar',
  'begining': 'beginning',
  'goverment': 'government',
  'enviroment': 'environment',
  'neccessary': 'necessary',
  'knowlege': 'knowledge',
  'reponsive': 'responsive',
  'synchronise': 'synchronize',
  'databse': 'database'
};

// Clarity & Conciseness suggestions
const WORDY_PHRASES = {
  'in order to': 'to',
  'at this point in time': 'currently',
  'due to the fact that': 'because',
  'a large number of': 'many',
  'utilize': 'use',
  'prior to': 'before',
  'subsequent to': 'after',
  'in the event that': 'if',
  'with regards to': 'regarding'
};

class AIService {
  /**
   * Determine effective provider & API key
   */
  getCredentials(requestedProvider, clientKey) {
    const provider = requestedProvider || process.env.AI_PROVIDER || 'builtin';
    let apiKey = clientKey;

    if (!apiKey) {
      if (provider === 'gemini') apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
      else if (provider === 'openai') apiKey = process.env.OPENAI_API_KEY;
      else if (provider === 'groq') apiKey = process.env.GROQ_API_KEY;
    }

    return { provider, apiKey };
  }

  /**
   * 1. Inline LLM-based Autocomplete
   */
  async autocomplete({ prefix = '', suffix = '', title = '', provider: reqProvider, apiKey: reqKey }) {
    const { provider, apiKey } = this.getCredentials(reqProvider, reqKey);

    if (provider === 'gemini' && apiKey) {
      try {
        return await this.autocompleteGemini(prefix, suffix, title, apiKey);
      } catch (err) {
        console.warn('Gemini autocomplete error, falling back to smart engine:', err.message);
      }
    } else if (provider === 'openai' && apiKey) {
      try {
        return await this.autocompleteOpenAI(prefix, suffix, title, apiKey);
      } catch (err) {
        console.warn('OpenAI autocomplete error, falling back to smart engine:', err.message);
      }
    } else if (provider === 'groq' && apiKey) {
      try {
        return await this.autocompleteGroq(prefix, suffix, title, apiKey);
      } catch (err) {
        console.warn('Groq autocomplete error, falling back to smart engine:', err.message);
      }
    }

    // Default: High-Quality Built-in Smart Autocomplete Engine
    return this.autocompleteBuiltin(prefix, suffix, title);
  }

  /**
   * 2. Grammar & Style Checker
   */
  async checkGrammar({ text = '', provider: reqProvider, apiKey: reqKey }) {
    if (!text || text.trim().length === 0) return { suggestions: [] };

    const { provider, apiKey } = this.getCredentials(reqProvider, reqKey);

    if (provider === 'gemini' && apiKey) {
      try {
        const result = await this.checkGrammarGemini(text, apiKey);
        if (result && Array.isArray(result.suggestions)) return result;
      } catch (err) {
        console.warn('Gemini grammar check error, falling back to smart engine:', err.message);
      }
    } else if (provider === 'openai' && apiKey) {
      try {
        const result = await this.checkGrammarOpenAI(text, apiKey);
        if (result && Array.isArray(result.suggestions)) return result;
      } catch (err) {
        console.warn('OpenAI grammar check error, falling back to smart engine:', err.message);
      }
    }

    // Fallback: Smart Built-in Grammar & Spelling Engine
    return this.checkGrammarBuiltin(text);
  }

  /**
   * 3. AI Rewrite / Polish / Expand / Summarize / Custom Prompt
   */
  async rewriteText({ text = '', action = 'improve', customPrompt = '', provider: reqProvider, apiKey: reqKey }) {
    const { provider, apiKey } = this.getCredentials(reqProvider, reqKey);

    if (provider === 'gemini' && apiKey) {
      try {
        return await this.rewriteGemini(text, action, customPrompt, apiKey);
      } catch (err) {
        console.warn('Gemini rewrite error, falling back to smart engine:', err.message);
      }
    } else if (provider === 'openai' && apiKey) {
      try {
        return await this.rewriteOpenAI(text, action, customPrompt, apiKey);
      } catch (err) {
        console.warn('OpenAI rewrite error, falling back to smart engine:', err.message);
      }
    }

    // Fallback: Smart Built-in Text Polishing Engine
    return this.rewriteBuiltin(text, action, customPrompt);
  }

  /**
   * 4. Chat Assistant
   */
  async chat({ messages = [], provider: reqProvider, apiKey: reqKey, documentContext = '' }) {
    const { provider, apiKey } = this.getCredentials(reqProvider, reqKey);

    if (provider === 'gemini' && apiKey) {
      try {
        return await this.chatGemini(messages, documentContext, apiKey);
      } catch (err) {
        console.warn('Gemini chat error:', err.message);
        throw err;
      }
    } else if (provider === 'openai' && apiKey) {
      try {
        return await this.chatOpenAI(messages, documentContext, apiKey);
      } catch (err) {
        console.warn('OpenAI chat error:', err.message);
        throw err;
      }
    } else if (provider === 'groq' && apiKey) {
      try {
        return await this.chatGroq(messages, documentContext, apiKey);
      } catch (err) {
        console.warn('Groq chat error:', err.message);
        throw err;
      }
    }

    // Default: Smart Built-in Chat Engine
    return this.chatBuiltin(messages, documentContext);
  }

  // ==========================================
  // GEMINI API INTEGRATIONS (Native Fetch)
  // ==========================================

  async autocompleteGemini(prefix, suffix, title, apiKey) {
    const prompt = `You are a real-time smart autocomplete writing assistant.
Document Title: "${title || 'Collaborative Document'}"
Text before cursor:
"""${prefix.slice(-500)}"""
Text after cursor:
"""${suffix.slice(0, 200)}"""

Task: Complete the sentence or continue writing the next few words naturally.
Rules:
- Output ONLY the completion text that continues seamlessly from the text before cursor.
- Do NOT repeat the preceding text.
- Do NOT include markdown code blocks, quotes, or conversational explanations.
- Keep it concise (1 to 20 words maximum).`;

    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.3,
          maxOutputTokens: 50,
          stopSequences: ['\n\n']
        }
      })
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Gemini API error (${response.status}): ${errText}`);
    }

    const data = await response.json();
    let completion = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
    completion = completion.trimStart();

    return { completion, provider: 'gemini' };
  }

  async checkGrammarGemini(text, apiKey) {
    const prompt = `You are an expert English grammar, spelling, and style editor.
Analyze the following document text and identify errors (spelling, grammar, punctuation, wordiness).
Return ONLY a valid JSON object with the following schema:
{
  "suggestions": [
    {
      "id": "g-1",
      "original": "exact error text",
      "suggestion": "corrected text",
      "type": "grammar" | "spelling" | "style",
      "message": "Brief clear explanation",
      "startIndex": number (0-based character index in the text),
      "endIndex": number (0-based end character index)
    }
  ]
}

Document Text:
"""
${text}
"""

Rules:
- Output pure JSON only. No markdown fences, no commentary.
- Ensure startIndex and endIndex accurately match the substring of 'original' in the Document Text.`;

    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.1, responseMimeType: 'application/json' }
      })
    });

    if (!response.ok) throw new Error(`Gemini status ${response.status}`);
    const data = await response.json();
    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
    const parsed = JSON.parse(rawText.replace(/^```json\s*/, '').replace(/\s*```$/, ''));
    return { suggestions: parsed.suggestions || [], provider: 'gemini' };
  }

  async rewriteGemini(text, action, customPrompt, apiKey) {
    let actionInstruction = 'Rewrite and polish this text for maximum clarity and professionalism.';
    if (action === 'concise') actionInstruction = 'Make this text significantly more concise, direct, and punchy.';
    if (action === 'expand') actionInstruction = 'Elaborate and expand on this text with thoughtful details, explanations, and structure.';
    if (action === 'summarize') actionInstruction = 'Provide a high-impact, bulleted or cohesive executive summary of this text.';
    if (action === 'custom') actionInstruction = customPrompt || 'Improve this text.';

    const prompt = `Task: ${actionInstruction}\n\nOriginal Text:\n"""\n${text}\n"""\n\nOutput only the rewritten text directly without conversational intro.`;

    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.5 }
      })
    });

    if (!response.ok) throw new Error(`Gemini status ${response.status}`);
    const data = await response.json();
    const result = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';
    return { result, original: text, provider: 'gemini' };
  }

  async chatGemini(messages, documentContext, apiKey) {
    const systemPrompt = `You are a helpful, concise AI writing assistant embedded in a collaborative document editor.
Help the user draft, rewrite, summarize, brainstorm, format, and answer questions about their document.
Keep answers clear, well-structured, and directly useful.`;

    const contents = [];
    if (documentContext && documentContext.trim()) {
      contents.push({
        role: 'user',
        parts: [{ text: `${systemPrompt}\n\nHere is the current document text for context:\n"""\n${documentContext.slice(0, 4000)}\n"""` }]
      });
      contents.push({
        role: 'model',
        parts: [{ text: "Got it! I have reviewed your document context. How can I help you today?" }]
      });
    }

    for (const m of messages) {
      contents.push({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }]
      });
    }

    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents,
        generationConfig: {
          temperature: 0.7,
          maxOutputTokens: 1200,
        }
      })
    });

    if (!response.ok) {
      const errText = await response.text();
      let parsedMsg = errText;
      try {
        const parsed = JSON.parse(errText);
        parsedMsg = parsed.error?.message || errText;
      } catch (e) {}
      throw new Error(`Gemini Error: ${parsedMsg}`);
    }

    const data = await response.json();
    const reply = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';
    return { reply, provider: 'gemini' };
  }

  // ==========================================
  // OPENAI & GROQ INTEGRATIONS
  // ==========================================

  async autocompleteOpenAI(prefix, suffix, title, apiKey, baseUrl = 'https://api.openai.com/v1') {
    const prompt = `Document Title: "${title || 'Collaborative Document'}"\nPreceding Text: """${prefix.slice(-500)}"""\nFollowing Text: """${suffix.slice(0, 200)}"""\nTask: Output the next 1-20 words to naturally continue the preceding text. Return ONLY the continuation words without quotes.`;

    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.3,
        max_tokens: 50
      })
    });

    if (!response.ok) throw new Error(`OpenAI error: ${response.status}`);
    const data = await response.json();
    return {
      completion: data.choices?.[0]?.message?.content?.trimStart() || '',
      provider: 'openai'
    };
  }

  async checkGrammarOpenAI(text, apiKey, baseUrl = 'https://api.openai.com/v1') {
    const prompt = `Check grammar, spelling, and style for this text:\n"""\n${text}\n"""\nReturn JSON: {"suggestions": [{"id": "1", "original": "...", "suggestion": "...", "type": "grammar"|"spelling"|"style", "message": "...", "startIndex": 0, "endIndex": 5}]}`;

    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        messages: [{ role: 'user', content: prompt }],
        response_format: { type: 'json_object' }
      })
    });

    if (!response.ok) throw new Error(`OpenAI error: ${response.status}`);
    const data = await response.json();
    const parsed = JSON.parse(data.choices?.[0]?.message?.content || '{}');
    return { suggestions: parsed.suggestions || [], provider: 'openai' };
  }

  async rewriteOpenAI(text, action, customPrompt, apiKey, baseUrl = 'https://api.openai.com/v1') {
    let instruction = `Rewrite: ${action}. ${customPrompt || ''}`;
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        messages: [
          { role: 'system', content: 'You are an elite writing assistant. Return only rewritten text.' },
          { role: 'user', content: `${instruction}\n\n${text}` }
        ]
      })
    });

    if (!response.ok) throw new Error(`OpenAI status ${response.status}`);
    const data = await response.json();
    return {
      result: data.choices?.[0]?.message?.content?.trim() || '',
      original: text,
      provider: 'openai'
    };
  }

  async autocompleteGroq(prefix, suffix, title, apiKey) {
    return this.autocompleteOpenAI(prefix, suffix, title, apiKey, 'https://api.groq.com/openai/v1');
  }

  async chatOpenAI(messages, documentContext, apiKey, baseUrl = 'https://api.openai.com/v1', model = 'gpt-4o-mini') {
    const systemContent = `You are a helpful, concise AI writing assistant inside a collaborative document editor.
Help the user write, edit, rewrite, summarize, or answer questions.${
      documentContext && documentContext.trim()
        ? `\n\nCurrent Document Content:\n"""\n${documentContext.slice(0, 4000)}\n"""`
        : ''
    }`;

    const formattedMessages = [
      { role: 'system', content: systemContent },
      ...messages.map((m) => ({ role: m.role, content: m.content }))
    ];

    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model,
        messages: formattedMessages,
        temperature: 0.7,
      })
    });

    if (!response.ok) {
      const errText = await response.text();
      let parsedMsg = errText;
      try {
        const parsed = JSON.parse(errText);
        parsedMsg = parsed.error?.message || errText;
      } catch (e) {}
      throw new Error(`API Error: ${parsedMsg}`);
    }

    const data = await response.json();
    const reply = data.choices?.[0]?.message?.content?.trim() || '';
    return { reply, provider: baseUrl.includes('groq') ? 'groq' : 'openai' };
  }

  async chatGroq(messages, documentContext, apiKey) {
    return this.chatOpenAI(messages, documentContext, apiKey, 'https://api.groq.com/openai/v1', 'llama-3.1-8b-instant');
  }

  // ==========================================
  // BUILT-IN SMART LINGUISTIC FALLBACK ENGINE
  // ==========================================

  autocompleteBuiltin(prefix = '', suffix = '', title = '') {
    const trimmed = prefix.trimEnd();
    if (!trimmed) {
      return {
        completion: 'This document provides a comprehensive overview of our project goals and architecture.',
        provider: 'builtin'
      };
    }

    const lastSentence = trimmed.split(/[.?!]\s+/).pop() || trimmed;
    const words = lastSentence.trim().split(/\s+/);
    const lastWord = (words[words.length - 1] || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const prevWord = (words[words.length - 2] || '').toLowerCase().replace(/[^a-z0-9]/g, '');

    // Contextual intelligent suggestions
    const patterns = [
      {
        match: () => /^(in|with)\s+(regard|respect)\s+to$/i.test(lastSentence),
        text: ' the collaborative editing architecture and real-time synchronization requirements.'
      },
      {
        match: () => /^(real-time|collaborative|document|editor)\b/i.test(lastWord),
        text: ' synchronization allows multiple users to edit concurrently without conflict.'
      },
      {
        match: () => /^(the|this)\s+(project|system|feature|architecture)\b/i.test(`${prevWord} ${lastWord}`),
        text: ' is designed to deliver high performance, low latency, and guaranteed data consistency.'
      },
      {
        match: () => /^(we|we've|users)\s+(can|will|should|are able to)\b/i.test(`${prevWord} ${lastWord}`),
        text: ' collaborate seamlessly across distributed devices in real time.'
      },
      {
        match: () => /^(operational|ot)\b/i.test(lastWord),
        text: ' transformation ensures convergence and prevents edit collisions across clients.'
      },
      {
        match: () => /^(for|as|such)\s+example\b/i.test(`${prevWord} ${lastWord}`),
        text: ', when two editors modify adjacent paragraphs simultaneously.'
      },
      {
        match: () => /^(in|to)\s+(conclusion|summary)\b/i.test(`${prevWord} ${lastWord}`),
        text: ', the AI writing assistant significantly boosts collaborative productivity.'
      },
      {
        match: () => /^(key|main)\s+(features|benefits|goals)\b/i.test(`${prevWord} ${lastWord}`),
        text: ' include live presence tracking, operational transformation, and instant AI autocomplete.'
      },
      {
        match: () => lastWord === 'because',
        text: ' it minimizes merge conflicts and enhances team workflows.'
      },
      {
        match: () => lastWord === 'however',
        text: ', edge cases such as offline reconnections are handled smoothly.'
      },
      {
        match: () => lastWord === 'furthermore',
        text: ', the LLM-powered assistant provides instantaneous inline suggestions.'
      }
    ];

    for (const p of patterns) {
      if (p.match()) {
        const needsSpace = !prefix.endsWith(' ');
        return {
          completion: (needsSpace ? ' ' : '') + p.text.trimStart(),
          provider: 'builtin'
        };
      }
    }

    // Generic natural completions based on document flow
    const naturalCompletions = [
      ' to ensure seamless real-time collaboration.',
      ' and automatically synchronizes updates across all active sessions.',
      ' with high availability, secure authentication, and persistent cloud storage.',
      ' while maintaining zero data loss across concurrent edits.'
    ];

    const idx = Math.abs(words.length) % naturalCompletions.length;
    const needsSpace = !prefix.endsWith(' ');
    return {
      completion: (needsSpace ? ' ' : '') + naturalCompletions[idx].trimStart(),
      provider: 'builtin'
    };
  }

  checkGrammarBuiltin(text) {
    const suggestions = [];
    let issueCounter = 1;

    // 1. Check Typos & Misspellings
    const wordRegex = /\b[a-zA-Z']+\b/g;
    let match;
    while ((match = wordRegex.exec(text)) !== null) {
      const originalWord = match[0];
      const lower = originalWord.toLowerCase();
      if (COMMON_TYPOS[lower]) {
        let suggestion = COMMON_TYPOS[lower];
        // Preserve case
        if (originalWord[0] === originalWord[0].toUpperCase()) {
          suggestion = suggestion.charAt(0).toUpperCase() + suggestion.slice(1);
        }
        suggestions.push({
          id: `sp-${issueCounter++}`,
          original: originalWord,
          suggestion,
          type: 'spelling',
          message: `Possible spelling error. Did you mean "${suggestion}"?`,
          startIndex: match.index,
          endIndex: match.index + originalWord.length
        });
      }
    }

    // 2. Check Contextual Grammar Rules
    for (const rule of COMMON_GRAMMAR_RULES) {
      let rMatch;
      const regex = new RegExp(rule.regex.source, rule.regex.flags);
      while ((rMatch = regex.exec(text)) !== null) {
        const original = rMatch[0];
        const startIndex = rMatch.index;
        const endIndex = startIndex + original.length;
        const before = text.slice(Math.max(0, startIndex - 40), startIndex);
        const after = text.slice(endIndex, Math.min(text.length, endIndex + 40));

        const result = rule.validator(original, before, after);
        if (result) {
          suggestions.push({
            id: `gr-${issueCounter++}`,
            original,
            suggestion: result.suggestion,
            type: result.type,
            message: result.message,
            startIndex,
            endIndex
          });
        }
      }
    }

    // 3. Check Wordiness / Style
    for (const [phrase, replacement] of Object.entries(WORDY_PHRASES)) {
      const pRegex = new RegExp(`\\b${phrase}\\b`, 'gi');
      let pMatch;
      while ((pMatch = pRegex.exec(text)) !== null) {
        suggestions.push({
          id: `st-${issueCounter++}`,
          original: pMatch[0],
          suggestion: replacement,
          type: 'style',
          message: `Consider more concise phrasing: "${replacement}".`,
          startIndex: pMatch.index,
          endIndex: pMatch.index + pMatch[0].length
        });
      }
    }

    // 4. Check Lowercase Sentence Start
    const sentenceRegex = /(?:^|[.!?]\s+)([a-z])/g;
    let sMatch;
    while ((sMatch = sentenceRegex.exec(text)) !== null) {
      const letter = sMatch[1];
      const letterIndex = sMatch.index + sMatch[0].length - 1;
      suggestions.push({
        id: `cap-${issueCounter++}`,
        original: letter,
        suggestion: letter.toUpperCase(),
        type: 'grammar',
        message: `Capitalize the first letter of a sentence.`,
        startIndex: letterIndex,
        endIndex: letterIndex + 1
      });
    }

    return {
      suggestions,
      provider: 'builtin'
    };
  }

  rewriteBuiltin(text, action, customPrompt) {
    if (!text || text.trim().length === 0) {
      return { result: '', original: text, provider: 'builtin' };
    }

    let result = text.trim();

    if (action === 'concise') {
      // Replace wordy phrases and trim fillers
      for (const [phrase, replacement] of Object.entries(WORDY_PHRASES)) {
        const regex = new RegExp(`\\b${phrase}\\b`, 'gi');
        result = result.replace(regex, replacement);
      }
      result = result.replace(/\b(actually|basically|really|simply|quite|virtually)\b/gi, '').replace(/\s{2,}/g, ' ');
    } else if (action === 'expand') {
      result = `${result}\n\nIn addition, this approach facilitates higher developer velocity, continuous real-time synchronization, and robust error recovery across distributed clients.`;
    } else if (action === 'summarize') {
      const sentences = result.split(/(?<=[.!?])\s+/).filter(Boolean);
      result = `Executive Summary:\n• ${sentences.slice(0, 3).join('\n• ')}`;
    } else {
      // Default: Clean and polish
      result = result
        .replace(/\s+/g, ' ')
        .replace(/\s+([.,!?:;])/g, '$1')
        .replace(/([.,!?])(?=[a-zA-Z])/g, '$1 ');
      // Capitalize first letter
      result = result.charAt(0).toUpperCase() + result.slice(1);
    }

    return { result, original: text, provider: 'builtin' };
  }

  chatBuiltin(messages, documentContext) {
    const lastMsg = messages[messages.length - 1]?.content || '';
    const lower = lastMsg.toLowerCase();

    if (/summarize|summary/i.test(lower)) {
      if (documentContext && documentContext.trim()) {
        const sentences = documentContext.trim().split(/(?<=[.!?])\s+/).filter(Boolean);
        return {
          reply: `Here is an executive summary of your document:\n\n• ${sentences.slice(0, 3).join('\n• ')}`,
          provider: 'builtin'
        };
      }
      return {
        reply: "To summarize, please add some text into your document first, or paste the text you want me to summarize!",
        provider: 'builtin'
      };
    }

    if (/improve|rewrite|polish/i.test(lower)) {
      if (documentContext && documentContext.trim()) {
        const polished = this.rewriteBuiltin(documentContext.slice(0, 1000), 'improve');
        return {
          reply: `Here is an improved version of your text:\n\n${polished.result}`,
          provider: 'builtin'
        };
      }
      return {
        reply: "Please paste the text you would like me to improve, or select text in your document.",
        provider: 'builtin'
      };
    }

    if (/hello|hi|hey/i.test(lower)) {
      return {
        reply: "Hello! I am your AI writing assistant. Select your provider (Gemini, OpenAI, or Groq) above, enter your API key, and click Apply to chat with full AI capabilities!",
        provider: 'builtin'
      };
    }

    return {
      reply: `I received your prompt: "${lastMsg}". To unlock real-time LLM generative responses, select Gemini, OpenAI, or Groq above, enter your API key, and click Apply.`,
      provider: 'builtin'
    };
  }
}

module.exports = new AIService();
