<div align="center">

<img src="icons/logo.svg" alt="Web to MD Logo" width="96" height="96" />

# Web to MD

**Convierte cualquier página web o bloque seleccionado en Markdown limpio, listo para tus prompts de IA.**

<p>
  <img src="https://img.shields.io/badge/Manifest-V3-FF2A54?style=for-the-badge&labelColor=12080A" alt="Manifest V3" />
  <img src="https://img.shields.io/badge/Versión-0.1.0-FF5167?style=for-the-badge&labelColor=12080A" alt="Versión 0.1.0" />
  <img src="https://img.shields.io/badge/Zero_Dependencies-65DCAB?style=for-the-badge&labelColor=12080A" alt="Zero Dependencies" />
</p>

<p>
  <a href="https://github.com/jhoxwe-lgtm/web-to-md/releases/download/v0.1.0/web-to-md-v0.1.0.zip">
    <img src="https://img.shields.io/badge/Descargar_Extensión_(ZIP)-v0.1.0-FF2A54?style=for-the-badge&logo=googlechrome&logoColor=FCDBDB&labelColor=12080A" alt="Descargar Web to MD v0.1.0" />
  </a>
</p>

</div>

---

## Qué hace

| Modo | Acción | Ideal para |
| :--- | :--- | :--- |
| **Página completa** | Copia al portapapeles o descarga un `.md` | Documentación, artículos y guías completas |
| **Seleccionar elemento** | Inspector visual para elegir un bloque exacto | Secciones específicas, tablas o respuestas puntuales |

- **Markdown limpio:** Limpia scripts, estilos y ruido innecesario para obtener texto estructurado.
- **Privacidad primero:** Protege campos sensibles (contraseñas, tokens, correos, tarjetas) al exportar.
- **100% local:** Todo se procesa directamente en tu navegador, sin servidores externos.

---

## Instalación rápida

Compatible con **Chrome**, **Edge**, **Brave** y cualquier navegador basado en Chromium.

1. **Descarga directa:** [web-to-md-v0.1.0.zip](https://github.com/jhoxwe-lgtm/web-to-md/releases/download/v0.1.0/web-to-md-v0.1.0.zip) y descomprímelo en una carpeta *(o clona el repo con `git clone https://github.com/jhoxwe-lgtm/web-to-md.git`)*.
2. Abre la página de extensiones de tu navegador:
   - `chrome://extensions/` · `edge://extensions/` · `brave://extensions/`
3. Activa el **Modo de desarrollador** (*Developer mode*) arriba a la derecha.
4. Haz clic en **Cargar descomprimida** (*Load unpacked*) y selecciona la carpeta del proyecto.

---

## Tecnologías

<p>
  <img src="https://img.shields.io/badge/JavaScript-ES6+-FF2A54?style=flat-square&logo=javascript&logoColor=FCDBDB&labelColor=12080A" alt="JavaScript" />
  <img src="https://img.shields.io/badge/HTML5-Estructura-FF5167?style=flat-square&logo=html5&logoColor=FCDBDB&labelColor=12080A" alt="HTML5" />
  <img src="https://img.shields.io/badge/CSS3-Neon_UI-FF8890?style=flat-square&logo=css3&logoColor=FCDBDB&labelColor=12080A" alt="CSS3" />
  <img src="https://img.shields.io/badge/Chrome_API-Manifest_V3-65DCAB?style=flat-square&logo=googlechrome&logoColor=FCDBDB&labelColor=12080A" alt="Chrome Extensions API" />
  <img src="https://img.shields.io/badge/Markdown-Export-FFB3B5?style=flat-square&logo=markdown&logoColor=FCDBDB&labelColor=12080A" alt="Markdown" />
</p>

### Paleta de la interfaz

<p>
  <img src="https://img.shields.io/badge/Surface-%2312080A-12080A?style=flat-square&labelColor=261316" alt="#12080A" />
  <img src="https://img.shields.io/badge/Neon_Crimson-%23FF2A54-FF2A54?style=flat-square&labelColor=12080A" alt="#FF2A54" />
  <img src="https://img.shields.io/badge/Primary-%23FF5167-FF5167?style=flat-square&labelColor=12080A" alt="#FF5167" />
  <img src="https://img.shields.io/badge/Soft_Glow-%23FF8890-FF8890?style=flat-square&labelColor=12080A" alt="#FF8890" />
  <img src="https://img.shields.io/badge/Success-%2365DCAB-65DCAB?style=flat-square&labelColor=12080A" alt="#65DCAB" />
</p>

---

## Estructura

```text
web-to-md/
├── manifest.json       # Configuración Manifest V3 y permisos
├── background.js       # Service worker para descargas .md
├── popup/              # Interfaz neón (HTML, CSS, JS)
├── content/            # Conversor HTML→MD e inspector visual
├── icons/              # Logo SVG e íconos de la extensión
└── tests/              # Página de prueba local
```

<div align="center">
  <sub>Hecho para compartir contexto limpio con IA · Sin dependencias</sub>
</div>
