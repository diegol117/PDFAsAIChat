import { loadPreferences, savePreference, loadDocProgress, saveDocProgress } from './storage.js';
import { convertTextContentToHTML } from './parser.js';
import { getSampleDocument } from './sample.js';
import { TRANSLATIONS } from './i18n.js';

if (typeof pdfjsLib !== 'undefined') {
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
}

const prefs = loadPreferences();
const THEMES = ['dark', 'sepia', 'light'];
const THEME_COLORS = { dark: '#0b0d10', sepia: '#f4ecd8', light: '#f6f8fa' };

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
    loadingStatusText: document.getElementById('loading-status-text'),
    topToolbar: document.getElementById('top-toolbar'),
    progressBar: document.getElementById('reading-progress-bar'),
    topPageIndicator: document.getElementById('top-page-indicator'),
    btnModeSingle: document.getElementById('btn-mode-single'),
    btnModeContinuous: document.getElementById('btn-mode-continuous'),
    btnToggleTheme: document.getElementById('btn-toggle-theme'),
    themeLabel: document.getElementById('theme-label'),
    btnToggleFont: document.getElementById('btn-toggle-font'),
    fontLabel: document.getElementById('font-label'),
    btnFontDown: document.getElementById('btn-font-down'),
    btnFontUp: document.getElementById('btn-font-up'),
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

    // Update static elements
    document.querySelectorAll('[data-i18n]').forEach(node => {
        const key = node.getAttribute('data-i18n');
        if (typeof dict[key] === 'string') {
            node.textContent = dict[key];
        }
    });

    // Update titles / tooltips
    document.querySelectorAll('[data-i18n-title]').forEach(node => {
        const key = node.getAttribute('data-i18n-title');
        if (typeof dict[key] === 'string') {
            node.setAttribute('title', dict[key]);
        }
    });

    // Update all EN/ES toggle badges
    document.querySelectorAll('.lang-badge').forEach(badge => {
        badge.textContent = state.lang.toUpperCase();
    });

    // Update dynamic labels
    el.themeLabel.textContent = dict.themes[state.theme];
    el.originalBtnLabel.textContent = state.showOriginal ? dict.articleBtn : dict.originalBtn;

    // If sample is open, switch sample text to selected language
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
    state.theme = theme;
    document.documentElement.setAttribute('data-theme', theme);
    el.themeLabel.textContent = t().themes[theme];
    if (el.metaThemeColor) {
        el.metaThemeColor.setAttribute('content', THEME_COLORS[theme]);
    }
    savePreference('THEME', theme);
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
applyFontUI();

// Bind all language switcher buttons
['btn-toggle-lang-landing', 'btn-toggle-lang-reader', 'btn-toggle-lang-footer'].forEach(id => {
    const btn = document.getElementById(id);
    if (btn) {
        btn.addEventListener('click', () => {
            applyLanguage(state.lang === 'en' ? 'es' : 'en');
        });
    }
});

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
            const parsed = convertTextContentToHTML(textContent);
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

el.btnToggleOriginal.addEventListener('click', () => {
    if (!state.pdfDoc) return;
    state.showOriginal = !state.showOriginal;
    updateModeUI();
    renderCurrentView();
});
