# PDFAsAIChat — Chat-Style Editorial PDF Reader

Free, privacy-first web application that transforms any PDF document into a clean, distraction-free reading experience—styled like reading a **Gemini or GPT chat**. Read comfortably on mobile or desktop with **Dark**, **Sepia**, and **Light** modes, 100% locally in your browser with zero uploads.

## Features
- **Gemini / GPT Chat-Like Reading:** Crisp dark-mode canvas, balanced line width, modern sans/serif typography, and clean code/quote blocks inspired by AI chat interfaces.
- **100% Client-Side Privacy:** Powered by PDF.js directly in your browser. Files never leave your device.
- **3 Reading Themes:** Switch smoothly between Dark, Sepia, and Light modes.
- **Bilingual UI (EN / ES):** Defaults to English with instant switching to Spanish.
- **Persistent Reading Progress:** Automatically saves your last read page per file, font choice, font size, theme, and language in `localStorage`.
- **Smart Editorial Formatting:** Reconstructs headings, lists, blockquotes, code blocks, and separates novel dialogue cleanly.
- **Mobile & Desktop Friendly:** Touch swipe navigation, keyboard arrow keys, and single-page or continuous scroll modes.
- **GitHub Pages & SEO Ready:** Includes Open Graph tags, Twitter Cards, JSON-LD structured data, `sitemap.xml`, `robots.txt`, and `manifest.json`.

## Supported PDFs & Best Use Cases
PDFAsAIChat works best with **text-based, linear-reading documents**:
- Novels, fiction, and literature books (including dialogue with em/en dashes `—`, `–`)
- Essays, articles, blog exports, and non-fiction books
- Study notes, prose-heavy guides, and technical documentation with simple code snippets

### Limitations (Not Recommended For)
- **PDFs with complex tables** (multi-column layouts or dense data grids may flatten out of order)
- **LaTeX / math-heavy documents** (equations, matrices, fractions, and special scientific symbols will not render properly as formatted math)
- **Scanned / image-only PDFs** (displayed using the fallback original PDF canvas view instead of extracted article text)

*(Tip: Use the **Original PDF** toggle button in the toolbar anytime you want to inspect a table, figure, or formula in its original layout.)*

## Run Locally (ZIP / Repository)
Because the app uses ES modules (`<script type="module">`), it is best run from a local web server rather than opened directly with `file://`:
- **Windows (Double-click):** Extract the ZIP and double-click `start-local.bat` in the project root (requires Python or Node.js/`npx`). To launch from the Desktop without moving the script, create a Desktop shortcut to `start-local.bat`.
- **Linux / macOS / Git Bash:** Run `./start-local.sh` from the project directory (optionally pass a custom port, e.g., `./start-local.sh 8080`).

## Live Demo & Links
- **Live App:** [https://diegol117.github.io/PDFAsAIChat/](https://diegol117.github.io/PDFAsAIChat/)
- **Repository:** [https://github.com/diegol117/PDFAsAIChat](https://github.com/diegol117/PDFAsAIChat)
- **LinkedIn:** [Diego M. Linares A.](https://www.linkedin.com/in/diegolinares117/)
- **Website:** [https://diegol117.github.io/](https://diegol117.github.io/)

## Setup on GitHub Pages
1. Upload the contents of this folder to the root of your GitHub repository (`PDFAsAIChat`).
2. Go to **Settings > Pages**, choose `main` and `/ (root)`, and click **Save**.
3. Wait a minute for GitHub Pages to deploy your site at `https://diegol117.github.io/PDFAsAIChat/`.