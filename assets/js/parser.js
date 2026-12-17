/**
 * Converts PDF.js textContent into clean semantic editorial HTML.
 * - Separates novel dialogue lines starting with em/en dash (—, –) from blockquotes.
 * - Automatically splits dense paragraphs by word count + sentence ending (avoiding abbreviations/decimals).
 * - Filters out running headers (top margin / smaller header text / title matches) and edge footers with page numbers or URLs/links.
 * - Merges hyphenated line breaks automatically.
 * - Detects headings (h1, h2, h3), lists (ul, ol), blockquotes, and code blocks (pre/code).
 */
const MIN_PARAGRAPH_WORDS = 50;

export function convertTextContentToHTML(textContent, docTitle = '') {
    const items = (textContent.items || []).filter(item => item.str && item.str.trim().length > 0);
    if (items.length === 0) {
        return { html: '', wordCount: 0, isScanned: true };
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

        if (!currentLine || Math.abs(y - currentLine.y) > Math.max(4, size * 0.45)) {
            if (currentLine) lines.push(currentLine);
            currentLine = {
                y,
                xStart: x,
                xEnd: x + (item.width || 0),
                size,
                isMono,
                text: str
            };
        } else {
            const gap = x - currentLine.xEnd;
            if (gap > size * 0.22 && !currentLine.text.endsWith(' ') && !str.startsWith(' ')) {
                currentLine.text += ' ';
            }
            currentLine.text += str;
            currentLine.xEnd = Math.max(currentLine.xEnd, x + (item.width || 0));
            currentLine.size = Math.max(currentLine.size, size);
            currentLine.isMono = currentLine.isMono || isMono;
        }
    });
    if (currentLine) lines.push(currentLine);

    const normalizedTitle = normalizeForMatch(docTitle);

    const cleanLines = lines.filter((line, idx) => {
        const t = line.text.trim();
        if (!t) return false;

        const isTopEdge = idx <= 1;
        const isBottomEdge = idx >= lines.length - 2;

        // 1. Numeración en encabezado o pie de página
        if ((isTopEdge || isBottomEdge) && /^(\d+|página\s*\d+|page\s*\d+|-\s*\d+\s*-)$/i.test(t)) {
            return false;
        }

        // 2. Pie de nota con enlace/URL o numeración al final de la página
        if (isBottomEdge && (hasLinkOrUrl(t) || /^(\[\d+\]|\d+[\.)]?\s+https?:\/\/|https?:\/\/|www\.)/i.test(t))) {
            return false;
        }

        // 3. Encabezados generales en la parte superior de la página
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

    const blocks = [];
    let pBuf = '';
    let qBuf = '';
    let cBuf = [];
    let listType = null;
    let listItems = [];
    let prevY = null;

    const flushP = () => {
        if (pBuf.trim()) {
            blocks.push(`<p>${escapeHTML(pBuf.trim())}</p>`);
            pBuf = '';
        }
    };
    const flushQ = () => {
        if (qBuf.trim()) {
            blocks.push(`<blockquote>${escapeHTML(qBuf.trim())}</blockquote>`);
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
            const lis = listItems.map(i => `<li>${escapeHTML(i)}</li>`).join('');
            blocks.push(`<${listType}>${lis}</${listType}>`);
            listItems = [];
            listType = null;
        }
    };
    const flushAll = () => { flushP(); flushQ(); flushC(); flushL(); };

    cleanLines.forEach(line => {
        const text = line.text.trim();
        const ratio = line.size / bodySize;
        const vGap = prevY !== null ? Math.abs(prevY - line.y) : 0;
        const indent = line.xStart - baseMarginX;
        prevY = line.y;

        if (ratio >= 1.5 && text.length < 180) {
            flushAll();
            blocks.push(`<h1>${escapeHTML(text)}</h1>`);
            return;
        }
        if (ratio >= 1.22 && text.length < 180) {
            flushAll();
            blocks.push(`<h2>${escapeHTML(text)}</h2>`);
            return;
        }
        if (ratio >= 1.1 && text.length < 140 && !text.endsWith('.')) {
            flushAll();
            blocks.push(`<h3>${escapeHTML(text)}</h3>`);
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

        // Separación automática por conteo mínimo de palabras + punto final de oración
        if (countWords(pBuf) >= MIN_PARAGRAPH_WORDS && endsWithSentencePeriod(pBuf)) {
            flushP();
        }
    });

    flushAll();

    const plainWords = cleanLines.map(l => l.text).join(' ').trim().split(/\s+/).filter(Boolean).length;
    return {
        html: blocks.join('\n'),
        wordCount: plainWords,
        isScanned: plainWords < 5
    };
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
    // Evita cortar en abreviaturas comunes o decimales como "3.14"
    if (/\b(?:sr|sra|srta|dr|dra|prof|lic|ing|gral|cap|pág|pag|vol|núm|num|etc|vs|ud|uds)\.?$/i.test(trimmed)) {
        return false;
    }
    if (/\d\.\d+$/.test(trimmed)) {
        return false;
    }
    return /[.!?…]["”»\)\]]*$/.test(trimmed);
}

function mergeBrokenLines(prev, next) {
    if (!prev) return next;
    if (/[a-záéíóúüñ]-$/i.test(prev) && /^[a-záéíóúüñ]/i.test(next)) {
        return prev.slice(0, -1) + next;
    }
    return prev + ' ' + next;
}

function escapeHTML(str) {
    return str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}
