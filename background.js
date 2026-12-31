const MAX_DATA_URL_BYTES = 1_500_000;
const MAX_BASENAME_LENGTH = 80;

function sanitizeFilename(rawName, fallback = "pagina") {
  const withoutExt = String(rawName || "").replace(/\.md$/i, "");
  const cleaned = withoutExt
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/[<>:"/\\|?*]+/g, "-")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "")
    .slice(0, MAX_BASENAME_LENGTH)
    .replace(/[-.]+$/g, "");

  const base = cleaned || fallback;
  return `${base}.md`;
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || message.type !== "DOWNLOAD_MD") {
    return false;
  }

  if (typeof message.content !== "string") {
    sendResponse({ ok: false, error: "Contenido Markdown inválido." });
    return false;
  }

  const dataUrl =
    "data:text/markdown;charset=utf-8," + encodeURIComponent(message.content);

  if (dataUrl.length > MAX_DATA_URL_BYTES) {
    sendResponse({
      ok: false,
      code: "SIZE_LIMIT",
      error: "El contenido supera el límite de Data URL para chrome.downloads."
    });
    return false;
  }

  const filename = sanitizeFilename(
    message.filename,
    message.fallbackName || "pagina"
  );

  chrome.downloads.download(
    {
      url: dataUrl,
      filename,
      saveAs: false
    },
    (downloadId) => {
      if (chrome.runtime.lastError) {
        sendResponse({
          ok: false,
          error: chrome.runtime.lastError.message || "Error al iniciar la descarga."
        });
        return;
      }
      sendResponse({ ok: true, downloadId, filename });
    }
  );

  return true;
});
