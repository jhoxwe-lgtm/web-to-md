(() => {
  if (globalThis.__extmdConverter) {
    return;
  }

  const MAX_BASENAME_LENGTH = 80;

  const IGNORED_TAGS = new Set([
    "SCRIPT",
    "STYLE",
    "NOSCRIPT",
    "TEMPLATE",
    "HEAD",
    "META",
    "LINK"
  ]);

  const BLOCK_TAGS = new Set([
    "ADDRESS",
    "ARTICLE",
    "ASIDE",
    "BLOCKQUOTE",
    "DETAILS",
    "DIALOG",
    "DD",
    "DIV",
    "DL",
    "DT",
    "FIELDSET",
    "FIGCAPTION",
    "FIGURE",
    "FOOTER",
    "FORM",
    "H1",
    "H2",
    "H3",
    "H4",
    "H5",
    "H6",
    "HEADER",
    "HGROUP",
    "HR",
    "LI",
    "MAIN",
    "NAV",
    "OL",
    "P",
    "PRE",
    "SECTION",
    "SUMMARY",
    "TABLE",
    "UL"
  ]);

  const SENSITIVE_AUTOCOMPLETE_RE =
    /(?:current-password|new-password|one-time-code|^cc-|email|tel|street-address|postal-code|bday)/i;

  const SENSITIVE_FIELD_RE =
    /(?:password|passwd|pwd|secret|token|api[_-]?key|auth|bearer|jwt|otp|pin|cvv|cvc|card|iban|ssn|dni|rut|curp|rfc|email|phone|tel|address)/i;

  const LANDMARK_TAGS = new Set(["NAV", "HEADER", "FOOTER", "ASIDE"]);
  const LANDMARK_ROLES = new Set([
    "navigation",
    "banner",
    "contentinfo",
    "search",
    "complementary"
  ]);

  const LANG_CLASS_RE = /(?:^|\s)(?:language-|lang-)([a-z0-9_+#.-]+)/i;

  function yamlEscape(value) {
    const str = String(value ?? "");
    return `"${str
      .replace(/\\/g, "\\\\")
      .replace(/"/g, '\\"')
      .replace(/\r/g, "\\r")
      .replace(/\n/g, "\\n")}"`;
  }

  function buildFrontmatter(mode) {
    const title = document.title || "";
    const url = location.href || "";
    const fecha = new Date().toISOString();
    const viewport = `${window.innerWidth}x${window.innerHeight}`;

    return [
      "---",
      `titulo: ${yamlEscape(title)}`,
      `url: ${yamlEscape(url)}`,
      `fecha: ${yamlEscape(fecha)}`,
      `viewport: ${yamlEscape(viewport)}`,
      `modo: ${yamlEscape(mode)}`,
      "---"
    ].join("\n");
  }

  function buildFilename(title, mode) {
    const fallback = mode === "seleccion" ? "seleccion" : "pagina";
    const suffix = mode === "seleccion" ? "-seleccion" : "";
    const maxSlugLen = Math.max(10, MAX_BASENAME_LENGTH - suffix.length);

    const raw = String(title || "")
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, maxSlugLen)
      .replace(/-+$/g, "");

    const base = raw ? `${raw}${suffix}` : fallback;
    return `${base}.md`;
  }

  function resolveUrl(rawUrl) {
    if (!rawUrl) {
      return "";
    }
    const trimmed = String(rawUrl).trim();
    if (!trimmed) {
      return "";
    }
    if (trimmed.startsWith("#")) {
      return trimmed;
    }
    try {
      return new URL(trimmed, document.baseURI).href;
    } catch {
      return trimmed;
    }
  }

  function escapeMarkdownLinkText(text) {
    return String(text || "").replace(/([[\]])/g, "\\$1");
  }

  function escapeTableCell(text) {
    return String(text || "")
      .replace(/\|/g, "\\|")
      .replace(/\r?\n+/g, " ")
      .replace(/\s+/g, " ")
      .replace(/\s*;\s*/g, "; ")
      .replace(/;\s*$/, "")
      .trim();
  }

  function wrapInlineCode(text) {
    const content = String(text || "");
    const matches = content.match(/`+/g);
    const maxLen = matches ? Math.max(...matches.map((m) => m.length)) : 0;
    const fence = "`".repeat(maxLen + 1);
    const needsPad =
      content.startsWith("`") ||
      content.endsWith("`") ||
      (content.startsWith(" ") && content.endsWith(" ") && content.trim() !== "");
    return needsPad ? `${fence} ${content} ${fence}` : `${fence}${content}${fence}`;
  }

  function wrapCodeBlock(code, lang) {
    const content = String(code || "").replace(/\r\n?/g, "\n");
    const matches = content.match(/`{3,}/g);
    const maxLen = matches ? Math.max(...matches.map((m) => m.length)) : 2;
    const fence = "`".repeat(Math.max(3, maxLen + 1));
    const trimmedEnd = content.replace(/\n+$/, "");
    return `${fence}${lang || ""}\n${trimmedEnd}\n${fence}`;
  }

  function detectCodeLanguage(preEl, codeEl) {
    const candidates = [codeEl, preEl];
    for (const el of candidates) {
      if (!el || typeof el.className !== "string") {
        continue;
      }
      const match = el.className.match(LANG_CLASS_RE);
      if (match) {
        return match[1].toLowerCase();
      }
    }
    return "";
  }

  function isHiddenElement(el) {
    if (el.hasAttribute("hidden")) {
      return true;
    }
    if (el.hasAttribute("data-extmd-ui")) {
      return true;
    }
    try {
      const style = window.getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden") {
        return true;
      }
    } catch {
      return false;
    }
    return false;
  }

  function isSensitiveField(el) {
    const autocomplete = el.getAttribute("autocomplete") || "";
    if (autocomplete && SENSITIVE_AUTOCOMPLETE_RE.test(autocomplete)) {
      return true;
    }
    const hints = [
      el.getAttribute("name"),
      el.getAttribute("id"),
      el.getAttribute("aria-label"),
      el.getAttribute("placeholder")
    ]
      .filter(Boolean)
      .join(" ");

    return hints !== "" && SENSITIVE_FIELD_RE.test(hints);
  }

  function isLandmarkChrome(el) {
    if (LANDMARK_TAGS.has((el.tagName || "").toUpperCase())) {
      return true;
    }
    const role = (el.getAttribute("role") || "").toLowerCase().trim();
    if (role && LANDMARK_ROLES.has(role)) {
      return true;
    }
    return false;
  }

  function isBlockLike(node) {
    return node.nodeType === Node.ELEMENT_NODE && BLOCK_TAGS.has(node.tagName);
  }

  function needsSpaceBetween(prev, next) {
    if (!prev || !next) {
      return false;
    }
    if (/\s$/.test(prev) || /^\s/.test(next)) {
      return false;
    }
    const prevLast = prev[prev.length - 1];
    const nextFirst = next[0];
    // Separate consecutive markdown links/markers: [a](u1) [b](u2), [SVG: a] [SVG: b]
    if ((prevLast === "]" || prevLast === ")") && nextFirst === "[") {
      return true;
    }
    // Separate adjacent emphasis delimiters: *texto* **33**
    if (prevLast === "*" && nextFirst === "*") {
      return true;
    }
    // Separate closing quote/paren followed by word char, link or emphasis
    if (/[»"'”’)]/.test(prevLast) && /[a-zA-Z0-9\u00C0-\u024F*[]/.test(nextFirst)) {
      return true;
    }
    // Separate emphasis close or word char followed by emphasis/link open
    if (/[a-zA-Z0-9\u00C0-\u024F.,;:!?*]/.test(prevLast) && (nextFirst === "*" || nextFirst === "[")) {
      return false;
    }
    if (/[([{"'`/\\]/.test(prevLast)) {
      return false;
    }
    if (/[.,;:!?)\]}"'`/\\]/.test(nextFirst)) {
      return false;
    }
    return false;
  }

  function joinInlineParts(parts) {
    let out = "";
    for (const part of parts) {
      if (!part) {
        continue;
      }
      if (!out) {
        out = part;
        continue;
      }
      if (/\s$/.test(out) && /^\s/.test(part)) {
        out += part.replace(/^\s+/, "");
      } else if (needsSpaceBetween(out, part)) {
        out += " " + part;
      } else {
        out += part;
      }
    }
    return out;
  }

  function wrapInlineEmphasis(marker, rawInner) {
    if (!rawInner || !rawInner.trim()) {
      return rawInner || "";
    }
    const leading = rawInner.match(/^\s*/)[0];
    const trailing = rawInner.match(/\s*$/)[0];
    const core = rawInner.trim();
    return `${leading}${marker}${core}${marker}${trailing}`;
  }

  function getChildNodesIncludingShadow(el) {
    const nodes = [];
    if (el.shadowRoot && el.shadowRoot.childNodes) {
      for (const n of el.shadowRoot.childNodes) {
        nodes.push(n);
      }
    }
    for (const n of el.childNodes) {
      nodes.push(n);
    }
    return nodes;
  }

  function convertChildren(nodes, ctx) {
    const segments = [];
    let inlineParts = [];

    const flushInline = () => {
      if (inlineParts.length > 0) {
        const joined = joinInlineParts(inlineParts);
        if (joined) {
          segments.push({ block: false, text: joined });
        }
        inlineParts = [];
      }
    };

    for (const child of nodes) {
      if (isBlockLike(child)) {
        flushInline();
        const converted = convertNode(child, ctx);
        if (converted && converted.trim()) {
          segments.push({ block: true, text: converted.trim() });
        }
      } else {
        const converted = convertNode(child, ctx);
        if (converted) {
          inlineParts.push(converted);
        }
      }
    }

    flushInline();

    if (segments.length === 0) {
      return "";
    }

    let result = "";
    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i];
      if (!seg.block && !seg.text.trim() && (!result || i === segments.length - 1)) {
        continue;
      }
      if (!result) {
        result = seg.block ? seg.text : seg.text.replace(/^\s+/, "");
        continue;
      }
      const prev = segments[i - 1];
      if (prev.block || seg.block) {
        const trimmedSeg = seg.block ? seg.text : seg.text.replace(/^\s+/, "");
        if (trimmedSeg.trim()) {
          result = `${result.replace(/\n+$/, "").replace(/[ \t]+$/, "")}\n\n${trimmedSeg.replace(/^\n+/, "")}`;
        }
      } else {
        if (needsSpaceBetween(result, seg.text)) {
          result += " ";
        }
        result += seg.text;
      }
    }
    return result;
  }

  function convertList(listEl, ordered, ctx) {
    const listDepth = ctx.listDepth;
    if (ctx.inTableCell) {
      const items = [];
      const children = Array.from(listEl.children).filter(
        (child) => (child.tagName || "").toUpperCase() === "LI" && !isHiddenElement(child)
      );
      for (const li of children) {
        const text = escapeTableCell(convertChildren(getChildNodesIncludingShadow(li), ctx));
        if (text) {
          items.push(text);
        }
      }
      return items.join("; ");
    }

    const indent = "  ".repeat(listDepth);
    const items = [];
    let index = Number.parseInt(listEl.getAttribute("start") || "1", 10);
    if (!Number.isFinite(index)) {
      index = 1;
    }

    const children = Array.from(listEl.children).filter(
      (child) => (child.tagName || "").toUpperCase() === "LI" && !isHiddenElement(child)
    );

    const childCtx = { ...ctx, listDepth: listDepth + 1 };

    for (const li of children) {
      const marker = ordered ? `${index++}. ` : "- ";
      const liNodes = getChildNodesIncludingShadow(li);

      const inlineBuf = [];
      const subBlocks = [];

      for (const node of liNodes) {
        const nodeTag = node.nodeType === Node.ELEMENT_NODE ? (node.tagName || "").toUpperCase() : "";
        if (nodeTag === "UL" || nodeTag === "OL") {
          if (!isHiddenElement(node)) {
            subBlocks.push(convertList(node, nodeTag === "OL", childCtx));
          }
        } else {
          const text = convertNode(node, childCtx);
          if (text) {
            inlineBuf.push(text);
          }
        }
      }

      const mainText = joinInlineParts(inlineBuf).replace(/\n{2,}/g, "\n").trim();
      const firstLine = `${indent}${marker}${mainText}`;
      const nested = subBlocks.filter(Boolean).join("\n");
      items.push(nested ? `${firstLine}\n${nested}` : firstLine);
    }

    return items.join("\n");
  }

  function convertTable(tableEl, ctx) {
    const rows = Array.from(tableEl.querySelectorAll("tr")).filter((tr) => {
      // Only include rows belonging directly to this table (not nested tables)
      return tr.closest("table") === tableEl && !isHiddenElement(tr);
    });

    if (rows.length === 0) {
      return "";
    }

    const grid = [];
    const occupied = new Map();
    const cellCtx = { ...ctx, listDepth: 0, inTableCell: true };

    const getKey = (r, c) => `${r},${c}`;

    let maxCols = 0;

    for (let r = 0; r < rows.length; r++) {
      const rowEl = rows[r];
      const cells = Array.from(rowEl.children).filter((c) => {
        const ct = (c.tagName || "").toUpperCase();
        return (ct === "TH" || ct === "TD") && !isHiddenElement(c);
      });

      if (!grid[r]) {
        grid[r] = [];
      }

      let c = 0;
      for (const cell of cells) {
        while (occupied.has(getKey(r, c))) {
          grid[r][c] = "";
          c++;
        }

        const colspanRaw = Number.parseInt(cell.getAttribute("colspan") || "1", 10);
        const rowspanRaw = Number.parseInt(cell.getAttribute("rowspan") || "1", 10);
        const colspan = Number.isFinite(colspanRaw) && colspanRaw > 0 ? colspanRaw : 1;
        const rowspan = Number.isFinite(rowspanRaw) && rowspanRaw > 0 ? rowspanRaw : 1;

        const cellText = escapeTableCell(
          convertChildren(getChildNodesIncludingShadow(cell), cellCtx)
        );

        grid[r][c] = cellText;

        for (let dr = 0; dr < rowspan; dr++) {
          for (let dc = 0; dc < colspan; dc++) {
            if (dr === 0 && dc === 0) {
              continue;
            }
            if (dr === 0) {
              grid[r][c + dc] = "";
            } else {
              occupied.set(getKey(r + dr, c + dc), true);
            }
          }
        }

        c += colspan;
      }

      while (occupied.has(getKey(r, c))) {
        grid[r][c] = "";
        c++;
      }

      if (grid[r].length > maxCols) {
        maxCols = grid[r].length;
      }
    }

    if (maxCols === 0) {
      return "";
    }

    const normalized = grid.map((row) => {
      const filled = [];
      for (let i = 0; i < maxCols; i++) {
        filled.push(row[i] ?? "");
      }
      return `| ${filled.join(" | ")} |`;
    });

    const separator = `| ${Array(maxCols).fill("---").join(" | ")} |`;
    return [normalized[0], separator, ...normalized.slice(1)].join("\n");
  }

  function hasControlValue(el) {
    const raw =
      typeof el.value === "string"
        ? el.value
        : el.getAttribute("value") || "";
    return raw.trim() !== "";
  }

  function convertInput(el) {
    const type = (el.getAttribute("type") || "text").toLowerCase();

    if (type === "hidden") {
      return "";
    }

    if (type === "password") {
      return "[VALOR OMITIDO]";
    }

    if (type === "checkbox" || type === "radio") {
      return el.checked ? "[x] " : "[ ] ";
    }

    if (type === "button" || type === "submit" || type === "reset") {
      const label = (el.getAttribute("value") || el.getAttribute("aria-label") || "").trim();
      return label ? `[${label}]` : "";
    }

    return hasControlValue(el) ? "[VALOR OMITIDO]" : "";
  }

  function convertSelect(el) {
    const selected = Array.from(el.selectedOptions || [])
      .map((opt) => (opt.textContent || "").trim())
      .filter(Boolean);
    if (isSensitiveField(el)) {
      return selected.length > 0 ? "[VALOR OMITIDO]" : "";
    }
    return selected.join(", ");
  }

  function convertNode(node, ctx = { listDepth: 0, inLink: false, inTableCell: false, excludeChrome: false }) {
    if (node.nodeType === Node.TEXT_NODE) {
      const raw = node.nodeValue || "";
      const collapsed = raw.replace(/\s+/g, " ");
      if (!collapsed) {
        return "";
      }
      return ctx.inLink ? escapeMarkdownLinkText(collapsed) : collapsed;
    }

    if (node.nodeType !== Node.ELEMENT_NODE) {
      return "";
    }

    const el = node;
    const tag = (el.tagName || "").toUpperCase();

    if (IGNORED_TAGS.has(tag) || isHiddenElement(el)) {
      return "";
    }

    if (ctx.excludeChrome && isLandmarkChrome(el)) {
      return "";
    }

    if (tag === "BR") {
      return ctx.inTableCell ? " " : "\n";
    }

    if (tag === "HR") {
      return ctx.inTableCell ? "; " : "---";
    }

    if (tag === "SVG") {
      const ariaLabel = (el.getAttribute("aria-label") || "").trim();
      const titleEl = el.querySelector("title");
      const titleText = titleEl ? (titleEl.textContent || "").trim() : "";
      const label = ariaLabel || titleText;
      return label ? `[SVG: ${label}]` : "";
    }

    if (tag === "CANVAS") {
      const ariaLabel = (el.getAttribute("aria-label") || "").trim();
      const fallbackText = (el.textContent || "").replace(/\s+/g, " ").trim();
      const label = ariaLabel || fallbackText;
      return label ? `[Canvas: ${label}]` : "";
    }

    if (tag === "IFRAME") {
      const src = resolveUrl(el.getAttribute("src") || "");
      return src ? `[iframe](${src})` : "[iframe]";
    }

    if (tag === "IMG") {
      const src = resolveUrl(el.getAttribute("src") || el.getAttribute("currentSrc") || "");
      if (!src) {
        return "";
      }
      const alt = escapeMarkdownLinkText((el.getAttribute("alt") || "").trim());
      return `![${alt}](${src})`;
    }

    if (tag === "INPUT") {
      return convertInput(el);
    }

    if (tag === "TEXTAREA") {
      const raw = typeof el.value === "string" ? el.value : el.textContent || "";
      return raw.trim() !== "" ? "[VALOR OMITIDO]" : "";
    }

    if (tag === "SELECT") {
      return convertSelect(el);
    }

    if (tag === "PRE") {
      const codeEl = el.querySelector("code");
      const lang = detectCodeLanguage(el, codeEl);
      const rawCode = codeEl ? codeEl.textContent : el.textContent;
      return wrapCodeBlock(rawCode || "", lang);
    }

    if (tag === "CODE") {
      return wrapInlineCode(el.textContent || "");
    }

    if (/^H[1-6]$/.test(tag)) {
      const level = Number.parseInt(tag[1], 10);
      const text = convertChildren(getChildNodesIncludingShadow(el), ctx)
        .replace(/\n+/g, " ")
        .trim();
      return text ? `${"#".repeat(level)} ${text}` : "";
    }

    if (tag === "UL") {
      return convertList(el, false, ctx);
    }

    if (tag === "OL") {
      return convertList(el, true, ctx);
    }

    if (tag === "TABLE") {
      return convertTable(el, ctx);
    }

    if (tag === "BLOCKQUOTE") {
      const inner = convertChildren(getChildNodesIncludingShadow(el), ctx).trim();
      if (!inner) {
        return "";
      }
      return inner
        .split("\n")
        .map((line) => (line.trim() === "" ? ">" : `> ${line}`))
        .join("\n");
    }

    if (tag === "A") {
      const href = resolveUrl(el.getAttribute("href") || "");
      const linkCtx = { ...ctx, inLink: true };
      const rawInner = convertChildren(getChildNodesIncludingShadow(el), linkCtx);
      const inner = rawInner.trim();
      if (!href) {
        return rawInner;
      }
      const leading = rawInner.match(/^\s*/)[0];
      const trailing = rawInner.match(/\s*$/)[0];
      if (!inner) {
        const ariaLabel = escapeMarkdownLinkText((el.getAttribute("aria-label") || "").trim());
        if (!ariaLabel) {
          return "";
        }
        return `${leading}[${ariaLabel}](${href})${trailing}`;
      }
      return `${leading}[${inner}](${href})${trailing}`;
    }

    if (tag === "STRONG" || tag === "B") {
      return wrapInlineEmphasis("**", convertChildren(getChildNodesIncludingShadow(el), ctx));
    }

    if (tag === "EM" || tag === "I") {
      return wrapInlineEmphasis("*", convertChildren(getChildNodesIncludingShadow(el), ctx));
    }

    if (tag === "DEL" || tag === "S") {
      return wrapInlineEmphasis("~~", convertChildren(getChildNodesIncludingShadow(el), ctx));
    }

    return convertChildren(getChildNodesIncludingShadow(el), ctx);
  }

  function normalizeMarkdown(text) {
    return String(text || "")
      .replace(/[ \t]+\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }

  function pickMainRoot() {
    const body = document.body || document.documentElement;
    if (!body || typeof body.querySelector !== "function") {
      return body;
    }
    const bodyLen = (body.textContent || "").trim().length;
    const candidates = [body.querySelector("main"), body.querySelector("article")];
    for (const candidate of candidates) {
      if (!candidate || isHiddenElement(candidate)) {
        continue;
      }
      const candLen = (candidate.textContent || "").trim().length;
      if (candLen >= 200 || (bodyLen > 0 && candLen / bodyLen >= 0.3)) {
        return candidate;
      }
    }
    return body;
  }

  function convertElementToMarkdown(rootElement, mode) {
    if (!rootElement || rootElement.nodeType !== Node.ELEMENT_NODE) {
      return { ok: false, error: "No se encontró un elemento DOM válido para convertir." };
    }

    const normalizedMode = mode === "seleccion" ? "seleccion" : "pagina";
    const ctx = {
      listDepth: 0,
      inLink: false,
      inTableCell: false,
      excludeChrome: normalizedMode === "pagina"
    };

    try {
      const body = normalizeMarkdown(convertNode(rootElement, ctx));
      const frontmatter = buildFrontmatter(normalizedMode);
      const markdown = body ? `${frontmatter}\n\n${body}\n` : `${frontmatter}\n`;
      const filename = buildFilename(document.title, normalizedMode);

      return {
        ok: true,
        markdown,
        filename
      };
    } catch (err) {
      return {
        ok: false,
        error: `Error al convertir el contenido a Markdown: ${err?.message || "error desconocido"}.`
      };
    }
  }

  function convertPage() {
    const root = pickMainRoot();
    return convertElementToMarkdown(root, "pagina");
  }

  function convertElement(element, mode = "seleccion") {
    return convertElementToMarkdown(element, mode);
  }

  globalThis.__extmdConverter = {
    convertPage,
    convertElement
  };
})();
