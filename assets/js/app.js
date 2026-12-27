import { loadPreferences, savePreference, loadDocProgress, saveDocProgress } from './storage.js';
import { convertTextContentToHTML } from './parser.js';
import { getSampleDocument } from './sample.js';
import { TRANSLATIONS } from './i18n.js';

if (typeof pdfjsLib !== 'undefined') {
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
}

const prefs = loadPreferences();
const THEMES = ['dark', 'oled', 'sepia', 'nord', 'light'];
const READING_STYLES = ['ai-chat', 'book', 'ereader', 'academic', 'focus'];
const THEME_COLORS = {
    dark: '#0b0d10',
    oled: '#000000',
    sepia: '#f4ecd8',
    nord: '#242933',
    light: '#f6f8fa'
};

const state = {
    pdfDoc: null,
    docKey: '',
    isSampleMode: false,
    docTitle: '',
    totalPages: 0,
    totalWords: 0,
    currentPage: 1,
    pages: [],
    viewMode: prefs.viewMode,
    showOriginal: false,
    fontType: prefs.fontType,
    fontSizeRem: prefs.fontSizeRem,
    theme: THEMES.includes(prefs.theme) ? prefs.theme : 'dark',
    readingStyle: READING_STYLES.includes(prefs.readingStyle) ? prefs.readingStyle : 'ai-chat',
    lang: prefs.lang === 'es' ? 'es' : 'en'
};

const el = {
    metaThemeColor: document.getElementById('meta-theme-color'),
    pdfInput: document.getElementById('pdf-input'),
    btnSelectPdf: document.getElementById('btn-select-pdf'),
    btnLoadSample: document.getElementById('btn-load-sample'),
    globalDragOverlay: document.getElementById('global-drag-overlay'),
    landingScreen: document.getElementById('landing-screen'),
    errorBanner: document.getElementById('error-banner'),
    errorBannerText: document.getElementById('error-banner-text'),
    loadingModal: document.getElementById('loading-modal'),
    loadingTitleText: document.getElementById('loading-title-text'),
    loadingStatusText: document.getElementById('loading-status-text'),
    topToolbar: document.getElementById('top-toolbar'),
    progressBar: document.getElementById('reading-progress-bar'),
    topPageIndicator: document.getElementById('top-page-indicator'),
    btnModeSingle: document.getElementById('btn-mode-single'),
    btnModeContinuous: document.getElementById('btn-mode-continuous'),
    selectReadingStyle: document.getElementById('select-reading-style'),
    btnToggleTheme: document.getElementById('btn-toggle-theme'),
    themeLabel: document.getElementById('theme-label'),
    btnToggleFont: document.getElementById('btn-toggle-font'),
    fontLabel: document.getElementById('font-label'),
    btnFontDown: document.getElementById('btn-font-down'),
    btnFontUp: document.getElementById('btn-font-up'),
    btnDownloadPdf: document.getElementById('btn-download-pdf'),
    btnToggleOriginal: document.getElementById('btn-toggle-original'),
    originalBtnLabel: document.getElementById('original-btn-label'),
    readerContainer: document.getElementById('reader-container'),
    docMainTitle: document.getElementById('doc-main-title'),
    metaReadTime: document.getElementById('meta-read-time'),
    metaWordsTotal: document.getElementById('meta-words-total'),
    pagesOutput: document.getElementById('pages-output'),
    pageNavControls: document.getElementById('page-nav-controls'),
    btnPrev: document.getElementById('btn-prev'),
    btnNext: document.getElementById('btn-next'),
    bottomPageIndicator: document.getElementById('bottom-page-indicator')
};

function t() {
    return TRANSLATIONS[state.lang] || TRANSLATIONS.en;
}

function applyLanguage(lang) {
    state.lang = lang === 'es' ? 'es' : 'en';
    document.documentElement.setAttribute('lang', state.lang);
    savePreference('LANG', state.lang);

    const dict = t();

    document.querySelectorAll('[data-i18n]').forEach(node => {
        const key = node.getAttribute('data-i18n');
        if (typeof dict[key] === 'string') {
            node.textContent = dict[key];
        }
    });

    document.querySelectorAll('[data-i18n-title]').forEach(node => {
        const key = node.getAttribute('data-i18n-title');
        if (typeof dict[key] === 'string') {
            node.setAttribute('title', dict[key]);
        }
    });

    document.querySelectorAll('.lang-badge').forEach(badge => {
        badge.textContent = state.lang.toUpperCase();
    });

    el.themeLabel.textContent = dict.themes[state.theme] || dict.themes.dark;
    el.originalBtnLabel.textContent = state.showOriginal ? dict.articleBtn : dict.originalBtn;

    if (state.isSampleMode && !el.readerContainer.classList.contains('hidden')) {
        const sample = getSampleDocument(state.lang);
        state.docTitle = sample.docTitle;
        state.pages = sample.pages;
        state.totalPages = sample.pages.length;
        state.totalWords = state.pages.reduce((acc, p) => acc + p.wordCount, 0);
        el.docMainTitle.textContent = state.docTitle;
        el.metaWordsTotal.textContent = dict.wordsTotal(state.totalWords);
        el.metaReadTime.textContent = dict.readTime(Math.max(1, Math.ceil(state.totalWords / 210)));
        renderCurrentView();
    } else if (!el.readerContainer.classList.contains('hidden')) {
        el.metaWordsTotal.textContent = dict.wordsTotal(state.totalWords);
        el.metaReadTime.textContent = dict.readTime(Math.max(1, Math.ceil(state.totalWords / 210)));
        renderCurrentView();
    }
}

function applyTheme(theme) {
    state.theme = THEMES.includes(theme) ? theme : 'dark';
    document.documentElement.setAttribute('data-theme', state.theme);
    el.themeLabel.textContent = t().themes[state.theme];
    if (el.metaThemeColor) {
        el.metaThemeColor.setAttribute('content', THEME_COLORS[state.theme]);
    }
    savePreference('THEME', state.theme);
}

function applyReadingStyle(style) {
    state.readingStyle = READING_STYLES.includes(style) ? style : 'ai-chat';
    document.documentElement.setAttribute('data-style', state.readingStyle);
    if (el.selectReadingStyle) {
        el.selectReadingStyle.value = state.readingStyle;
    }
    savePreference('STYLE', state.readingStyle);
}

function applyFontUI() {
    document.documentElement.style.setProperty('--article-font-size', `${state.fontSizeRem}rem`);
    el.fontLabel.textContent = state.fontType === 'serif' ? 'Serif' : 'Sans';
    el.fontLabel.className = state.fontType === 'serif' ? 'font-serif' : 'font-sans';
}

function showError(message) {
    el.errorBannerText.textContent = message;
    el.errorBanner.classList.remove('hidden');
}

function hideError() {
    el.errorBanner.classList.add('hidden');
}

// Initial state hydration
applyLanguage(state.lang);
applyTheme(state.theme);
applyReadingStyle(state.readingStyle);
applyFontUI();

// Bind language switcher buttons
['btn-toggle-lang-landing', 'btn-toggle-lang-reader', 'btn-toggle-lang-footer'].forEach(id => {
    const btn = document.getElementById(id);
    if (btn) {
        btn.addEventListener('click', () => {
            applyLanguage(state.lang === 'en' ? 'es' : 'en');
        });
    }
});

// ==================== PDF IMAGE EXTRACTION ====================
function multiplyMatrix(m1, m2) {
    return [
        m1[0] * m2[0] + m1[2] * m2[1],
        m1[1] * m2[0] + m1[3] * m2[1],
        m1[0] * m2[2] + m1[2] * m2[3],
        m1[1] * m2[2] + m1[3] * m2[3],
        m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
        m1[1] * m2[4] + m1[3] * m2[5] + m1[5]
    ];
}

function getImageBoxFromCTM(ctm) {
    const corners = [
        [0, 0],
        [1, 0],
        [0, 1],
        [1, 1]
    ].map(([px, py]) => [
        ctm[0] * px + ctm[2] * py + ctm[4],
        ctm[1] * px + ctm[3] * py + ctm[5]
    ]);

    const xs = corners.map(c => c[0]);
    const ys = corners.map(c => c[1]);
    return {
        minX: Math.min(...xs),
        maxX: Math.max(...xs),
        minY: Math.min(...ys),
        maxY: Math.max(...ys)
    };
}

function mergeOverlappingBoxes(boxes, tolerance = 6) {
    if (boxes.length <= 1) return boxes;
    const merged = boxes.map(b => ({ ...b }));
    let changed = true;

    while (changed) {
        changed = false;
        for (let i = 0; i < merged.length; i++) {
            for (let j = i + 1; j < merged.length; j++) {
                const a = merged[i];
                const b = merged[j];
                const overlapsX = a.minX <= b.maxX + tolerance && a.maxX + tolerance >= b.minX;
                const overlapsY = a.minY <= b.maxY + tolerance && a.maxY + tolerance >= b.minY;
                if (overlapsX && overlapsY) {
                    a.minX = Math.min(a.minX, b.minX);
                    a.maxX = Math.max(a.maxX, b.maxX);
                    a.minY = Math.min(a.minY, b.minY);
                    a.maxY = Math.max(a.maxY, b.maxY);
                    merged.splice(j, 1);
                    changed = true;
                    break;
                }
            }
            if (changed) break;
        }
    }
    return merged;
}

function isCanvasUniformColor(ctx, w, h) {
    const data = ctx.getImageData(0, 0, w, h).data;
    const step = Math.max(4, Math.floor((w * h) / 400) * 4);
    const r0 = data[0], g0 = data[1], b0 = data[2];
    let diffCount = 0;
    for (let i = 0; i < data.length; i += step) {
        if (Math.abs(data[i] - r0) > 14 || Math.abs(data[i + 1] - g0) > 14 || Math.abs(data[i + 2] - b0) > 14) {
            diffCount++;
            if (diffCount > 6) return false;
        }
    }
    return true;
}

async function extractPageImages(page, hasSubstantialText) {
    try {
        const OPS = pdfjsLib.OPS;
        const opList = await page.getOperatorList();
        const unscaled = page.getViewport({ scale: 1 });
        const pageArea = unscaled.width * unscaled.height;

        const imageOps = new Set([
            OPS.paintImageXObject,
            OPS.paintJpegXObject,
            OPS.paintInlineImageXObject,
            OPS.paintImageXObjectRepeat
        ].filter(Boolean));

        let ctm = [1, 0, 0, 1, 0, 0];
        const stack = [];
        const rawBoxes = [];

        for (let i = 0; i < opList.fnArray.length; i++) {
            const fn = opList.fnArray[i];
            const args = opList.argsArray[i];

            if (fn === OPS.save) {
                stack.push([...ctm]);
            } else if (fn === OPS.restore) {
                ctm = stack.pop() || [1, 0, 0, 1, 0, 0];
            } else if (fn === OPS.transform && args && args.length >= 6) {
                ctm = multiplyMatrix(ctm, args);
            } else if (imageOps.has(fn)) {
                const box = getImageBoxFromCTM(ctm);
                const w = box.maxX - box.minX;
                const h = box.maxY - box.minY;
                const areaRatio = (w * h) / pageArea;

                // Ignore tiny icons/hairlines and full-page background textures when text exists
                if (w >= 42 && h >= 42 && !(hasSubstantialText && areaRatio > 0.88)) {
                    rawBoxes.push(box);
                }
            }
        }

        if (rawBoxes.length === 0) return [];

        const boxes = mergeOverlappingBoxes(rawBoxes, 8).filter(box => {
            const w = box.maxX - box.minX;
            const h = box.maxY - box.minY;
            const areaRatio = (w * h) / pageArea;
            return w >= 42 && h >= 42 && !(hasSubstantialText && areaRatio > 0.88);
        });

        if (boxes.length === 0) return [];

        // Render page once onto offscreen canvas and crop exact image bounding boxes
        const renderScale = 2.0;
        const viewport = page.getViewport({ scale: renderScale });
        const pageCanvas = document.createElement('canvas');
        pageCanvas.width = Math.ceil(viewport.width);
        pageCanvas.height = Math.ceil(viewport.height);
        const pageCtx = pageCanvas.getContext('2d', { willReadFrequently: true });
        await page.render({ canvasContext: pageCtx, viewport }).promise;

        const extracted = [];
        for (const box of boxes) {
            const rect = viewport.convertToViewportRectangle([box.minX, box.minY, box.maxX, box.maxY]);
            const sx = Math.max(0, Math.floor(Math.min(rect[0], rect[2])));
            const sy = Math.max(0, Math.floor(Math.min(rect[1], rect[3])));
            const ex = Math.min(pageCanvas.width, Math.ceil(Math.max(rect[0], rect[2])));
            const ey = Math.min(pageCanvas.height, Math.ceil(Math.max(rect[1], rect[3])));
            const cw = ex - sx;
            const ch = ey - sy;

            if (cw < 48 || ch < 48) continue;

            const cropCanvas = document.createElement('canvas');
            cropCanvas.width = cw;
            cropCanvas.height = ch;
            const cropCtx = cropCanvas.getContext('2d', { willReadFrequently: true });
            cropCtx.drawImage(pageCanvas, sx, sy, cw, ch, 0, 0, cw, ch);

            if (isCanvasUniformColor(cropCtx, cw, ch)) continue;

            extracted.push({
                yTop: box.maxY,
                yBottom: box.minY,
                width: cw,
                height: ch,
                dataUrl: cropCanvas.toDataURL('image/jpeg', 0.9)
            });
        }

        // Release temporary canvas memory
        pageCanvas.width = 0;
        pageCanvas.height = 0;
        return extracted;
    } catch (err) {
        console.warn('Could not extract images from page:', err);
        return [];
    }
}

// ==================== FILE LOADING ====================
el.btnSelectPdf.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        el.pdfInput.click();
    }
});

el.pdfInput.addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (file) handlePdfFile(file);
    e.target.value = '';
});

let dragCounter = 0;
window.addEventListener('dragenter', (e) => {
    e.preventDefault();
    dragCounter++;
    el.globalDragOverlay.classList.remove('hidden');
});
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('dragleave', (e) => {
    e.preventDefault();
    dragCounter--;
    if (dragCounter <= 0) {
        dragCounter = 0;
        el.globalDragOverlay.classList.add('hidden');
    }
});
window.addEventListener('drop', (e) => {
    e.preventDefault();
    dragCounter = 0;
    el.globalDragOverlay.classList.add('hidden');
    const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (file) handlePdfFile(file);
});

async function handlePdfFile(file) {
    hideError();
    const dict = t();
    if (typeof pdfjsLib === 'undefined') {
        showError(dict.errPdfJs);
        return;
    }
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
        showError(dict.errInvalidPdf);
        return;
    }

    try {
        el.loadingTitleText.textContent = dict.loadingTitle;
        el.loadingModal.classList.remove('hidden');
        el.loadingStatusText.textContent = dict.loadingOpening;

        const arrayBuffer = await file.arrayBuffer();
        const pdfDoc = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;

        state.pdfDoc = pdfDoc;
        state.isSampleMode = false;
        state.totalPages = pdfDoc.numPages;
        state.docKey = `${file.name}_${file.size}`;
        state.docTitle = file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim();
        state.showOriginal = false;
        state.pages = [];
        state.currentPage = loadDocProgress(state.docKey, state.totalPages);

        let totalWords = 0;
        for (let pageNum = 1; pageNum <= state.totalPages; pageNum++) {
            el.loadingStatusText.textContent = dict.loadingPage(pageNum, state.totalPages);
            const page = await pdfDoc.getPage(pageNum);
            const textContent = await page.getTextContent();
            const textLen = (textContent.items || []).reduce((sum, it) => sum + (it.str ? it.str.trim().length : 0), 0);
            const pageImages = await extractPageImages(page, textLen > 40);
            const parsed = convertTextContentToHTML(textContent, state.docTitle, pageImages);
            state.pages.push(parsed);
            totalWords += parsed.wordCount;
        }

        state.totalWords = totalWords;
        openReaderInterface(totalWords);
    } catch (err) {
        console.error('Error processing PDF:', err);
        showError(t().errReadFailed);
    } finally {
        el.loadingModal.classList.add('hidden');
    }
}

el.btnLoadSample.addEventListener('click', () => {
    hideError();
    const sample = getSampleDocument(state.lang);
    state.pdfDoc = null;
    state.isSampleMode = true;
    state.docKey = sample.docKey;
    state.docTitle = sample.docTitle;
    state.pages = sample.pages;
    state.totalPages = sample.pages.length;
    state.totalWords = state.pages.reduce((acc, p) => acc + p.wordCount, 0);
    state.currentPage = loadDocProgress(state.docKey, state.totalPages);
    state.showOriginal = false;

    openReaderInterface(state.totalWords);
});

function openReaderInterface(totalWords) {
    const dict = t();
    el.docMainTitle.textContent = state.docTitle || 'PDF Document';
    el.metaWordsTotal.textContent = dict.wordsTotal(totalWords);
    el.metaReadTime.textContent = dict.readTime(Math.max(1, Math.ceil(totalWords / 210)));
    el.btnToggleOriginal.classList.toggle('hidden', state.isSampleMode);

    el.landingScreen.classList.add('hidden');
    el.topToolbar.classList.remove('hidden');
    el.readerContainer.classList.remove('hidden');

    updateModeUI();
    renderCurrentView();
}

// ==================== RENDERING ====================
async function renderCurrentView() {
    const dict = t();
    const fontClass = state.fontType === 'serif' ? 'font-serif-mode' : 'font-sans-mode';
    el.pagesOutput.innerHTML = '';

    if (state.showOriginal && state.pdfDoc) {
        el.pageNavControls.classList.remove('hidden');
        const wrapper = document.createElement('div');
        wrapper.className = 'web-page-sheet rounded-2xl p-4 sm:p-6 flex flex-col items-center animate-page-enter';
        wrapper.innerHTML = `<div class="badge-pill text-xs font-mono px-3 py-1 rounded-full mb-4">${dict.originalBadge(state.currentPage, state.totalPages)}</div>`;
        el.pagesOutput.appendChild(wrapper);
        await renderPdfPageCanvas(wrapper, state.currentPage);
        updateNavigationIndicators();
        return;
    }

    if (state.viewMode === 'single') {
        el.pageNavControls.classList.remove('hidden');
        const pageData = state.pages[state.currentPage - 1];
        const sheet = document.createElement('article');
        sheet.className = 'web-page-sheet rounded-2xl p-6 sm:p-10 md:p-12 animate-page-enter';

        if (pageData.isScanned && state.pdfDoc) {
            sheet.innerHTML = `<div class="badge-pill mb-4 text-xs font-mono px-3 py-1.5 rounded-xl inline-block">${dict.scannedBadge}</div>`;
            el.pagesOutput.appendChild(sheet);
            await renderPdfPageCanvas(sheet, state.currentPage);
        } else {
            sheet.innerHTML = `
                <div class="article-prose ${fontClass} mx-auto">${pageData.html || `<p class="muted-text italic">${dict.emptyPage}</p>`}</div>
                <footer class="mt-10 pt-4 border-t border-themed flex items-center justify-between text-xs font-mono muted-text">
                    <span>${dict.pageLong(state.currentPage, state.totalPages)}</span>
                    <span>${dict.pageWordCount(pageData.wordCount)}</span>
                </footer>
            `;
            el.pagesOutput.appendChild(sheet);
        }
        window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
        el.pageNavControls.classList.add('hidden');
        const continuousArticle = document.createElement('article');
        continuousArticle.className = 'web-page-sheet rounded-2xl p-6 sm:p-10 md:p-12 animate-page-enter';
        const proseContainer = document.createElement('div');
        proseContainer.className = `article-prose ${fontClass} mx-auto`;
        continuousArticle.appendChild(proseContainer);
        el.pagesOutput.appendChild(continuousArticle);

        for (let i = 0; i < state.pages.length; i++) {
            const pageNum = i + 1;
            const pageData = state.pages[i];
            if (pageNum > 1) {
                const divider = document.createElement('div');
                divider.className = 'flex items-center gap-3 my-10 select-none';
                divider.innerHTML = `<div class="h-px flex-1 border-t border-themed"></div><span class="font-mono text-[11px] uppercase tracking-wider muted-text px-3 py-1 rounded-full border border-themed">${dict.dividerPage(pageNum)}</span><div class="h-px flex-1 border-t border-themed"></div>`;
                proseContainer.appendChild(divider);
            }
            if (pageData.isScanned && state.pdfDoc) {
                const scanWrap = document.createElement('div');
                scanWrap.className = 'my-6';
                proseContainer.appendChild(scanWrap);
                await renderPdfPageCanvas(scanWrap, pageNum);
            } else {
                const block = document.createElement('div');
                block.innerHTML = pageData.html;
                proseContainer.appendChild(block);
            }
        }
    }
    updateNavigationIndicators();
}

async function renderPdfPageCanvas(container, pageNum) {
    const canvas = document.createElement('canvas');
    canvas.className = 'raw-pdf-canvas shadow-xl border border-themed mx-auto block';
    container.appendChild(canvas);

    const page = await state.pdfDoc.getPage(pageNum);
    const maxWidth = container.clientWidth ? container.clientWidth - 16 : 680;
    const unscaled = page.getViewport({ scale: 1 });
    const dpr = Math.min(window.devicePixelRatio || 1.5, 2.2);
    const viewport = page.getViewport({ scale: Math.max(1, (maxWidth / unscaled.width) * dpr) });

    canvas.width = viewport.width;
    canvas.height = viewport.height;
    await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
}

// ==================== DOWNLOAD STYLED PDF ====================
async function downloadFormattedPdf() {
    if (!state.pages || state.pages.length === 0) return;
    const dict = t();

    // Fallback to native print if html2pdf failed to load
    if (typeof window.html2pdf === 'undefined') {
        window.print();
        return;
    }

    const host = document.createElement('div');
    host.style.position = 'fixed';
    host.style.left = '-100000px';
    host.style.top = '0';
    host.style.width = '794px';
    host.style.zIndex = '-1';
    document.body.appendChild(host);

    try {
        el.loadingTitleText.textContent = dict.exportingTitle;
        el.loadingStatusText.textContent = dict.exportingPrepare;
        el.loadingModal.classList.remove('hidden');

        const fontClass = state.fontType === 'serif' ? 'font-serif-mode' : 'font-sans-mode';
        const computedBg = getComputedStyle(document.documentElement).getPropertyValue('--bg-card').trim() || THEME_COLORS[state.theme];

        // Collect all content nodes from all pages
        const sourceNodes = [];

        const titleBlock = document.createElement('div');
        titleBlock.style.marginBottom = '22px';
        titleBlock.style.paddingBottom = '14px';
        titleBlock.style.borderBottom = '1px solid var(--border)';
        titleBlock.innerHTML = `<h1 style="margin:0;font-size:1.75em;line-height:1.25;">${escapeSimple(state.docTitle || 'Document')}</h1>`;
        sourceNodes.push(titleBlock);

        for (let i = 0; i < state.pages.length; i++) {
            const p = state.pages[i];
            if (p.isScanned && state.pdfDoc) {
                const page = await state.pdfDoc.getPage(i + 1);
                const viewport = page.getViewport({ scale: 1.5 });
                const c = document.createElement('canvas');
                c.width = viewport.width;
                c.height = viewport.height;
                await page.render({ canvasContext: c.getContext('2d'), viewport }).promise;
                const fig = document.createElement('figure');
                fig.className = 'pdf-embedded-figure';
                fig.innerHTML = `<img src="${c.toDataURL('image/jpeg', 0.88)}" alt="" />`;
                sourceNodes.push(fig);
            } else if (p.html) {
                const temp = document.createElement('div');
                temp.innerHTML = p.html;
                Array.from(temp.children).forEach(child => sourceNodes.push(child));
            }
        }

        // Virtual A4 pagination with widow/orphan heading and block protection
        const MAX_CONTENT_H = 975;
        const exportPages = [];

        const createExportPage = () => {
            const pageEl = document.createElement('div');
            pageEl.className = 'pdf-export-page';
            pageEl.style.backgroundColor = computedBg;

            const contentEl = document.createElement('div');
            contentEl.className = `article-prose ${fontClass}`;

            const footerEl = document.createElement('div');
            footerEl.className = 'pdf-export-footer';

            pageEl.appendChild(contentEl);
            pageEl.appendChild(footerEl);
            host.appendChild(pageEl);
            exportPages.push({ pageEl, contentEl, footerEl });
            return { pageEl, contentEl, footerEl };
        };

        let current = createExportPage();

        for (let i = 0; i < sourceNodes.length; i++) {
            const node = sourceNodes[i];
            const isHeading = /^H[1-3]$/.test(node.tagName);

            current.contentEl.appendChild(node);
            const overflows = current.contentEl.scrollHeight > MAX_CONTENT_H;

            // Orphan heading protection: keep heading glued to at least ~90px of following content
            const headingNearBottom = isHeading && current.contentEl.children.length > 1 && (MAX_CONTENT_H - current.contentEl.scrollHeight < 95);

            if ((overflows || headingNearBottom) && current.contentEl.children.length > 1) {
                current.contentEl.removeChild(node);
                current = createExportPage();
                current.contentEl.appendChild(node);
            }
        }

        // Fill footers with final page numbers
        const totalExportPages = exportPages.length;
        exportPages.forEach((p, idx) => {
            p.footerEl.innerHTML = `<span>${escapeSimple(state.docTitle || '')}</span><span>${idx + 1} / ${totalExportPages}</span>`;
        });

        const safeName = (state.docTitle || 'document')
            .replace(/[^a-z0-9áéíóúüñ\-_\s]/gi, '')
            .trim()
            .replace(/\s+/g, '_');
        const filename = `${safeName}_${state.readingStyle}_${state.theme}.pdf`;

        const opt = {
            margin: 0,
            filename,
            image: { type: 'jpeg', quality: 0.92 },
            html2canvas: {
                scale: 2,
                useCORS: true,
                backgroundColor: computedBg,
                logging: false,
                windowWidth: 794
            },
            jsPDF: { unit: 'px', format: [794, 1123], orientation: 'portrait', hotfixes: ['px_scaling'] }
        };

        el.loadingStatusText.textContent = dict.exportingPage(1, totalExportPages);
        let worker = window.html2pdf().set(opt).from(exportPages[0].pageEl).toPdf();

        for (let i = 1; i < totalExportPages; i++) {
            const pageIndex = i;
            worker = worker
                .get('pdf')
                .then(pdf => {
                    el.loadingStatusText.textContent = dict.exportingPage(pageIndex + 1, totalExportPages);
                    pdf.addPage([794, 1123], 'portrait');
                })
                .from(exportPages[pageIndex].pageEl)
                .toContainer()
                .toCanvas()
                .toPdf();
        }

        el.loadingStatusText.textContent = dict.exportingSaving;
        await worker.save();
    } catch (err) {
        console.error('Styled PDF export error:', err);
        window.print();
    } finally {
        host.remove();
        el.loadingModal.classList.add('hidden');
    }
}

function escapeSimple(str) {
    return (str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// ==================== NAVIGATION & CONTROLS ====================
function updateNavigationIndicators() {
    el.topPageIndicator.textContent = t().pageShort(state.currentPage, state.totalPages);
    el.bottomPageIndicator.textContent = `${state.currentPage} / ${state.totalPages}`;
    el.btnPrev.disabled = state.currentPage <= 1;
    el.btnNext.disabled = state.currentPage >= state.totalPages;

    if (state.viewMode === 'single' || state.showOriginal) {
        const pct = Math.round((state.currentPage / state.totalPages) * 100);
        el.progressBar.style.width = `${pct}%`;
    }
}

window.addEventListener('scroll', () => {
    if (state.viewMode === 'continuous' && !state.showOriginal && state.totalPages > 0) {
        const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
        const pct = maxScroll > 0 ? Math.min(100, Math.max(0, (window.scrollY / maxScroll) * 100)) : 100;
        el.progressBar.style.width = `${pct}%`;
    }
}, { passive: true });

function goToPage(targetPage) {
    const clamped = Math.max(1, Math.min(state.totalPages, targetPage));
    if (clamped === state.currentPage) return;
    state.currentPage = clamped;
    saveDocProgress(state.docKey, state.currentPage);
    renderCurrentView();
}

el.btnPrev.addEventListener('click', () => goToPage(state.currentPage - 1));
el.btnNext.addEventListener('click', () => goToPage(state.currentPage + 1));

document.addEventListener('keydown', (e) => {
    if (el.readerContainer.classList.contains('hidden')) return;
    if (state.viewMode === 'single' || state.showOriginal) {
        if (e.key === 'ArrowRight') { e.preventDefault(); goToPage(state.currentPage + 1); }
        else if (e.key === 'ArrowLeft') { e.preventDefault(); goToPage(state.currentPage - 1); }
    }
});

let touchStartX = 0;
let touchStartY = 0;
el.readerContainer.addEventListener('touchstart', (e) => {
    if (e.touches.length === 1) {
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
    }
}, { passive: true });
el.readerContainer.addEventListener('touchend', (e) => {
    if (state.viewMode !== 'single' && !state.showOriginal) return;
    const dx = e.changedTouches[0].clientX - touchStartX;
    const dy = e.changedTouches[0].clientY - touchStartY;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        goToPage(dx < 0 ? state.currentPage + 1 : state.currentPage - 1);
    }
}, { passive: true });

function updateModeUI() {
    el.btnModeSingle.classList.toggle('active', state.viewMode === 'single' && !state.showOriginal);
    el.btnModeContinuous.classList.toggle('active', state.viewMode === 'continuous' && !state.showOriginal);
    el.originalBtnLabel.textContent = state.showOriginal ? t().articleBtn : t().originalBtn;
}

el.btnModeSingle.addEventListener('click', () => {
    state.viewMode = 'single';
    state.showOriginal = false;
    savePreference('VIEW_MODE', 'single');
    updateModeUI();
    renderCurrentView();
});

el.btnModeContinuous.addEventListener('click', () => {
    state.viewMode = 'continuous';
    state.showOriginal = false;
    savePreference('VIEW_MODE', 'continuous');
    updateModeUI();
    renderCurrentView();
});

if (el.selectReadingStyle) {
    el.selectReadingStyle.addEventListener('change', (e) => {
        applyReadingStyle(e.target.value);
    });
}

el.btnToggleTheme.addEventListener('click', () => {
    const idx = THEMES.indexOf(state.theme);
    applyTheme(THEMES[(idx + 1) % THEMES.length]);
});

el.btnToggleFont.addEventListener('click', () => {
    state.fontType = state.fontType === 'serif' ? 'sans' : 'serif';
    savePreference('FONT', state.fontType);
    applyFontUI();
    document.querySelectorAll('.article-prose').forEach(node => {
        node.classList.toggle('font-serif-mode', state.fontType === 'serif');
        node.classList.toggle('font-sans-mode', state.fontType === 'sans');
    });
});

function changeFontSize(delta) {
    state.fontSizeRem = Math.max(0.95, Math.min(1.55, Math.round((state.fontSizeRem + delta) * 100) / 100));
    savePreference('FONT_SIZE', state.fontSizeRem);
    document.documentElement.style.setProperty('--article-font-size', `${state.fontSizeRem}rem`);
}

el.btnFontDown.addEventListener('click', () => changeFontSize(-0.075));
el.btnFontUp.addEventListener('click', () => changeFontSize(0.075));

if (el.btnDownloadPdf) {
    el.btnDownloadPdf.addEventListener('click', () => {
        downloadFormattedPdf();
    });
}

el.btnToggleOriginal.addEventListener('click', () => {
    if (!state.pdfDoc) return;
    state.showOriginal = !state.showOriginal;
    updateModeUI();
    renderCurrentView();
});