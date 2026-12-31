(() => {
  if (globalThis.__extmdInspector) {
    return;
  }

  let activeSession = null;

  function showToast(message, isError = false) {
    const toast = document.createElement("div");
    toast.setAttribute("data-extmd-ui", "true");
    toast.textContent = message;
    Object.assign(toast.style, {
      position: "fixed",
      bottom: "16px",
      right: "16px",
      zIndex: "2147483647",
      pointerEvents: "none",
      padding: "8px 12px",
      borderRadius: "0px",
      fontFamily: "'Space Grotesk', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
      fontSize: "12px",
      fontWeight: "600",
      lineHeight: "1.4",
      color: isError ? "#FFB4AB" : "#FCDBDB",
      background: isError ? "#331B1E" : "#1D0E10",
      border: isError ? "1px solid #FF2A54" : "1px solid #65DCAB",
      boxShadow: isError
        ? "0 0 14px rgba(255, 42, 84, 0.35), 0 4px 12px rgba(0, 0, 0, 0.55)"
        : "0 0 14px rgba(101, 220, 171, 0.28), 0 4px 12px rgba(0, 0, 0, 0.55)",
      maxWidth: "320px"
    });
    (document.body || document.documentElement).appendChild(toast);
    setTimeout(() => {
      try {
        toast.remove();
      } catch {
        // Ignore removal errors
      }
    }, 2200);
  }

  function formatSelector(el) {
    if (!el || el.nodeType !== Node.ELEMENT_NODE) {
      return "";
    }
    const tag = (el.tagName || "").toLowerCase();
    const id = el.id ? `#${el.id}` : "";
    let cls = "";
    if (typeof el.className === "string" && el.className.trim()) {
      const firstTwo = el.className
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2);
      if (firstTwo.length > 0) {
        cls = `.${firstTwo.join(".")}`;
      }
    }
    return `${tag}${id}${cls}`.slice(0, 60);
  }

  function isOwnUiNode(node) {
    return (
      node &&
      node.nodeType === Node.ELEMENT_NODE &&
      (node.hasAttribute("data-extmd-ui") || Boolean(node.closest?.("[data-extmd-ui]")))
    );
  }

  function fallbackBlobDownload(filename, content) {
    let objectUrl = "";
    try {
      const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
      objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = filename || "seleccion.md";
      link.setAttribute("data-extmd-ui", "true");
      (document.body || document.documentElement).appendChild(link);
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

  function sendDownloadMessage(filename, content) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage(
          {
            type: "DOWNLOAD_MD",
            filename,
            content,
            fallbackName: "seleccion"
          },
          (response) => {
            if (chrome.runtime.lastError) {
              resolve({
                ok: false,
                error:
                  chrome.runtime.lastError.message ||
                  "Error de comunicación con el service worker."
              });
              return;
            }
            resolve(response || { ok: false, error: "Sin respuesta del service worker." });
          }
        );
      } catch (err) {
        resolve({
          ok: false,
          error: err?.message || "No se pudo enviar la solicitud de descarga."
        });
      }
    });
  }

  function fallbackExecCommandCopy(text) {
    let textarea = null;
    try {
      textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.setAttribute("readonly", "");
      textarea.setAttribute("data-extmd-ui", "true");
      Object.assign(textarea.style, {
        position: "fixed",
        top: "-9999px",
        left: "-9999px",
        opacity: "0"
      });
      (document.body || document.documentElement).appendChild(textarea);
      textarea.focus();
      textarea.select();
      const copied = document.execCommand("copy");
      if (!copied) {
        return { ok: false, error: "El navegador bloqueó la copia al portapapeles." };
      }
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err?.message || "No se pudo copiar al portapapeles."
      };
    } finally {
      if (textarea) {
        textarea.remove();
      }
    }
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
    return fallbackExecCommandCopy(text);
  }

  async function handleExport(target, action) {
    const converter = globalThis.__extmdConverter;
    if (!converter || typeof converter.convertElement !== "function") {
      showToast("Error: conversor no disponible en la página.", true);
      return;
    }

    const result = converter.convertElement(target, "seleccion");
    if (!result || result.ok !== true || typeof result.markdown !== "string") {
      showToast(result?.error || "No se pudo convertir el elemento.", true);
      return;
    }

    if (action === "copy") {
      const copyRes = await copyMarkdown(result.markdown);
      if (copyRes.ok) {
        showToast("Markdown copiado al portapapeles.");
      } else {
        showToast(`No se pudo copiar: ${copyRes.error}`, true);
      }
      return;
    }

    const downloadRes = await sendDownloadMessage(result.filename, result.markdown);
    if (downloadRes.ok) {
      showToast(`Descarga iniciada: ${downloadRes.filename || result.filename}`);
      return;
    }

    if (downloadRes.code === "SIZE_LIMIT") {
      const blobRes = fallbackBlobDownload(result.filename, result.markdown);
      if (blobRes.ok) {
        showToast(`Descargado vía Blob: ${result.filename}`);
      } else {
        showToast(`Falló la descarga alternativa: ${blobRes.error}`, true);
      }
      return;
    }

    showToast(`No se pudo descargar: ${downloadRes.error}`, true);
  }

  function cleanup() {
    if (!activeSession) {
      return;
    }
    const session = activeSession;
    activeSession = null;

    for (const { target, type, handler } of session.listeners) {
      try {
        target.removeEventListener(type, handler, true);
      } catch {
        // Ignore teardown errors
      }
    }

    for (const node of session.nodes) {
      try {
        node.remove();
      } catch {
        // Ignore teardown errors
      }
    }
  }

  function start(action = "download") {
    if (activeSession) {
      cleanup();
    }

    if (!globalThis.__extmdConverter || typeof globalThis.__extmdConverter.convertElement !== "function") {
      return { ok: false, error: "El conversor no está cargado en la pestaña." };
    }

    const normalizedAction = action === "copy" ? "copy" : "download";
    const rootParent = document.body || document.documentElement;
    if (!rootParent) {
      return { ok: false, error: "No se encontró el cuerpo del documento." };
    }

    const overlay = document.createElement("div");
    overlay.setAttribute("data-extmd-ui", "true");
    Object.assign(overlay.style, {
      position: "fixed",
      pointerEvents: "none",
      zIndex: "2147483647",
      border: "2px solid #FF2A54",
      background: "rgba(255, 42, 84, 0.14)",
      boxShadow: "0 0 12px rgba(255, 42, 84, 0.45)",
      borderRadius: "0px",
      top: "0px",
      left: "0px",
      width: "0px",
      height: "0px",
      display: "none"
    });

    const badge = document.createElement("div");
    badge.setAttribute("data-extmd-ui", "true");
    Object.assign(badge.style, {
      position: "fixed",
      pointerEvents: "none",
      zIndex: "2147483647",
      background: "#1D0E10",
      color: "#FCDBDB",
      border: "1px solid rgba(255, 42, 84, 0.7)",
      fontFamily: "'Space Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
      fontSize: "11px",
      lineHeight: "1.35",
      padding: "4px 8px",
      borderRadius: "0px",
      boxShadow: "0 0 14px rgba(255, 42, 84, 0.28), 0 4px 12px rgba(0, 0, 0, 0.55)",
      whiteSpace: "nowrap",
      top: "0px",
      left: "0px",
      display: "none"
    });

    rootParent.appendChild(overlay);
    rootParent.appendChild(badge);

    let currentTarget = null;
    const childStack = [];

    function updateHighlight(el) {
      if (!el || el.nodeType !== Node.ELEMENT_NODE) {
        overlay.style.display = "none";
        badge.style.display = "none";
        return;
      }

      const rect = el.getBoundingClientRect();
      overlay.style.display = "block";
      overlay.style.top = `${Math.max(0, rect.top)}px`;
      overlay.style.left = `${Math.max(0, rect.left)}px`;
      overlay.style.width = `${Math.max(0, rect.width)}px`;
      overlay.style.height = `${Math.max(0, rect.height)}px`;

      const selector = formatSelector(el);
      const actionLabel = normalizedAction === "copy" ? "copiar" : "descargar";
      badge.textContent = `${selector}  |  Clic: ${actionLabel} · ↑/↓: nivel · Esc: cancelar`;
      badge.style.display = "block";

      const badgeHeight = badge.offsetHeight || 24;
      const topPos = rect.top > badgeHeight + 8 ? rect.top - badgeHeight - 6 : rect.bottom + 6;
      const maxLeft = Math.max(8, window.innerWidth - (badge.offsetWidth || 240) - 8);
      const leftPos = Math.min(Math.max(8, rect.left), maxLeft);

      badge.style.top = `${Math.max(4, Math.min(topPos, window.innerHeight - badgeHeight - 4))}px`;
      badge.style.left = `${leftPos}px`;
    }

    function onMouseMove(event) {
      const target = event.target;
      if (!target || target.nodeType !== Node.ELEMENT_NODE || isOwnUiNode(target)) {
        return;
      }
      if (target !== currentTarget) {
        currentTarget = target;
        childStack.length = 0;
        updateHighlight(currentTarget);
      }
    }

    function onViewportChange() {
      if (currentTarget) {
        updateHighlight(currentTarget);
      }
    }

    function blockPointerEvent(event) {
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
    }

    function onClick(event) {
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();

      const target =
        currentTarget ||
        (event.target && !isOwnUiNode(event.target) ? event.target : null);

      try {
        if (target && target.nodeType === Node.ELEMENT_NODE) {
          cleanup();
          void handleExport(target, normalizedAction);
        }
      } catch (err) {
        showToast(`Error inesperado: ${err?.message || "desconocido"}.`, true);
      } finally {
        cleanup();
      }
    }

    function onKeyDown(event) {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        cleanup();
        return;
      }

      if (event.key === "ArrowUp") {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        if (
          currentTarget &&
          currentTarget.parentElement &&
          currentTarget !== document.body &&
          currentTarget !== document.documentElement
        ) {
          childStack.push(currentTarget);
          currentTarget = currentTarget.parentElement;
          updateHighlight(currentTarget);
        }
        return;
      }

      if (event.key === "ArrowDown") {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        if (!currentTarget) {
          return;
        }
        const nextChild =
          childStack.pop() ||
          Array.from(currentTarget.children).find((c) => !isOwnUiNode(c)) ||
          null;
        if (nextChild) {
          currentTarget = nextChild;
          updateHighlight(currentTarget);
        }
      }
    }

    const listeners = [
      { target: document, type: "mousemove", handler: onMouseMove },
      { target: document, type: "pointerdown", handler: blockPointerEvent },
      { target: document, type: "mousedown", handler: blockPointerEvent },
      { target: document, type: "click", handler: onClick },
      { target: document, type: "keydown", handler: onKeyDown },
      { target: window, type: "scroll", handler: onViewportChange },
      { target: window, type: "resize", handler: onViewportChange }
    ];

    activeSession = {
      nodes: [overlay, badge],
      listeners
    };

    try {
      for (const { target, type, handler } of listeners) {
        target.addEventListener(type, handler, true);
      }
      return { ok: true };
    } catch (err) {
      cleanup();
      return {
        ok: false,
        error: `No se pudo iniciar el inspector: ${err?.message || "error desconocido"}.`
      };
    }
  }

  globalThis.__extmdInspector = {
    start,
    cleanup
  };
})();
