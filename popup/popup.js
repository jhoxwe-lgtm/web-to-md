const RESTRICTED_PREFIXES = [
  "chrome://",
  "chrome-extension://",
  "edge://",
  "about:",
  "devtools://",
  "view-source:",
  "brave://",
  "opera://"
];

const RESTRICTED_ORIGINS = [
  "https://chrome.google.com/webstore",
  "https://chromewebstore.google.com",
  "https://microsoftedge.microsoft.com/addons"
];

const buttons = {
  pageDownload: document.getElementById("btn-page-download"),
  pageCopy: document.getElementById("btn-page-copy"),
  selectDownload: document.getElementById("btn-select-download"),
  selectCopy: document.getElementById("btn-select-copy")
};

const statusEl = document.getElementById("status");

const buttonFeedbackIcons = {
  check:
    '<path d="M5 13l4 4L19 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
  taskAlt:
    '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8.5 12.5l2.5 2.5 4.5-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>'
};

const buttonDefaults = new Map();
Object.values(buttons).forEach((btn) => {
  const iconEl = btn.querySelector(".btn-icon");
  const labelEl = btn.querySelector(".btn-label");
  buttonDefaults.set(btn, {
    icon: iconEl ? iconEl.innerHTML : "",
    label: labelEl ? labelEl.textContent : ""
  });
});

let feedbackResetTimer = null;
let activeTab = null;

function resetButtonFeedback() {
  Object.values(buttons).forEach((btn) => {
    btn.classList.remove("is-selected");
    const orig = buttonDefaults.get(btn);
    const iconEl = btn.querySelector(".btn-icon");
    const labelEl = btn.querySelector(".btn-label");
    if (iconEl && orig) iconEl.innerHTML = orig.icon;
    if (labelEl && orig) labelEl.textContent = orig.label;
  });
}

function triggerButtonFeedback(btn, label, iconKey) {
  if (feedbackResetTimer) {
    clearTimeout(feedbackResetTimer);
  }
  resetButtonFeedback();

  void btn.offsetWidth;
  btn.classList.add("is-selected");

  const iconEl = btn.querySelector(".btn-icon");
  const labelEl = btn.querySelector(".btn-label");
  if (iconEl && buttonFeedbackIcons[iconKey]) {
    iconEl.innerHTML = buttonFeedbackIcons[iconKey];
  }
  if (labelEl) {
    labelEl.textContent = label;
  }

  feedbackResetTimer = setTimeout(resetButtonFeedback, 2000);
}

function setStatus(message, type = "info") {
  if (!message) {
    statusEl.hidden = true;
    statusEl.textContent = "";
    statusEl.className = "status";
    return;
  }
  statusEl.textContent = message;
  statusEl.className = `status ${type}`;
  statusEl.hidden = false;
}

function setButtonsDisabled(disabled) {
  Object.values(buttons).forEach((btn) => {
    btn.disabled = disabled;
  });
}

function getTabAccessError(tab) {
  if (!tab || typeof tab.id !== "number") {
    return "No se encontró una pestaña activa.";
  }

  const url = tab.url || "";
  if (!url) {
    return "Esta pestaña no permite el acceso de extensiones.";
  }

  const lowerUrl = url.toLowerCase();
  if (RESTRICTED_PREFIXES.some((prefix) => lowerUrl.startsWith(prefix))) {
    return "Las páginas internas del navegador no son accesibles para extensiones.";
  }

  if (RESTRICTED_ORIGINS.some((origin) => lowerUrl.startsWith(origin))) {
    return "La tienda de extensiones bloquea la ejecución de scripts.";
  }

  return null;
}

async function init() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    activeTab = tab || null;

    const accessError = getTabAccessError(activeTab);
    if (accessError) {
      setButtonsDisabled(true);
      setStatus(accessError, "error");
      return;
    }

    setButtonsDisabled(false);
    if (activeTab.url.toLowerCase().startsWith("file://")) {
      setStatus(
        "Archivo local detectado. Si falla la exportación, habilita 'Permitir acceso a URLs de archivo' en la extensión.",
        "info"
      );
    }
  } catch (err) {
    setButtonsDisabled(true);
    setStatus(
      `No se pudo consultar la pestaña activa: ${err?.message || "error desconocido"}.`,
      "error"
    );
  }
}

function fallbackBlobDownload(filename, content) {
  let objectUrl = "";
  try {
    const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
    objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = filename || "pagina.md";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    return { ok: true };
  } catch (err) {
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
    }
    return {
      ok: false,
      error: err?.message || "No se pudo descargar el archivo con Blob."
    };
  }
}

function sendMessageAsync(message) {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage(message, (response) => {
      if (chrome.runtime.lastError) {
        resolve({
          ok: false,
          error: chrome.runtime.lastError.message || "Error de comunicación con el service worker."
        });
        return;
      }
      resolve(response || { ok: false, error: "Sin respuesta del service worker." });
    });
  });
}

async function copyMarkdown(text) {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
    try {
      await navigator.clipboard.writeText(text);
      return { ok: true };
    } catch {
      // Fall through to execCommand fallback
    }
  }

  let textarea = null;
  try {
    textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.top = "-9999px";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    const copied = document.execCommand("copy");
    if (!copied) {
      return { ok: false, error: "El navegador bloqueó la copia al portapapeles." };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err?.message || "No se pudo copiar el Markdown al portapapeles."
    };
  } finally {
    if (textarea) {
      textarea.remove();
    }
  }
}

async function convertActivePage() {
  if (!activeTab || typeof activeTab.id !== "number") {
    return { ok: false, error: "No hay una pestaña activa válida." };
  }

  try {
    await chrome.scripting.executeScript({
      target: { tabId: activeTab.id },
      files: ["content/converter.js"]
    });

    const results = await chrome.scripting.executeScript({
      target: { tabId: activeTab.id },
      func: () => globalThis.__extmdConverter?.convertPage()
    });

    const result = results?.[0]?.result;
    if (!result || result.ok !== true || typeof result.markdown !== "string") {
      return {
        ok: false,
        error: result?.error || "No se pudo obtener el Markdown de la página."
      };
    }

    return result;
  } catch (err) {
    return {
      ok: false,
      error:
        err?.message ||
        "No se pudo inyectar el conversor en esta pestaña. Verifica los permisos."
    };
  }
}

async function handlePageDownload() {
  setButtonsDisabled(true);
  setStatus("");

  try {
    const result = await convertActivePage();
    if (!result.ok) {
      setStatus(result.error, "error");
      return;
    }

    const downloadRes = await sendMessageAsync({
      type: "DOWNLOAD_MD",
      filename: result.filename,
      content: result.markdown,
      fallbackName: "pagina"
    });

    if (downloadRes.ok) {
      setStatus("");
      triggerButtonFeedback(buttons.pageDownload, "Listo", "taskAlt");
      return;
    }

    if (downloadRes.code === "SIZE_LIMIT") {
      const blobRes = fallbackBlobDownload(result.filename, result.markdown);
      if (blobRes.ok) {
        setStatus("");
        triggerButtonFeedback(buttons.pageDownload, "Listo", "taskAlt");
      } else {
        setStatus(`Falló la descarga alternativa: ${blobRes.error}`, "error");
      }
      return;
    }

    setStatus(`No se pudo descargar: ${downloadRes.error}`, "error");
  } finally {
    setButtonsDisabled(false);
  }
}

async function handlePageCopy() {
  setButtonsDisabled(true);
  setStatus("");

  try {
    const result = await convertActivePage();
    if (!result.ok) {
      setStatus(result.error, "error");
      return;
    }

    const copyRes = await copyMarkdown(result.markdown);
    if (copyRes.ok) {
      setStatus("");
      triggerButtonFeedback(buttons.pageCopy, "¡Copiado!", "check");
    } else {
      setStatus(`No se pudo copiar: ${copyRes.error}`, "error");
    }
  } finally {
    setButtonsDisabled(false);
  }
}

async function handleSelectMode(action) {
  if (!activeTab || typeof activeTab.id !== "number") {
    setStatus("No hay una pestaña activa válida.", "error");
    return;
  }

  setButtonsDisabled(true);
  setStatus("Activando selector de elementos...", "info");

  try {
    await chrome.scripting.executeScript({
      target: { tabId: activeTab.id },
      files: ["content/converter.js", "content/inspector.js"]
    });

    const results = await chrome.scripting.executeScript({
      target: { tabId: activeTab.id },
      func: (selectedAction) => globalThis.__extmdInspector?.start(selectedAction),
      args: [action]
    });

    const result = results?.[0]?.result;
    if (!result || result.ok !== true) {
      setStatus(
        result?.error || "No se pudo activar el inspector en esta pestaña.",
        "error"
      );
      setButtonsDisabled(false);
      return;
    }

    window.close();
  } catch (err) {
    setStatus(
      err?.message || "No se pudo inyectar el inspector en esta pestaña.",
      "error"
    );
    setButtonsDisabled(false);
  }
}

buttons.pageDownload.addEventListener("click", handlePageDownload);
buttons.pageCopy.addEventListener("click", handlePageCopy);
buttons.selectDownload.addEventListener("click", () => handleSelectMode("download"));
buttons.selectCopy.addEventListener("click", () => handleSelectMode("copy"));

init();
