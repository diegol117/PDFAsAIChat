/**
 * Built-in sample document in English (default) and Spanish.
 */
export function getSampleDocument(lang = 'en') {
    if (lang === 'es') {
        return {
            docKey: 'sample_editorial_v3_es',
            docTitle: 'Arquitectura de Lectura Digital y Modularización Web',
            pages: [
                {
                    wordCount: 145,
                    isScanned: false,
                    html: `
                        <h1>El renacimiento de la lectura editorial en la web</h1>
                        <p>Durante años, leer documentos técnicos o ensayos largos en pantallas digitales significó lidiar con fondos blancos deslumbrantes y diseños rígidos pensados exclusivamente para el papel impreso. Hoy, las plataformas editoriales modernas priorizan la comodidad visual y la fluidez tipográfica.</p>
                        <blockquote>"Una buena interfaz de lectura desaparece por completo, dejando únicamente al lector y las ideas del autor en un entorno sereno."</blockquote>
                        <h2>Principios clave de legibilidad</h2>
                        <ul>
                            <li>Mantener una medida de línea óptima cercana a los 68 caracteres por renglón.</li>
                            <li>Ofrecer temas adaptables (Oscuro, Sepia y Claro) para cada momento del día.</li>
                            <li>Permitir alternar entre tipografías Serif clásicas y Sans-serif geométricas.</li>
                        </ul>
                    `
                },
                {
                    wordCount: 95,
                    isScanned: false,
                    html: `
                        <h2>Listo para GitHub Pages</h2>
                        <p>Al separar el HTML, las hojas de estilo y la lógica JavaScript en módulos independientes, el proyecto se vuelve fácil de mantener y escalar sin servidores ni compilación.</p>
                        <pre><code>// Configuración del lector
const reader = {
  themes: ["dark", "sepia", "light"],
  languages: ["en", "es"],
  privacy: "100% client-side"
};</code></pre>
                    `
                }
            ]
        };
    }

    return {
        docKey: 'sample_editorial_v3_en',
        docTitle: 'Digital Reading Architecture & Editorial Web Design',
        pages: [
            {
                wordCount: 142,
                isScanned: false,
                html: `
                    <h1>The renaissance of editorial reading on the web</h1>
                    <p>For years, reading long technical documents or books in PDF format meant pinching, zooming, and staring at harsh white backgrounds built for print. Modern editorial interfaces put visual comfort and typographic flow first.</p>
                    <blockquote>"A great reading interface disappears completely, leaving only the reader and the author's ideas in a calm space."</blockquote>
                    <h2>Core principles of readability</h2>
                    <ul>
                        <li>Keep an optimal line measure near 68 characters per row.</li>
                        <li>Provide adaptable themes (Dark, Sepia, and Light) for any time of day.</li>
                        <li>Allow switching between classic Serif and geometric Sans-serif typefaces.</li>
                    </ul>
                `
            },
            {
                wordCount: 92,
                isScanned: false,
                html: `
                    <h2>Built for GitHub Pages</h2>
                    <p>By splitting HTML, stylesheets, and JavaScript into clean ES modules, this project stays lightweight, fast, and easy to extend—with zero backend servers and 100% local privacy.</p>
                    <pre><code>// Reader configuration
const reader = {
  themes: ["dark", "sepia", "light"],
  languages: ["en", "es"],
  privacy: "100% client-side"
};</code></pre>
                `
            }
        ]
    };
}
