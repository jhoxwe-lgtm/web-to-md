# Web to MD

Extensión de navegador (Manifest V3) que exporta una página web completa o un elemento seleccionado a **Markdown limpio**, ideal para usar como contexto en herramientas de IA.

## Funcionalidades

- **Página completa**:
  - **Copiar**: Convierte el contenido de la página actual a Markdown y lo copia al portapapeles.
  - **Descargar**: Genera y descarga un archivo `.md` con el contenido de la página.
- **Seleccionar elemento**:
  - Activa un inspector visual para elegir un elemento específico de la página y copiarlo o descargarlo en formato Markdown.

## Instalación (Chrome, Edge, Brave)

1. Descarga o clona este repositorio:
   ```bash
   git clone https://github.com/jhoxwe-lgtm/web-to-md.git
   ```
2. Abre la página de extensiones de tu navegador:
   - Chrome: `chrome://extensions/`
   - Edge: `edge://extensions/`
   - Brave: `brave://extensions/`
3. Activa el **Modo de desarrollador** (*Developer mode*).
4. Haz clic en **Cargar descomprimida** (*Load unpacked*) y selecciona la carpeta `web-to-md`.

## Estructura del proyecto

- `manifest.json` — Configuración de la extensión (Manifest V3).
- `background.js` — Service worker para la descarga de archivos `.md`.
- `popup/` — Interfaz del popup (`popup.html`, `popup.css`, `popup.js`).
- `content/` — Scripts de conversión a Markdown (`converter.js`) e inspector de elementos (`inspector.js`).
- `icons/` — Íconos de la extensión.
- `tests/` — Página de pruebas (`test-page.html`).
