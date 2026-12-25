import * as XLSX from 'xlsx';
import mammoth from 'mammoth';

/**
 * Universal local file import utility for SyncDocs.
 * Supports:
 * - Spreadsheets: .xlsx, .xls, .ods, .csv, .tsv  -> interactive Excel grid
 * - Word docs:    .docx (binary via mammoth), .doc -> formatted HTML in Quill
 * - PDFs:         .pdf                             -> inline PDF viewer
 * - Images:       .png, .jpg, .jpeg, .gif, .webp, .svg -> preview + insert into doc
 * - Markup:       .html, .htm, .md, .markdown      -> formatted HTML in Quill
 * - Code / Text:  .txt, .json, .xml, .js, .jsx, .ts, .tsx, .py, .java, .c, .cpp, .css, .sql, .yaml, .yml, .log
 */

export const ACCEPTED_IMPORT_EXTENSIONS =
  '.xlsx,.xls,.ods,.csv,.tsv,.docx,.doc,.pdf,.png,.jpg,.jpeg,.gif,.webp,.svg,.html,.htm,.md,.markdown,.txt,.json,.xml,.js,.jsx,.ts,.tsx,.py,.java,.c,.cpp,.css,.sql,.yaml,.yml,.log';

const SPREADSHEET_EXTS = new Set(['xlsx', 'xls', 'ods', 'csv', 'tsv']);
const IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg']);
const CODE_EXTS = new Set([
  'js', 'jsx', 'ts', 'tsx', 'py', 'java', 'c', 'cpp', 'h', 'css', 'sql', 'xml', 'yaml', 'yml',
]);

function stripDangerousTags(html) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  doc.querySelectorAll('script, style, iframe, object, embed, link, meta').forEach((el) => el.remove());
  doc.querySelectorAll('*').forEach((el) => {
    Array.from(el.attributes).forEach((attr) => {
      if (attr.name.toLowerCase().startsWith('on')) {
        el.removeAttribute(attr.name);
      }
    });
  });
  return doc.body ? doc.body.innerHTML : html;
}

function escapeHtml(text) {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function markdownToHtml(md) {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const htmlParts = [];
  let inCodeBlock = false;
  let codeLines = [];
  let inList = false;
  let listTag = 'ul';

  const closeList = () => {
    if (inList) {
      htmlParts.push(`</${listTag}>`);
      inList = false;
    }
  };

  const formatInline = (str) =>
    escapeHtml(str)
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*]+)\*/g, '<em>$1</em>')
      .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2">$1</a>');

  for (const line of lines) {
    if (line.trim().startsWith('```')) {
      closeList();
      if (!inCodeBlock) {
        inCodeBlock = true;
        codeLines = [];
      } else {
        inCodeBlock = false;
        htmlParts.push(`<pre>${escapeHtml(codeLines.join('\n'))}</pre>`);
      }
      continue;
    }

    if (inCodeBlock) {
      codeLines.push(line);
      continue;
    }

    const headingMatch = line.match(/^(#{1,4})\s+(.*)$/);
    if (headingMatch) {
      closeList();
      const level = headingMatch[1].length;
      htmlParts.push(`<h${level}>${formatInline(headingMatch[2])}</h${level}>`);
      continue;
    }

    const ulMatch = line.match(/^[-*]\s+(.*)$/);
    if (ulMatch) {
      if (!inList || listTag !== 'ul') {
        closeList();
        inList = true;
        listTag = 'ul';
        htmlParts.push('<ul>');
      }
      htmlParts.push(`<li>${formatInline(ulMatch[1])}</li>`);
      continue;
    }

    const olMatch = line.match(/^\d+\.\s+(.*)$/);
    if (olMatch) {
      if (!inList || listTag !== 'ol') {
        closeList();
        inList = true;
        listTag = 'ol';
        htmlParts.push('<ol>');
      }
      htmlParts.push(`<li>${formatInline(olMatch[1])}</li>`);
      continue;
    }

    const quoteMatch = line.match(/^>\s+(.*)$/);
    if (quoteMatch) {
      closeList();
      htmlParts.push(`<blockquote>${formatInline(quoteMatch[1])}</blockquote>`);
      continue;
    }

    if (line.trim() === '') {
      closeList();
      htmlParts.push('<p><br></p>');
    } else {
      closeList();
      htmlParts.push(`<p>${formatInline(line)}</p>`);
    }
  }

  closeList();
  if (inCodeBlock) {
    htmlParts.push(`<pre>${escapeHtml(codeLines.join('\n'))}</pre>`);
  }

  return htmlParts.join('');
}

function readAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

/**
 * Parses any local File object into a unified viewer payload:
 * - { type: 'spreadsheet', title, filename, sheets: [{ name, rows }] }
 * - { type: 'pdf',         title, filename, url }
 * - { type: 'image',       title, filename, dataUrl }
 * - { type: 'html',        title, filename, content }
 * - { type: 'text',        title, filename, content }
 */
export async function parseImportedFile(file) {
  if (!file) {
    throw new Error('No file selected.');
  }

  const filename = file.name || 'Imported File';
  const ext = filename.includes('.') ? filename.split('.').pop().toLowerCase() : '';
  const title = filename.replace(/\.[^/.]+$/, '').trim() || 'Imported File';

  // 1. Excel / Spreadsheets (.xlsx, .xls, .ods, .csv, .tsv)
  if (SPREADSHEET_EXTS.has(ext)) {
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: 'array' });
    const sheets = workbook.SheetNames.map((name) => {
      const ws = workbook.Sheets[name];
      const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
      return {
        name,
        rows: rows.length > 0 ? rows : [['', '', '']],
      };
    });
    return {
      type: 'spreadsheet',
      title,
      filename,
      sheets,
    };
  }

  // 2. PDF (.pdf)
  if (ext === 'pdf' || file.type === 'application/pdf') {
    const url = URL.createObjectURL(file);
    return {
      type: 'pdf',
      title,
      filename,
      url,
    };
  }

  // 3. Images (.png, .jpg, .jpeg, .gif, .webp, .svg)
  if (IMAGE_EXTS.has(ext) || file.type.startsWith('image/')) {
    const dataUrl = await readAsDataUrl(file);
    return {
      type: 'image',
      title,
      filename,
      dataUrl,
    };
  }

  // 4. Word Documents (.docx / .doc)
  if (ext === 'docx' || ext === 'doc') {
    const buffer = await file.arrayBuffer();
    const bytes = new Uint8Array(buffer.slice(0, 4));
    const isZipBinary = bytes[0] === 0x50 && bytes[1] === 0x4b;

    if (isZipBinary || ext === 'docx') {
      try {
        const result = await mammoth.convertToHtml({ arrayBuffer: buffer });
        return {
          type: 'html',
          title,
          filename,
          content: stripDangerousTags(result.value || ''),
        };
      } catch (err) {
        console.warn('Mammoth DOCX parse warning, falling back to text check:', err);
      }
    }

    const rawText = await file.text();
    if (/<\s*(html|body|p|h1|h2|div)\b/i.test(rawText)) {
      return {
        type: 'html',
        title,
        filename,
        content: stripDangerousTags(rawText),
      };
    }

    return {
      type: 'text',
      title,
      filename,
      content: rawText,
    };
  }

  // 5. HTML (.html, .htm)
  const rawText = await file.text();
  if (ext === 'html' || ext === 'htm') {
    return {
      type: 'html',
      title,
      filename,
      content: stripDangerousTags(rawText),
    };
  }

  // 6. Markdown (.md, .markdown)
  if (ext === 'md' || ext === 'markdown') {
    return {
      type: 'html',
      title,
      filename,
      content: markdownToHtml(rawText),
    };
  }

  // 7. JSON (pretty-printed in code block)
  if (ext === 'json') {
    let formatted = rawText;
    try {
      formatted = JSON.stringify(JSON.parse(rawText), null, 2);
    } catch {
      // keep raw text if invalid JSON
    }
    return {
      type: 'html',
      title,
      filename,
      content: `<pre>${escapeHtml(formatted)}</pre>`,
    };
  }

  // 8. Code files (rendered cleanly in a code block)
  if (CODE_EXTS.has(ext)) {
    return {
      type: 'html',
      title,
      filename,
      content: `<pre>${escapeHtml(rawText)}</pre>`,
    };
  }

  // 9. Default: plain text (.txt, .log, or any other text file)
  return {
    type: 'text',
    title,
    filename,
    content: rawText,
  };
}
