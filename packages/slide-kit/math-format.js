/**
 * Lesson Studio · Zero-Dependency Math Formatting & Offline KaTeX Fallback (math-format.js)
 *
 * Renders inline (`\(...\)`) and display (`$$...$$`) LaTeX formulas into crisp typographic
 * HTML/CSS (`<span class="ls-math">...</span>`) whenever KaTeX is unavailable or still
 * loading, preventing raw LaTeX tokens (`\frac`, `\sqrt`, `$$`) from ever flashing on stage.
 *
 * Pure ES Module · Zero External Dependencies.
 */

const GREEK_AND_SYMBOLS = Object.freeze({
  alpha: 'α',
  beta: 'β',
  gamma: 'γ',
  delta: 'δ',
  Delta: 'Δ',
  epsilon: 'ε',
  varepsilon: 'ε',
  zeta: 'ζ',
  eta: 'η',
  theta: 'θ',
  vartheta: 'ϑ',
  Theta: 'Θ',
  iota: 'ι',
  kappa: 'κ',
  lambda: 'λ',
  Lambda: 'Λ',
  mu: 'μ',
  nu: 'ν',
  xi: 'ξ',
  Xi: 'Ξ',
  pi: 'π',
  Pi: 'Π',
  rho: 'ρ',
  sigma: 'σ',
  Sigma: 'Σ',
  tau: 'τ',
  upsilon: 'υ',
  phi: 'φ',
  varphi: 'φ',
  Phi: 'Φ',
  chi: 'χ',
  psi: 'ψ',
  Psi: 'Ψ',
  omega: 'ω',
  Omega: 'Ω',
  cdot: '·',
  times: '×',
  div: '÷',
  pm: '±',
  mp: '∓',
  approx: '≈',
  sim: '∼',
  equiv: '≡',
  neq: '≠',
  ne: '≠',
  le: '≤',
  leq: '≤',
  ge: '≥',
  geq: '≥',
  ll: '≪',
  gg: '≫',
  infty: '∞',
  propto: '∝',
  partial: '∂',
  nabla: '∇',
  sum: '∑',
  prod: '∏',
  int: '∫',
  to: '→',
  rightarrow: '→',
  leftarrow: '←',
  leftrightarrow: '↔',
  Rightarrow: '⇒',
  Leftarrow: '⇐',
  Leftrightarrow: '⇔',
  degree: '°',
  circ: '°',
  prime: '′',
  ldots: '…',
  cdots: '⋯',
  quad: '\u2003',
  qquad: '\u2003\u2003',
  enspace: '\u2002',
  thinspace: '\u2009',
});

function escHtml(str) {
  return String(str ?? '').replace(/[&<>"]/g, (ch) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]
  ));
}

function readBalancedGroup(src, startIdx, openCh = '{', closeCh = '}') {
  let i = startIdx;
  while (i < src.length && /\s/.test(src[i])) i += 1;
  if (i >= src.length) return { content: '', nextIdx: i };
  if (src[i] !== openCh) {
    // Single token argument (e.g., \frac12 or f_n or \sqrt x)
    if (src[i] === '\\') {
      let j = i + 1;
      if (j < src.length && /[A-Za-z]/.test(src[j])) {
        while (j < src.length && /[A-Za-z]/.test(src[j])) j += 1;
      } else if (j < src.length) {
        j += 1;
      }
      return { content: src.slice(i, j), nextIdx: j };
    }
    return { content: src[i], nextIdx: i + 1 };
  }
  let depth = 0;
  const contentStart = i + 1;
  for (let j = i; j < src.length; j += 1) {
    if (src[j] === '\\' && j + 1 < src.length) {
      j += 1;
      continue;
    }
    if (src[j] === openCh) depth += 1;
    else if (src[j] === closeCh) {
      depth -= 1;
      if (depth === 0) {
        return { content: src.slice(contentStart, j), nextIdx: j + 1 };
      }
    }
  }
  return { content: src.slice(contentStart), nextIdx: src.length };
}

function parseTexFragment(raw) {
  const src = String(raw ?? '').trim();
  let out = '';
  let i = 0;

  while (i < src.length) {
    const ch = src[i];

    // Whitespace
    if (/\s/.test(ch)) {
      while (i < src.length && /\s/.test(src[i])) i += 1;
      if (out && !out.endsWith(' ') && !out.endsWith('>')) out += ' ';
      continue;
    }

    // Braced group
    if (ch === '{') {
      const grp = readBalancedGroup(src, i, '{', '}');
      out += parseTexFragment(grp.content);
      i = grp.nextIdx;
      continue;
    }

    // Backslash commands
    if (ch === '\\') {
      const nextCh = src[i + 1] || '';
      if (nextCh === ',' || nextCh === ':') {
        out += '\u2009';
        i += 2;
        continue;
      }
      if (nextCh === ';') {
        out += '\u2002';
        i += 2;
        continue;
      }
      if (nextCh === '!') {
        i += 2;
        continue;
      }
      if (nextCh === ' ') {
        out += ' ';
        i += 2;
        continue;
      }
      if (nextCh === '{' || nextCh === '}' || nextCh === '%' || nextCh === '$' || nextCh === '&' || nextCh === '_') {
        out += escHtml(nextCh);
        i += 2;
        continue;
      }

      let j = i + 1;
      while (j < src.length && /[A-Za-z]/.test(src[j])) j += 1;
      const cmd = src.slice(i + 1, j);
      i = j;

      if (!cmd) continue;

      if (cmd === 'left' || cmd === 'right' || cmd === 'bigl' || cmd === 'bigr' || cmd === 'Bigl' || cmd === 'Bigr') {
        while (i < src.length && /\s/.test(src[i])) i += 1;
        if (src[i] === '.') {
          i += 1;
        }
        continue;
      }

      if (cmd === 'frac' || cmd === 'tfrac' || cmd === 'dfrac') {
        const num = readBalancedGroup(src, i);
        const den = readBalancedGroup(src, num.nextIdx);
        i = den.nextIdx;
        out += `<span class="ls-mfrac"><span class="ls-mnum">${parseTexFragment(num.content)}</span><span class="ls-mden">${parseTexFragment(den.content)}</span></span>`;
        continue;
      }

      if (cmd === 'sqrt') {
        let idxHtml = '';
        let cursor = i;
        while (cursor < src.length && /\s/.test(src[cursor])) cursor += 1;
        if (src[cursor] === '[') {
          const opt = readBalancedGroup(src, cursor, '[', ']');
          idxHtml = `<sup class="ls-mrad-idx">${parseTexFragment(opt.content)}</sup>`;
          cursor = opt.nextIdx;
        }
        const body = readBalancedGroup(src, cursor);
        i = body.nextIdx;
        out += `<span class="ls-msqrt">${idxHtml}<span class="ls-mrad" aria-hidden="true">√</span><span class="ls-mrad-body">${parseTexFragment(body.content)}</span></span>`;
        continue;
      }

      if (cmd === 'text' || cmd === 'mathrm' || cmd === 'operatorname' || cmd === 'textrm' || cmd === 'mathbf' || cmd === 'textbf') {
        const grp = readBalancedGroup(src, i);
        i = grp.nextIdx;
        const cls = (cmd === 'mathbf' || cmd === 'textbf') ? 'ls-mtext is-bold' : 'ls-mtext';
        out += `<span class="${cls}">${escHtml(grp.content)}</span>`;
        continue;
      }

      if (cmd === 'sin' || cmd === 'cos' || cmd === 'tan' || cmd === 'log' || cmd === 'ln' || cmd === 'exp' || cmd === 'min' || cmd === 'max') {
        out += `<span class="ls-mfn">${cmd}</span>`;
        continue;
      }

      if (Object.prototype.hasOwnProperty.call(GREEK_AND_SYMBOLS, cmd)) {
        const sym = GREEK_AND_SYMBOLS[cmd];
        const isBinary = ['·', '×', '÷', '±', '∓', '≈', '∼', '≡', '≠', '≤', '≥', '≪', '≫', '∝', '→', '←', '↔', '⇒', '⇐', '⇔'].includes(sym);
        out += isBinary ? `<span class="ls-mop">${sym}</span>` : `<span class="ls-msym">${sym}</span>`;
        continue;
      }

      // Unknown command: render cleanly without raw backslash
      out += `<span class="ls-mtext">${escHtml(cmd)}</span>`;
      continue;
    }

    // Subscript / Superscript
    if (ch === '_' || ch === '^') {
      const grp = readBalancedGroup(src, i + 1);
      i = grp.nextIdx;
      const tag = ch === '_' ? 'sub' : 'sup';
      const rendered = parseTexFragment(grp.content);
      out += `<${tag} class="ls-mscript">${rendered}</${tag}>`;
      continue;
    }

    // Binary ASCII operators with clean typographic minus & spacing
    if (ch === '=' || ch === '+' || ch === '-' || ch === '<' || ch === '>') {
      const displayOp = ch === '-' ? '−' : escHtml(ch);
      out += `<span class="ls-mop">${displayOp}</span>`;
      i += 1;
      continue;
    }

    // Letters -> italic math variables
    if (/[A-Za-z]/.test(ch)) {
      out += `<var class="ls-mvar">${ch}</var>`;
      i += 1;
      continue;
    }

    // Digits and punctuation
    out += escHtml(ch);
    i += 1;
  }

  return out;
}

/**
 * Render a single TeX expression to HTML using KaTeX if available, or the built-in
 * crisp typographic HTML fallback formatter when KaTeX is unavailable.
 *
 * @param {string} tex
 * @param {boolean} [displayMode=false]
 * @returns {string}
 */
export function renderTexToHtml(tex, displayMode = false) {
  const cleanTex = String(tex ?? '').trim();
  if (!cleanTex) return '';

  if (typeof window !== 'undefined' && window.katex && typeof window.katex.renderToString === 'function') {
    try {
      return window.katex.renderToString(cleanTex, { displayMode, throwOnError: false });
    } catch (err) {
      console.error('[LessonStudio]', {
        code: 'KATEX_RENDER_STRING_ERROR',
        component: 'math-format',
        detail: err?.message || String(err),
      });
    }
  }

  const inner = parseTexFragment(cleanTex);
  const modeCls = displayMode ? 'is-display' : 'is-inline';
  return `<span class="ls-math ${modeCls}" role="math" aria-label="${escHtml(cleanTex)}">${inner}</span>`;
}

const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'CODE', 'PRE', 'NOSCRIPT', 'SVG']);
const DELIM_RE = /(\$\$[\s\S]+?\$\$|\\\([\s\S]+?\\\))/g;

/**
 * Typeset all `$$...$$` and `\(...\)` expressions inside `root` using KaTeX auto-render
 * when loaded, or the built-in offline HTML math formatter immediately with zero raw LaTeX.
 *
 * @param {HTMLElement} root
 */
export function typesetMathInElement(root) {
  if (!root) return;

  if (typeof window !== 'undefined' && typeof window.renderMathInElement === 'function') {
    try {
      window.renderMathInElement(root, {
        delimiters: [
          { left: '$$', right: '$$', display: true },
          { left: '\\(', right: '\\)', display: false },
        ],
        throwOnError: false,
      });
      return;
    } catch (err) {
      console.error('[LessonStudio]', {
        code: 'KATEX_TYPESET_ERROR',
        component: 'math-format',
        detail: err?.message || String(err),
      });
    }
  }

  if (typeof document === 'undefined' || typeof document.createTreeWalker !== 'function') return;

  const walker = document.createTreeWalker(root, 4 /* NodeFilter.SHOW_TEXT */);
  const textNodes = [];
  let node = walker.nextNode();
  while (node) {
    const parent = node.parentElement;
    if (
      parent
      && !SKIP_TAGS.has(parent.tagName)
      && !parent.closest('.katex, .ls-math, svg')
      && /(\$\$[\s\S]+?\$\$|\\\([\s\S]+?\\\))/.test(node.nodeValue || '')
    ) {
      textNodes.push(node);
    }
    node = walker.nextNode();
  }

  for (const textNode of textNodes) {
    const raw = textNode.nodeValue || '';
    const parts = raw.split(DELIM_RE);
    if (parts.length <= 1) continue;

    const frag = document.createDocumentFragment();
    for (const part of parts) {
      if (!part) continue;
      if (part.startsWith('$$') && part.endsWith('$$') && part.length > 4) {
        const span = document.createElement('span');
        span.innerHTML = renderTexToHtml(part.slice(2, -2), true);
        while (span.firstChild) frag.appendChild(span.firstChild);
      } else if (part.startsWith('\\(') && part.endsWith('\\)') && part.length > 4) {
        const span = document.createElement('span');
        span.innerHTML = renderTexToHtml(part.slice(2, -2), false);
        while (span.firstChild) frag.appendChild(span.firstChild);
      } else {
        frag.appendChild(document.createTextNode(part));
      }
    }
    textNode.parentNode?.replaceChild(frag, textNode);
  }
}
