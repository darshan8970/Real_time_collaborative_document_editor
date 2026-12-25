const express = require('express');
const aiService = require('../services/aiService');

const router = express.Router();

/**
 * POST /api/ai/autocomplete
 * LLM-based inline autocomplete suggestion
 */
router.post('/autocomplete', async (req, res) => {
  try {
    const { prefix, suffix, title, provider, apiKey } = req.body;
    const result = await aiService.autocomplete({
      prefix: prefix || '',
      suffix: suffix || '',
      title: title || '',
      provider,
      apiKey,
    });
    return res.json(result);
  } catch (err) {
    console.error('Error in /api/ai/autocomplete:', err.message);
    return res.status(500).json({
      error: 'Autocomplete failed',
      message: err.message,
    });
  }
});

/**
 * POST /api/ai/grammar-check
 * Detects grammar, spelling, and phrasing suggestions
 */
router.post('/grammar-check', async (req, res) => {
  try {
    const { text, provider, apiKey } = req.body;
    const result = await aiService.checkGrammar({
      text: text || '',
      provider,
      apiKey,
    });
    return res.json(result);
  } catch (err) {
    console.error('Error in /api/ai/grammar-check:', err.message);
    return res.status(500).json({
      error: 'Grammar check failed',
      message: err.message,
    });
  }
});

/**
 * POST /api/ai/rewrite
 * Rewrites, polishes, condenses, expands, or executes custom prompts
 */
router.post('/rewrite', async (req, res) => {
  try {
    const { text, action, customPrompt, provider, apiKey } = req.body;
    const result = await aiService.rewriteText({
      text: text || '',
      action: action || 'improve',
      customPrompt: customPrompt || '',
      provider,
      apiKey,
    });
    return res.json(result);
  } catch (err) {
    console.error('Error in /api/ai/rewrite:', err.message);
    return res.status(500).json({
      error: 'Rewrite failed',
      message: err.message,
    });
  }
});

/**
 * POST /api/ai/chat
 * Conversational AI chatbot with document context
 */
router.post('/chat', async (req, res) => {
  try {
    const { messages, provider, apiKey, documentContext } = req.body;
    const result = await aiService.chat({
      messages: messages || [],
      provider,
      apiKey,
      documentContext: documentContext || '',
    });
    return res.json(result);
  } catch (err) {
    console.error('Error in /api/ai/chat:', err.message);
    return res.status(500).json({
      error: 'Chat failed',
      message: err.message,
    });
  }
});

module.exports = router;
