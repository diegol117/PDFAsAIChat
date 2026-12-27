/**
 * LocalStorage persistence for user preferences and document progress.
 */
const KEYS = {
    FONT: 'pdf_reader_font',
    FONT_SIZE: 'pdf_reader_font_size',
    THEME: 'pdf_reader_theme',
    STYLE: 'pdf_reader_style',
    VIEW_MODE: 'pdf_reader_view_mode',
    LANG: 'pdf_reader_lang'
};

export function loadPreferences() {
    return {
        fontType: localStorage.getItem(KEYS.FONT) || 'serif',
        fontSizeRem: parseFloat(localStorage.getItem(KEYS.FONT_SIZE)) || 1.125,
        theme: localStorage.getItem(KEYS.THEME) || 'dark',
        readingStyle: localStorage.getItem(KEYS.STYLE) || 'ai-chat',
        viewMode: localStorage.getItem(KEYS.VIEW_MODE) || 'single',
        lang: localStorage.getItem(KEYS.LANG) || 'en'
    };
}

export function savePreference(key, value) {
    if (KEYS[key]) {
        localStorage.setItem(KEYS[key], String(value));
    }
}

export function loadDocProgress(docKey, totalPages) {
    if (!docKey) return 1;
    const saved = parseInt(localStorage.getItem(`pdf_prog_${docKey}`), 10);
    return (saved >= 1 && saved <= totalPages) ? saved : 1;
}

export function saveDocProgress(docKey, pageNum) {
    if (docKey) {
        localStorage.setItem(`pdf_prog_${docKey}`, String(pageNum));
    }
}