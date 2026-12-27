/**
 * Converts PDF.js textContent + extracted pageImages into clean semantic editorial HTML.
 * - Interleaves extracted PDF images at their exact vertical Y position between paragraphs.
 * - Detects and uniformly formats Table of Contents (Índices) entries with flexible dotted leaders.
 * - Eliminates hyphenated word breaks completely (strips soft hyphens and joins broken words cleanly).
 * - Prevents typographic widow words via non-breaking spaces on short trailing words.
 * - Separates novel dialogue lines starting with em/en dash (—, –) from blockquotes.
 * - Filters running headers and page-number/URL footers.
 */
const MIN_PARAGRAPH_WORDS = 50;

export function convertTextContentToHTML(textContent, docTitle = '', pageImages = []) {
    const items = (textContent.items || [])
        .map(item => ({
            ...item,
            str: (item.str || '').replace(/\u00AD/g, '')
        }))
        .filter(item => item.str && item.str.trim().length > 0);

    if (items.length === 0 && (!pageImages || pageImages.length === 0)) {
        return { html: '', wordCount: 0, isScanned: true };
    }

    if (items.length === 0 && pageImages.length > 0) {
        const imgBlocks = pageImages
            .sort((a, b) => b.yTop - a.yTop)
            .map(img => buildFigureHTML(img));
        return { html: imgBlocks.join('\n'), wordCount: 0, isScanned: false };
    }

    const sizeFrequency = {};
    items.forEach(item => {
        const size = Math.round(Math.abs(item.transform[3]) * 10) / 10;
        if (size > 4) {
            sizeFrequency[size] = (sizeFrequency[size] || 0) + item.str.length;
        }
    });

    let bodySize = 12;
    let maxChars = 0;
    for (const [size, chars] of Object.entries(sizeFrequency)) {
        if (chars > maxChars) {
            maxChars = chars;
            bodySize = parseFloat(size);
        }
    }

    const sorted = [...items].sort((a, b) => {
        const yDiff = b.transform[5] - a.transform[5];
        if (Math.abs(yDiff) > 4) return yDiff;
        return a.transform[4] - b.transform[4];
    });

    const lines = [];
    let currentLine = null;

    sorted.forEach(item => {
        const y = item.transform[5];
        const x = item.transform[4];
        const size = Math.round(Math.abs(item.transform[3]) * 10) / 10;
        const isMono = /courier|mono|consolas|menlo|fira|code/i.test(item.fontName || '');
        const str = item.str;
        const width = item.width || 0;

        if (!currentLine || Math.abs(y - currentLine.y) > Math.max(4, size * 0.45)) {
            if (currentLine) lines.push(currentLine);
            currentLine = {
                y,
                xStart: x,
                xEnd: x + width,
                size,
                isMono,
                text: str,
                segments: [{ x, xEnd: x + width, text: str }]
            };
        } else {
            const gap = x - currentLine.xEnd;
            if (gap > size * 0.22 && !currentLine.text.endsWith(' ') && !str.startsWith(' ')) {
                currentLine.text += ' ';
            }
            currentLine.text += str;
            currentLine.xEnd = Math.max(currentLine.xEnd, x + width);
            currentLine.size = Math.max(currentLine.size, size);
            currentLine.isMono = currentLine.isMono || isMono;
            currentLine.segments.push({ x, xEnd: x + width, text: str, gap });
        }
    });
    if (currentLine) lines.push(currentLine);

    const normalizedTitle = normalizeForMatch(docTitle);

    const cleanLines = lines.filter((line, idx) => {
        const t = line.text.trim();
        if (!t) return false;

        const isTopEdge = idx <= 1;
        const isBottomEdge = idx >= lines.length - 2;

        if ((isTopEdge || isBottomEdge) && /^(\d+|página\s*\d+|page\s*\d+|-\s*\d+\s*-)$/i.test(t)) {
            return false;
        }

        if (isBottomEdge && (hasLinkOrUrl(t) || /^(\[\d+\]|\d+[\.)]?\s+https?:\/\/|https?:\/\/|www\.)/i.test(t))) {
            return false;
        }

        if (isTopEdge) {
            const nextLine = lines[idx + 1];
            const gapToNext = nextLine ? Math.abs(line.y - nextLine.y) : 0;
            const isSmallHeader = line.size <= bodySize * 0.92 && t.length <= 120;
            const isIsolatedShortHeader = t.length <= 100 && gapToNext > bodySize * 1.9 && line.size <= bodySize * 1.1;
            const isRunningHeaderPattern =
                t.length <= 95 &&
                !isSentenceEndingWithLowercase(t) &&
                gapToNext > bodySize * 1.35 &&
                line.size <= bodySize * 1.05 &&
                idx === 0;

            if (isSmallHeader || isIsolatedShortHeader || isRunningHeaderPattern) {
                return false;
            }

            if (normalizedTitle && normalizedTitle.length >= 4) {
                const normLine = normalizeForMatch(t);
                if (
                    normLine === normalizedTitle ||
                    (normLine.length >= 5 && normalizedTitle.includes(normLine)) ||
                    (t.length <= 100 && normLine.includes(normalizedTitle))
                ) {
                    return false;
                }
            }
        }

        return true;
    });

    const leftValues = cleanLines.map(l => Math.round(l.xStart)).sort((a, b) => a - b);
    const baseMarginX = leftValues[Math.floor(leftValues.length * 0.2)] || 50;

    // Pre-scan TOC candidates so tabular TOCs without dot leaders are detected cleanly
    const tocFlags = detectTocLines(cleanLines, bodySize);

    // Interleave text lines and extracted images by Y coordinate (top to bottom)
    const flowItems = cleanLines.map((line, index) => ({
        type: 'line',
        y: line.y,
        line,
        tocEntry: tocFlags[index]
    }));

    (pageImages || []).forEach(img => {
        flowItems.push({
            type: 'image',
            y: img.yTop,
            image: img
        });
    });

    flowItems.sort((a, b) => b.y - a.y);

    const blocks = [];
    let pBuf = '';
    let qBuf = '';
    let cBuf = [];
    let tocBuf = [];
    let listType = null;
    let listItems = [];
    let prevY = null;

    const flushP = () => {
        if (pBuf.trim()) {
            const cleaned = cleanInlineHyphenation(pBuf.trim());
            blocks.push(`<p>${escapeHTML(preventWidowWord(cleaned))}</p>`);
            pBuf = '';
        }
    };
    const flushQ = () => {
        if (qBuf.trim()) {
            const cleaned = cleanInlineHyphenation(qBuf.trim());
            blocks.push(`<blockquote>${escapeHTML(preventWidowWord(cleaned))}</blockquote>`);
            qBuf = '';
        }
    };
    const flushC = () => {
        if (cBuf.length > 0) {
            blocks.push(`<pre><code>${escapeHTML(cBuf.join('\n'))}</code></pre>`);
            cBuf = [];
        }
    };
    const flushL = () => {
        if (listItems.length > 0 && listType) {
            const lis = listItems
                .map(i => `<li>${escapeHTML(preventWidowWord(cleanInlineHyphenation(i)))}</li>`)
                .join('');
            blocks.push(`<${listType}>${lis}</${listType}>`);
            listItems = [];
            listType = null;
        }
    };
    const flushToc = () => {
        if (tocBuf.length > 0) {
            const rows = tocBuf.map(entry => {
                const levelClass = `toc-level-${entry.level}`;
                return `<div class="toc-entry ${levelClass}"><span class="toc-title">${escapeHTML(cleanInlineHyphenation(entry.title))}</span><span class="toc-leader" aria-hidden="true"></span><span class="toc-page">${escapeHTML(entry.page)}</span></div>`;
            }).join('');
            blocks.push(`<nav class="toc-block" aria-label="Table of contents">${rows}</nav>`);
            tocBuf = [];
        }
    };
    const flushAll = () => { flushP(); flushQ(); flushC(); flushL(); flushToc(); };

    flowItems.forEach(item => {
        if (item.type === 'image') {
            flushAll();
            blocks.push(buildFigureHTML(item.image));
            prevY = null;
            return;
        }

        const line = item.line;
        const text = line.text.trim();
        const ratio = line.size / bodySize;
        const vGap = prevY !== null ? Math.abs(prevY - line.y) : 0;
        const indent = line.xStart - baseMarginX;
        prevY = line.y;

        // Uniform Table of Contents entry
        if (item.tocEntry) {
            flushP(); flushQ(); flushC(); flushL();
            const level = indent > 36 ? 2 : (indent > 14 ? 1 : 0);
            tocBuf.push({
                title: item.tocEntry.title,
                page: item.tocEntry.page,
                level
            });
            return;
        } else if (tocBuf.length > 0) {
            flushToc();
        }

        if (ratio >= 1.5 && text.length < 180) {
            flushAll();
            blocks.push(`<h1>${escapeHTML(cleanInlineHyphenation(text))}</h1>`);
            return;
        }
        if (ratio >= 1.22 && text.length < 180) {
            flushAll();
            blocks.push(`<h2>${escapeHTML(cleanInlineHyphenation(text))}</h2>`);
            return;
        }
        if (ratio >= 1.1 && text.length < 140 && !text.endsWith('.')) {
            flushAll();
            blocks.push(`<h3>${escapeHTML(cleanInlineHyphenation(text))}</h3>`);
            return;
        }

        if (line.isMono) {
            flushP(); flushQ(); flushL();
            cBuf.push(line.text);
            return;
        } else if (cBuf.length > 0) {
            flushC();
        }

        const bMatch = text.match(/^([•\-\*\u2022\u25CF\u25AA▪◦])\s+(.*)$/);
        const nMatch = text.match(/^(\d+[\.\)])\s+(.*)$/);

        if (bMatch) {
            flushP(); flushQ();
            if (listType && listType !== 'ul') flushL();
            listType = 'ul';
            listItems.push(bMatch[2]);
            return;
        }
        if (nMatch) {
            flushP(); flushQ();
            if (listType && listType !== 'ol') flushL();
            listType = 'ol';
            listItems.push(nMatch[2]);
            return;
        }
        if (listType && vGap < bodySize * 1.65) {
            listItems[listItems.length - 1] = mergeBrokenLines(listItems[listItems.length - 1], text);
            return;
        } else if (listType) {
            flushL();
        }

        const isDialogue = /^[—–]/.test(text);
        const isIndentedQuote = !isDialogue && indent > 28 && indent < 150 && text.length > 25;
        if (isIndentedQuote && vGap < bodySize * 2.1) {
            flushP();
            qBuf = mergeBrokenLines(qBuf, text);
            return;
        } else if (qBuf) {
            flushQ();
        }

        if ((vGap > bodySize * 1.75 || isDialogue) && pBuf) {
            flushP();
        }

        pBuf = mergeBrokenLines(pBuf, text);

        if (countWords(pBuf) >= MIN_PARAGRAPH_WORDS && endsWithSentencePeriod(pBuf)) {
            flushP();
        }
    });

    flushAll();

    const plainWords = cleanLines.map(l => l.text).join(' ').trim().split(/\s+/).filter(Boolean).length;
    return {
        html: blocks.join('\n'),
        wordCount: plainWords,
        isScanned: plainWords < 5 && (!pageImages || pageImages.length === 0)
    };
}

function buildFigureHTML(img) {
    return `<figure class="pdf-embedded-figure"><img src="${img.dataUrl}" alt="" loading="lazy" /></figure>`;
}

/**
 * Detects Table of Contents (Índice) entries reliably:
 * 1) Lines with dot/dash/underscore leaders + page number.
 * 2) Consecutive lines (or lines after a TOC heading) with a wide horizontal gap before a trailing page number.
 */
function detectTocLines(lines, bodySize) {
    const result = new Array(lines.length).fill(null);
    const softCandidates = new Array(lines.length).fill(null);
    let insideTocSection = false;

    const tocHeadingRe = /^(índice|indice|contenido|contenidos|tabla de contenido|tabla de contenidos|sumario|table of contents|contents|index)\b/i;
    const leaderRe = /^(.{2,140}?)\s*(?:\.{2,}|(?:\.\s){2,}|_{3,}|-{3,}|…{1,})\s*(\d{1,5}|[ivxlcdm]{1,6})\s*$/i;
    const trailingNumRe = /^(.{2,130}?)\s+(\d{1,5}|[ivxlcdm]{1,6})\s*$/i;

    lines.forEach((line, i) => {
        const text = line.text.trim();
        if (tocHeadingRe.test(text) && text.length <= 50) {
            insideTocSection = true;
            return;
        }

        const leaderMatch = text.match(leaderRe);
        if (leaderMatch) {
            const title = leaderMatch[1].replace(/[\.\s_…-]+$/, '').trim();
            const page = leaderMatch[2].trim();
            if (title.length >= 2) {
                result[i] = { title, page };
                insideTocSection = true;
                return;
            }
        }

        // Check wide horizontal gap before last segment (page number)
        const segs = line.segments || [];
        if (segs.length >= 2 && text.length <= 140) {
            const lastSeg = segs[segs.length - 1];
            const lastText = lastSeg.text.trim();
            if (/^(\d{1,5}|[ivxlcdm]{1,6})$/i.test(lastText) && (lastSeg.gap || 0) > bodySize * 1.6) {
                const title = text.slice(0, text.lastIndexOf(lastText)).replace(/[\.\s_…-]+$/, '').trim();
                if (title.length >= 2 && !/[.!?]$/.test(title)) {
                    softCandidates[i] = { title, page: lastText };
                    return;
                }
            }
        }

        if (insideTocSection && text.length <= 135) {
            const numMatch = text.match(trailingNumRe);
            if (numMatch && !/[!?]$/.test(numMatch[1].trim())) {
                const title = numMatch[1].replace(/[\.\s_…-]+$/, '').trim();
                if (title.length >= 2) {
                    softCandidates[i] = { title, page: numMatch[2].trim() };
                }
            }
        }
    });

    // Promote soft candidates if they appear in clusters (>= 2 nearby) or inside a detected TOC section
    const totalSoft = softCandidates.filter(Boolean).length;
    softCandidates.forEach((cand, i) => {
        if (!cand) return;
        const hasNeighbor =
            result[i - 1] || result[i + 1] ||
            softCandidates[i - 1] || softCandidates[i + 1] ||
            (insideTocSection && totalSoft >= 2);
        if (hasNeighbor) {
            result[i] = cand;
        }
    });

    return result;
}

function isSentenceEndingWithLowercase(str) {
    return /[a-záéíóúüñ,;:]$/.test(str.trim());
}

function normalizeForMatch(str) {
    return (str || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function hasLinkOrUrl(str) {
    return /(https?:\/\/|www\.|[a-z0-9-]+\.(?:com|org|net|edu|gov|io|co|es|ar|mx|ve|uk|info|me|ly|gl)(?:\/\S*)?)/i.test(str);
}

function countWords(str) {
    return str.trim().split(/\s+/).filter(Boolean).length;
}

function endsWithSentencePeriod(str) {
    const trimmed = str.trim();
    if (/\b(?:sr|sra|srta|dr|dra|prof|lic|ing|gral|cap|pág|pag|vol|núm|num|etc|vs|ud|uds)\.?$/i.test(trimmed)) {
        return false;
    }
    if (/\d\.\d+$/.test(trimmed)) {
        return false;
    }
    return /[.!?…]["”»\)\]]*$/.test(trimmed);
}

/**
 * Joins broken lines and strips all end-of-line hyphenation characters so words are never split.
 */
function mergeBrokenLines(prev, next) {
    if (!prev) return next;
    const p = prev.replace(/\u00AD/g, '').trimEnd();
    const n = next.replace(/\u00AD/g, '').trimStart();
    if (/[a-záéíóúüñ][-\u2010\u2011\u2012\uFE63\uFF0D]$/i.test(p) && /^[a-záéíóúüñ]/i.test(n)) {
        return p.slice(0, -1) + n;
    }
    return p + ' ' + n;
}

/**
 * Removes residual mid-line hyphenation artifacts caused by PDF text-run splitting (e.g. "pala- bra" -> "palabra").
 */
function cleanInlineHyphenation(str) {
    return str
        .replace(/\u00AD/g, '')
        .replace(/([a-záéíóúüñ]{2,})[-\u2010\u2011]\s+([a-záéíóúüñ]{2,})/gi, '$1$2');
}

/**
 * Prevents typographic widow words (a single short word left alone on the last line of a paragraph)
 * by binding the last two words with a non-breaking space.
 */
function preventWidowWord(text) {
    const trimmed = text.trim();
    const words = trimmed.split(/\s+/);
    if (words.length < 5) return trimmed;
    const lastWord = words[words.length - 1];
    if (lastWord.length <= 12) {
        words[words.length - 2] = words[words.length - 2] + '\u00A0' + lastWord;
        words.pop();
        return words.join(' ');
    }
    return trimmed;
}

function escapeHTML(str) {
    return str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}