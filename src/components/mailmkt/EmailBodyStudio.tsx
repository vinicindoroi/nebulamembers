import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { createPortal } from "react-dom";
import {
  Check,
  Code2,
  Copy,
  Image as ImageIcon,
  Link2,
  Mail,
  Monitor,
  Plus,
  Smartphone,
  Trash2,
  Type,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  escapeHtml,
  looksLikeHtmlDocument,
  renderEmailHtml,
  unescapeHtmlIfEscaped,
  type EmailNodeData,
} from "@/lib/mailmkt/core";
import {
  buildVariableChoices,
  type FlowCustomVariable,
} from "./MailVariablePanel";
import type { MailFlowNode } from "@/lib/mailmkt/core";

type BlockKind = "title" | "text" | "button" | "link" | "image";

const MARKER = "data-nebula-edit-id";
const BLOCK_SELECTOR = "h1,h2,h3,h4,h5,h6,p,a,img,div,section,article,table";
const DROP_CONTAINER = "body,div,section,main,article,header,footer,td,li";

const STARTER_HTML = `<!doctype html>
<html lang="pt-BR">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:32px 16px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;background-color:#f4f5f7;">
  <div style="max-width:580px;margin:0 auto;background-color:#ffffff;border-radius:12px;border:1px solid #e5e7eb;padding:32px;">
    <h1 style="margin:0 0 14px 0;font-size:26px;line-height:1.25;color:#0f172a;">Olá, {{nome|tudo bem}}!</h1>
    <p style="margin:0 0 18px 0;font-size:15px;line-height:1.65;color:#334155;">Escreva aqui a mensagem principal do seu e-mail. Você pode clicar em qualquer elemento para editar ou arrastar novos blocos pela lateral.</p>
    <a href="{{checkout_url|https://seusite.com}}" style="display:inline-block;background-color:#0f172a;color:#7ad3d8;padding:12px 22px;border-radius:8px;text-decoration:none;font-weight:700;font-size:14px;">Acessar agora</a>
  </div>
</body>
</html>`;

function parseHtml(source: string) {
  return new DOMParser().parseFromString(source, "text/html");
}

function serializeHtml(doc: Document) {
  return `<!doctype html>\n${doc.documentElement.outerHTML}`;
}

function cleanDocument(doc: Document) {
  doc.querySelectorAll("script,iframe,object,embed,form").forEach((el) => el.remove());
  doc.querySelectorAll("*").forEach((el) => {
    for (const attr of [...el.attributes]) {
      if (
        /^on/i.test(attr.name) ||
        attr.name === MARKER ||
        attr.name === "srcdoc" ||
        (/^(href|src)$/i.test(attr.name) && /^\s*(?:javascript|data|vbscript):/i.test(attr.value))
      ) {
        el.removeAttribute(attr.name);
      }
    }
  });
  return doc;
}

function colorValue(value: string, fallback: string) {
  if (/^#[\da-f]{6}$/i.test(value)) return value;
  if (/^#[\da-f]{3}$/i.test(value)) {
    return `#${[...value.slice(1)].map((c) => c + c).join("")}`;
  }
  const rgb = value.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
  return rgb
    ? `#${rgb
        .slice(1, 4)
        .map((part) => Number(part).toString(16).padStart(2, "0"))
        .join("")}`
    : fallback;
}

function inheritedColor(element: HTMLElement, property: "color" | "backgroundColor", fallback: string) {
  let current: HTMLElement | null = element;
  while (current) {
    if (current.style[property]) return colorValue(current.style[property], fallback);
    current = current.parentElement;
  }
  return fallback;
}

function buildPreviewDocument(source: string, selected: number | null) {
  const doc = cleanDocument(parseHtml(source));
  doc.body.querySelectorAll("*").forEach((el, idx) => {
    el.setAttribute(MARKER, String(idx + 1));
    if (el.matches(BLOCK_SELECTOR)) el.setAttribute("draggable", "true");
  });
  const style = doc.createElement("style");
  style.textContent = `
    [${MARKER}] { cursor: pointer; }
    [${MARKER}]:hover { outline: 2px dashed #5ec4ca !important; outline-offset: 2px; }
    [${MARKER}="${selected ?? ""}"] { outline: 3px solid #7ad3d8 !important; outline-offset: 3px; }
    [data-nebula-drop] { outline: 3px dashed #38bdf8 !important; outline-offset: 5px; }
    #nebula-resize-handle {
      position: fixed; width: 19px; height: 19px; z-index: 2147483647;
      border: 2px solid #0f172a; border-radius: 5px; background: #7ad3d8;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.45); cursor: nwse-resize; touch-action: none;
    }
    #nebula-resize-handle:after {
      content: '↘'; position: absolute; inset: 0; color: #0f172a;
      font: bold 13px/15px Arial, sans-serif; text-align: center;
    }
  `;
  doc.head.appendChild(style);
  return serializeHtml(doc);
}

function recoverEscapedHtml(raw: string): string {
  const unescaped = unescapeHtmlIfEscaped(raw);
  if (unescaped !== raw) return unescaped;
  // Also handle cases where escaped HTML tags sit inside rendered <p>/<td> text nodes
  if (/<!doctype|<html|&lt;(?:!doctype|html|body|table|div)\b/i.test(raw)) {
    const parsed = parseHtml(raw);
    const bodyText = (parsed.body.textContent ?? "").trim();
    if (/^<!doctype\s+html/i.test(bodyText) || /^<html[\s>]/i.test(bodyText)) {
      const endMatch = bodyText.match(/<\/html>/i);
      return endMatch && endMatch.index !== undefined
        ? bodyText.slice(0, endMatch.index + "</html>".length).trim()
        : bodyText;
    }
    const match = bodyText.match(/<!doctype\s+html|<html[\s>]|<table[\s>]|<body[\s>]/i);
    if (match && match.index !== undefined && /&lt;(?:!doctype|html|body|table|div)\b/i.test(raw)) {
      const sliced = bodyText.slice(match.index);
      const endMatch = sliced.match(/<\/html>/i);
      return endMatch && endMatch.index !== undefined
        ? sliced.slice(0, endMatch.index + "</html>".length).trim()
        : sliced.trim();
    }
  }
  return raw;
}

function initialHtmlFromData(data: EmailNodeData): string {
  const candidate = recoverEscapedHtml(data.body ?? "");
  if ((data.bodyMode === "html" || looksLikeHtmlDocument(candidate)) && candidate.trim()) {
    return candidate;
  }
  if (!candidate.trim() && !data.ctaLabel?.trim()) {
    return STARTER_HTML;
  }
  const vars: Record<string, string> = {};
  for (const field of [candidate, data.preheader ?? "", data.ctaLabel ?? "", data.ctaUrl ?? ""]) {
    for (const match of field.matchAll(/\{\{\s*([a-zA-Z0-9_.-]+)(?:\s*\|[^}]*)?\s*\}\}/g)) {
      const key = match[1];
      if (key) vars[key] = match[0];
    }
  }
  const rendered = renderEmailHtml({
    ...data,
    body: candidate,
    bodyMode: "visual",
    vars,
    ...(data.ctaUrl ? { ctaUrl: "https://nebula-email-cta.invalid" } : {}),
  });
  return rendered.html.replace("https://nebula-email-cta.invalid", escapeHtml(data.ctaUrl ?? ""));
}

interface EmailBodyStudioProps {
  data: EmailNodeData;
  nodes: MailFlowNode[];
  definedVariables: FlowCustomVariable[];
  previewVars?: Record<string, unknown>;
  onApply: (patch: { body: string; bodyMode: "visual" | "html" }, addedVariables: FlowCustomVariable[]) => void;
  onClose: () => void;
}

export function EmailBodyStudio({
  data,
  nodes,
  definedVariables,
  previewVars,
  onApply,
  onClose,
}: EmailBodyStudioProps) {
  const [draft, setDraft] = useState(() => initialHtmlFromData(data));
  const [draftVariables, setDraftVariables] = useState<FlowCustomVariable[]>([]);
  const [variableName, setVariableName] = useState("");
  const [variableExample, setVariableExample] = useState("");
  const [variableDescription, setVariableDescription] = useState("");
  const [variableError, setVariableError] = useState("");
  const [selected, setSelected] = useState<number | null>(null);
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const [sourceOpen, setSourceOpen] = useState(false);
  const [error, setError] = useState("");
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const sourceDetailsRef = useRef<HTMLDetailsElement>(null);

  const choices = useMemo(
    () => buildVariableChoices([...definedVariables, ...draftVariables], nodes, previewVars),
    [definedVariables, draftVariables, nodes, previewVars],
  );

  useEffect(() => {
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onEscape);
    return () => window.removeEventListener("keydown", onEscape);
  }, [onClose]);

  const preview = useMemo(() => buildPreviewDocument(draft, selected), [draft, selected]);
  // Double-buffered preview: the new document loads in a hidden frame and swaps in once ready, avoiding white flashes.
  const frameRefs = [useRef<HTMLIFrameElement>(null), useRef<HTMLIFrameElement>(null)] as const;
  const [frames, setFrames] = useState<[string, string]>(() => [preview, ""]);
  const [activeFrame, setActiveFrame] = useState(0);
  const pendingFrame = useRef<number | null>(null);
  useEffect(() => {
    if (frames[activeFrame] === preview) return;
    const next = activeFrame === 0 ? 1 : 0;
    pendingFrame.current = next;
    setFrames((prev) => {
      const copy: [string, string] = [prev[0], prev[1]];
      copy[next] = preview;
      return copy;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preview]);
  function handleFrameLoad(index: number) {
    if (index !== pendingFrame.current && !(index === 0 && pendingFrame.current === null)) return;
    const prevWin = frameRefs[activeFrame].current?.contentWindow;
    const nextWin = frameRefs[index].current?.contentWindow;
    if (prevWin && nextWin && index !== activeFrame) nextWin.scrollTo(prevWin.scrollX, prevWin.scrollY);
    (iframeRef as { current: HTMLIFrameElement | null }).current = frameRefs[index].current;
    pendingFrame.current = null;
    setActiveFrame(index);
    bindPreviewEvents();
  }

  const info = useMemo(() => {
    if (!selected) return null;
    const doc = cleanDocument(parseHtml(draft));
    const elements = [...doc.body.querySelectorAll("*")];
    const element = elements[selected - 1] as HTMLElement | undefined;
    if (!element) return null;

    const link = element.closest("a");
    const tag = element.tagName.toLowerCase();
    const headingSize: Record<string, number> = { h1: 28, h2: 22, h3: 18, h4: 16 };
    const segments = [element, ...element.querySelectorAll("*")].flatMap((owner) => {
      if (["style", "svg", "noscript"].includes(owner.tagName.toLowerCase())) return [];
      return [...owner.childNodes].flatMap((node, nodeIndex) =>
        node.nodeType === Node.TEXT_NODE && node.textContent?.trim()
          ? [{ ownerId: elements.indexOf(owner) + 1, nodeIndex, tag: owner.tagName.toLowerCase(), text: node.textContent }]
          : [],
      );
    });

    return {
      tag,
      text: element.textContent || "",
      leaf: element.children.length === 0,
      segments,
      href: link?.getAttribute("href") || "",
      linkId: link ? elements.indexOf(link) + 1 : null,
      src: element.getAttribute("src") || "",
      alt: element.getAttribute("alt") || "",
      color: inheritedColor(element, "color", "#0f172a"),
      background: inheritedColor(element, "backgroundColor", "#ffffff"),
      fontSize: parseInt(element.style.fontSize, 10) || headingSize[tag] || 15,
      align: element.style.textAlign || "left",
      padding: element.style.padding || "",
      margin: element.style.margin || "",
      weight: element.style.fontWeight || "",
      borderRadius: element.style.borderRadius || "",
      width: element.style.width || "",
      height: element.style.height || "",
    };
  }, [draft, selected]);

  function changeElement(id: number | undefined, edit: (element: HTMLElement) => void) {
    if (!id) return;
    const doc = cleanDocument(parseHtml(draft));
    const element = doc.body.querySelectorAll("*")[id - 1] as HTMLElement | undefined;
    if (!element) return;
    edit(element);
    setDraft(serializeHtml(doc));
    setError("");
  }

  function createBlock(doc: Document, kind: BlockKind) {
    const element = doc.createElement(
      kind === "title" ? "h2" : kind === "text" ? "p" : kind === "image" ? "img" : "a",
    );
    if (kind === "title") {
      element.textContent = "Novo título";
      element.setAttribute("style", "font-family:Arial,sans-serif;font-size:24px;color:#0f172a;margin:18px 0 10px;");
    }
    if (kind === "text") {
      element.textContent = "Escreva seu texto aqui.";
      element.setAttribute("style", "font-family:Arial,sans-serif;font-size:15px;line-height:1.65;color:#334155;margin:0 0 14px;");
    }
    if (kind === "button") {
      element.textContent = "Acessar agora";
      element.setAttribute("href", "{{checkout_url|https://seusite.com}}");
      element.setAttribute(
        "style",
        "display:inline-block;padding:12px 22px;background-color:#0f172a;color:#7ad3d8;border-radius:8px;text-decoration:none;font-weight:700;font-size:14px;font-family:Arial,sans-serif;",
      );
    }
    if (kind === "link") {
      element.textContent = "Abrir link";
      element.setAttribute("href", "https://seusite.com");
      element.setAttribute("style", "display:inline-block;color:#0284c7;text-decoration:underline;font-family:Arial,sans-serif;font-size:14px;");
    }
    if (kind === "image") {
      element.setAttribute("src", "https://placehold.co/560x220/0f172a/7ad3d8?text=Sua+Imagem");
      element.setAttribute("alt", "Imagem do e-mail");
      element.setAttribute("style", "display:block;max-width:100%;height:auto;border-radius:8px;margin:12px 0;");
    }
    return element;
  }

  function addBlock(kind: BlockKind) {
    const doc = cleanDocument(parseHtml(draft));
    const elements = [...doc.body.querySelectorAll("*")];
    const selectedElement = selected ? (elements[selected - 1] as HTMLElement | undefined) : undefined;
    const container = selectedElement?.closest("td,main,section,div") || doc.body;
    const element = createBlock(doc, kind);
    container.appendChild(element);
    setSelected([...doc.body.querySelectorAll("*")].indexOf(element) + 1);
    setDraft(serializeHtml(doc));
    setError("");
  }

  // Pasting a full HTML e-mail into a text field replaces the whole draft instead of showing code as text.
  function applyTextOrHtml(value: string, fallback: () => void) {
    const recovered = unescapeHtmlIfEscaped(value);
    const t = recovered.trim();
    if (/^<!doctype\s+html/i.test(t) || /^<html[\s>]/i.test(t) || /^<body[\s>]/i.test(t)) {
      setDraft(serializeHtml(cleanDocument(parseHtml(t))));
      setSelected(null);
      setError("");
      return;
    }
    fallback();
  }

  function changeSegment(ownerId: number, nodeIndex: number, value: string) {
    changeElement(ownerId, (el) => {
      const node = el.childNodes[nodeIndex];
      if (node?.nodeType === Node.TEXT_NODE) node.textContent = value;
    });
  }

  function duplicateSelected() {
    if (!selected) return;
    const doc = cleanDocument(parseHtml(draft));
    const el = doc.body.querySelectorAll("*")[selected - 1];
    if (!el?.parentNode) return;
    const copy = el.cloneNode(true);
    el.parentNode.insertBefore(copy, el.nextSibling);
    setSelected([...doc.body.querySelectorAll("*")].indexOf(copy as Element) + 1);
    setDraft(serializeHtml(doc));
  }

  function deleteSelected() {
    if (!selected) return;
    const doc = cleanDocument(parseHtml(draft));
    const el = doc.body.querySelectorAll("*")[selected - 1];
    el?.remove();
    setSelected(null);
    setDraft(serializeHtml(doc));
  }

  async function importHtmlFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const source = await file.text();
    if (source.length > 30000) {
      setError("O HTML excede o limite de 30 mil caracteres do e-mail.");
      return;
    }
    setDraft(source);
    setSelected(null);
    setError("");
    event.target.value = "";
    toast.success("HTML importado para o construtor!");
  }

  function handleApply() {
    const html = serializeHtml(cleanDocument(parseHtml(draft)));
    if (html.length > 30000) {
      setError("O HTML excede o limite de 30 mil caracteres do e-mail.");
      return;
    }
    onApply({ body: html, bodyMode: "html" }, draftVariables);
    onClose();
  }

  function addVariable() {
    const name = variableName.trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) {
      setVariableError("Use letras, números e _; comece por uma letra ou _.");
      return;
    }
    if (
      definedVariables.some((v) => v.name === name) ||
      draftVariables.some((v) => v.name === name)
    ) {
      setVariableError("Esta variável já foi criada neste fluxo.");
      return;
    }
    if (definedVariables.length + draftVariables.length >= 30) {
      setVariableError("Limite de 30 variáveis personalizadas por fluxo.");
      return;
    }
    setDraftVariables((prev) => [
      ...prev,
      { name, example: variableExample.trim(), description: variableDescription.trim() },
    ]);
    setVariableName("");
    setVariableExample("");
    setVariableDescription("");
    setVariableError("");
  }

  function bindPreviewEvents() {
    const doc = iframeRef.current?.contentDocument;
    if (!doc) return;

    const elementById = (id: number) =>
      doc.body.querySelector(`[${MARKER}="${id}"]`) as HTMLElement | null;

    const draggableTarget = (target: EventTarget | null) => {
      if (!(target instanceof doc.defaultView!.Element)) return null;
      return target.closest<HTMLElement>(`[${MARKER}][draggable="true"]`);
    };

    const validDropTarget = (target: HTMLElement | null) => {
      let current = target;
      while (current && current.parentElement && !current.parentElement.matches(DROP_CONTAINER)) {
        current = current.parentElement.closest<HTMLElement>(`[${MARKER}]`);
      }
      return current?.hasAttribute(MARKER) ? current : null;
    };

    let highlighted: HTMLElement | null = null;
    const highlightDrop = (element: HTMLElement | null) => {
      if (highlighted === element) return;
      highlighted?.removeAttribute("data-nebula-drop");
      highlighted = element;
      highlighted?.setAttribute("data-nebula-drop", "");
    };

    doc.addEventListener(
      "click",
      (event) => {
        event.preventDefault();
        event.stopPropagation();
        const target = event.target;
        if (!target || typeof target !== "object" || !("closest" in target)) return;
        const element = (target as Element).closest(`[${MARKER}]`);
        const id = Number(element?.getAttribute(MARKER));
        if (id > 0) setSelected(id);
      },
      { capture: true },
    );

    doc.addEventListener(
      "dragstart",
      (event) => {
        const element = draggableTarget(event.target);
        if (!element || !event.dataTransfer) return;
        event.dataTransfer.setData("application/x-nebula-element", element.getAttribute(MARKER) || "");
        event.dataTransfer.effectAllowed = "move";
      },
      { capture: true },
    );

    doc.addEventListener("dragover", (event) => {
      if (!event.dataTransfer) return;
      const types = [...event.dataTransfer.types];
      if (!types.includes("application/x-nebula-element") && !types.includes("application/x-nebula-block")) {
        return;
      }
      event.preventDefault();
      event.dataTransfer.dropEffect = types.includes("application/x-nebula-block") ? "copy" : "move";
      highlightDrop(validDropTarget(draggableTarget(event.target)));
    });

    doc.addEventListener("drop", (event) => {
      event.preventDefault();
      const kind = event.dataTransfer?.getData("application/x-nebula-block") as BlockKind | undefined;
      const sourceId = Number(event.dataTransfer?.getData("application/x-nebula-element"));
      const target = validDropTarget(draggableTarget(event.target));
      const targetId = Number(target?.getAttribute(MARKER));
      const after =
        !!target &&
        event.clientY > target.getBoundingClientRect().top + target.getBoundingClientRect().height / 2;
      highlightDrop(null);
      if (!kind && !sourceId) return;

      const parsed = cleanDocument(parseHtml(draft));
      const elements = [...parsed.body.querySelectorAll("*")];
      const targetEl = targetId ? elements[targetId - 1] : null;
      const sourceEl = sourceId ? elements[sourceId - 1] : null;
      const moved =
        kind && (["title", "text", "button", "link", "image"] as string[]).includes(kind)
          ? createBlock(parsed, kind)
          : sourceEl;

      if (!moved || moved === targetEl || sourceEl?.contains(targetEl)) return;
      if (targetEl?.parentNode) {
        targetEl.parentNode.insertBefore(moved, after ? targetEl.nextSibling : targetEl);
      } else {
        parsed.body.appendChild(moved);
      }
      setSelected([...parsed.body.querySelectorAll("*")].indexOf(moved) + 1);
      setDraft(serializeHtml(parsed));
      setError("");
    });

    doc.addEventListener("dragend", () => highlightDrop(null));

    if (selected) {
      const element = elementById(selected);
      if (element) {
        const handle = doc.createElement("div");
        handle.id = "nebula-resize-handle";
        handle.setAttribute("role", "button");
        handle.setAttribute("aria-label", "Arraste para redimensionar o elemento selecionado");
        handle.title = "Arraste para redimensionar";
        doc.body.appendChild(handle);

        const placeHandle = () => {
          const rect = element.getBoundingClientRect();
          handle.style.left = `${Math.max(0, rect.right - 10)}px`;
          handle.style.top = `${Math.max(0, rect.bottom - 10)}px`;
        };
        placeHandle();
        doc.defaultView?.addEventListener("scroll", placeHandle);

        handle.addEventListener("pointerdown", (event) => {
          event.preventDefault();
          event.stopPropagation();
          const start = element.getBoundingClientRect();
          const startX = event.clientX;
          const startY = event.clientY;
          const isImage = element.tagName === "IMG";
          let changed = false;

          handle.setPointerCapture(event.pointerId);

          const onMove = (pointer: PointerEvent) => {
            changed = true;
            const width = Math.max(24, Math.round(start.width + pointer.clientX - startX));
            element.style.boxSizing = "border-box";
            element.style.width = `${width}px`;
            if (isImage) element.style.height = "auto";
            else element.style.height = `${Math.max(24, Math.round(start.height + pointer.clientY - startY))}px`;
            if (doc.defaultView?.getComputedStyle(element).display === "inline") {
              element.style.display = "inline-block";
            }
            placeHandle();
          };

          const onFinish = () => {
            handle.removeEventListener("pointermove", onMove);
            handle.removeEventListener("pointerup", onFinish);
            handle.removeEventListener("pointercancel", onFinish);
            if (!changed) return;
            changeElement(selected, (original) => {
              original.style.boxSizing = "border-box";
              original.style.width = element.style.width;
              original.style.height = element.style.height;
              if (element.style.display === "inline-block") {
                original.style.display = "inline-block";
              }
            });
          };

          handle.addEventListener("pointermove", onMove);
          handle.addEventListener("pointerup", onFinish);
          handle.addEventListener("pointercancel", onFinish);
        });
      }
    }
  }

  return createPortal(
    <div className="mail-builder-overlay" role="presentation">
      <section className="mail-builder" role="dialog" aria-modal="true" aria-label="Construtor visual de e-mail">
        <header className="mail-builder-header">
          <div>
            <small>NEBULA / CONSTRUTOR VISUAL DE E-MAIL</small>
            <h2>Edite seu e-mail sem mexer no código</h2>
          </div>
          <div className="mail-builder-header-actions">
            <button
              type="button"
              className="mail-builder-cancel inline-flex items-center gap-1.5"
              onClick={() => {
                setSourceOpen((prev) => {
                  const next = !prev;
                  if (sourceDetailsRef.current) {
                    sourceDetailsRef.current.open = next;
                    if (next) sourceDetailsRef.current.scrollIntoView({ behavior: "smooth", block: "nearest" });
                  }
                  return next;
                });
              }}
            >
              <Code2 size={15} /> Código HTML
            </button>
            <label className="mail-builder-upload">
              <Upload size={15} /> Importar HTML
              <input type="file" accept=".html,.htm,text/html" onChange={importHtmlFile} />
            </label>
            <button type="button" className="mail-builder-cancel" onClick={onClose}>
              Cancelar
            </button>
            <button type="button" className="mail-builder-apply" onClick={handleApply}>
              <Check size={15} /> Aplicar no e-mail
            </button>
            <button type="button" className="mail-builder-close" onClick={onClose} aria-label="Fechar">
              <X size={18} />
            </button>
          </div>
        </header>

        {error && <div className="mail-builder-error">{error}</div>}

        <div className="mail-builder-body">
          {/* Interactive Visual Preview */}
          <div className="mail-builder-workspace">
            <div className="mail-builder-topline">
              <span>
                Clique em qualquer bloco para editar, arraste para reordenar ou puxe o canto ciano para redimensionar.
              </span>
              <div>
                <button
                  type="button"
                  className={device === "desktop" ? "selected" : ""}
                  onClick={() => setDevice("desktop")}
                  aria-label="Prévia desktop"
                >
                  <Monitor size={15} />
                </button>
                <button
                  type="button"
                  className={device === "mobile" ? "selected" : ""}
                  onClick={() => setDevice("mobile")}
                  aria-label="Prévia celular"
                >
                  <Smartphone size={15} />
                </button>
              </div>
            </div>

            {[0, 1].map((i) => (
              <iframe
                key={i}
                ref={frameRefs[i]}
                title="Área visual do e-mail"
                aria-hidden={i !== activeFrame}
                className={device === "mobile" ? "mobile" : ""}
                style={i === activeFrame ? undefined : { position: "absolute", left: -99999, top: 0, visibility: "hidden", pointerEvents: "none" }}
                sandbox="allow-same-origin"
                srcDoc={frames[i]}
                onLoad={() => handleFrameLoad(i)}
              />
            ))}
          </div>

          {/* Right Inspector */}
          <aside className="mail-builder-inspector">
            <h3>{info ? `Editar <${info.tag}>` : "Selecione um elemento"}</h3>
            <p>
              {info
                ? "As alterações aparecem em tempo real na prévia ao lado."
                : "Clique em qualquer parte do e-mail para abrir os controles de estilo e texto."}
            </p>

            {info && (
              <>
                {info.tag !== "img" &&
                  (info.leaf ? (
                    <label>
                      Texto
                      <textarea
                        rows={4}
                        value={info.text}
                        onChange={(e) =>
                          applyTextOrHtml(e.target.value, () =>
                            changeElement(selected ?? undefined, (el) => {
                              if (/<[a-z][^>]*>/i.test(e.target.value)) el.innerHTML = e.target.value;
                              else el.textContent = e.target.value;
                            }),
                          )
                        }
                      />
                    </label>
                  ) : (
                    <div className="mail-builder-segments">
                      <strong>Textos deste bloco</strong>
                      <p>Edite cada trecho sem apagar negrito, links ou outros elementos.</p>
                      {info.segments.length ? (
                        info.segments.map((seg) => (
                          <label key={`${seg.ownerId}-${seg.nodeIndex}`}>
                            <span>
                              &lt;{seg.tag}&gt; · {seg.text.trim().slice(0, 42)}
                            </span>
                            <textarea
                              rows={Math.min(4, Math.max(2, Math.ceil(seg.text.length / 32)))}
                              value={seg.text}
                              onChange={(e) => applyTextOrHtml(e.target.value, () => changeSegment(seg.ownerId, seg.nodeIndex, e.target.value))}
                            />
                          </label>
                        ))
                      ) : (
                        <p>Este elemento não possui texto direto. Selecione um item interno.</p>
                      )}
                    </div>
                  ))}

                {info.linkId && (
                  <label>
                    <span>
                      <Link2 size={13} /> Link do botão ou texto
                    </span>
                    <input
                      value={info.href}
                      onChange={(e) =>
                        changeElement(info.linkId ?? undefined, (el) => el.setAttribute("href", e.target.value))
                      }
                      placeholder="https://... ou {{checkout_url}}"
                    />
                  </label>
                )}

                {info.tag === "img" && (
                  <>
                    <label>
                      URL da imagem
                      <input
                        value={info.src}
                        onChange={(e) =>
                          changeElement(selected ?? undefined, (el) => el.setAttribute("src", e.target.value))
                        }
                      />
                    </label>
                    <label>
                      Descrição da imagem (alt)
                      <input
                        value={info.alt}
                        onChange={(e) =>
                          changeElement(selected ?? undefined, (el) => el.setAttribute("alt", e.target.value))
                        }
                      />
                    </label>
                  </>
                )}

                {info.tag !== "img" && (
                  <>
                    <div className="mail-builder-field-row">
                      <label>
                        Cor do texto
                        <input
                          type="color"
                          value={info.color}
                          onChange={(e) =>
                            changeElement(selected ?? undefined, (el) => {
                              el.style.color = e.target.value;
                            })
                          }
                        />
                      </label>
                      <label>
                        Cor do fundo
                        <input
                          type="color"
                          value={info.background}
                          onChange={(e) =>
                            changeElement(info.linkId || selected || undefined, (el) => {
                              el.style.backgroundColor = e.target.value;
                            })
                          }
                        />
                      </label>
                    </div>

                    <div className="mail-builder-field-row">
                      <label>
                        Tamanho (px)
                        <input
                          type="number"
                          min={8}
                          max={72}
                          value={info.fontSize}
                          onChange={(e) =>
                            changeElement(selected ?? undefined, (el) => {
                              el.style.fontSize = `${e.target.value}px`;
                            })
                          }
                        />
                      </label>
                      <label>
                        Alinhamento
                        <select
                          value={info.align}
                          onChange={(e) =>
                            changeElement(selected ?? undefined, (el) => {
                              el.style.textAlign = e.target.value;
                            })
                          }
                        >
                          <option value="left">Esquerda</option>
                          <option value="center">Centro</option>
                          <option value="right">Direita</option>
                        </select>
                      </label>
                    </div>

                    <div className="mail-builder-field-row">
                      <label>
                        Peso da fonte
                        <select
                          value={info.weight}
                          onChange={(e) =>
                            changeElement(selected ?? undefined, (el) => {
                              el.style.fontWeight = e.target.value;
                            })
                          }
                        >
                          <option value="">Do modelo</option>
                          <option value="400">Normal</option>
                          <option value="600">Seminegrito</option>
                          <option value="700">Negrito</option>
                          <option value="800">Extra negrito</option>
                        </select>
                      </label>
                      <label>
                        Cantos (CSS)
                        <input
                          value={info.borderRadius}
                          onChange={(e) =>
                            changeElement(selected ?? undefined, (el) => {
                              el.style.borderRadius = e.target.value;
                            })
                          }
                          placeholder="Ex: 8px"
                        />
                      </label>
                    </div>

                    <div className="mail-builder-field-row">
                      <label>
                        Espaçamento interno
                        <input
                          value={info.padding}
                          onChange={(e) =>
                            changeElement(selected ?? undefined, (el) => {
                              el.style.padding = e.target.value;
                            })
                          }
                          placeholder="Ex: 12px 20px"
                        />
                      </label>
                      <label>
                        Margem
                        <input
                          value={info.margin}
                          onChange={(e) =>
                            changeElement(selected ?? undefined, (el) => {
                              el.style.margin = e.target.value;
                            })
                          }
                          placeholder="Ex: 16px 0"
                        />
                      </label>
                    </div>
                  </>
                )}

                <div className="mail-builder-field-row">
                  <label>
                    Largura
                    <input
                      value={info.width}
                      onChange={(e) =>
                        changeElement(selected ?? undefined, (el) => {
                          el.style.width = e.target.value;
                        })
                      }
                      placeholder="Auto ou 400px"
                    />
                  </label>
                  <label>
                    Altura
                    <input
                      value={info.height}
                      onChange={(e) =>
                        changeElement(selected ?? undefined, (el) => {
                          el.style.height = e.target.value;
                        })
                      }
                      placeholder="Auto ou 120px"
                    />
                  </label>
                </div>

                <p className="mail-builder-hint">
                  Arraste o canto ciano da seleção para redimensionar diretamente na prévia.
                </p>

                <div className="mail-builder-element-actions">
                  <button type="button" onClick={duplicateSelected}>
                    <Copy size={13} /> Duplicar
                  </button>
                  <button type="button" onClick={deleteSelected}>
                    <Trash2 size={13} /> Excluir
                  </button>
                </div>
              </>
            )}

            {/* Variáveis */}
            <div className="mail-builder-variables">
              <strong>Variáveis do fluxo</strong>
              <p>Selecione um texto ou botão na prévia e clique para inserir.</p>
              <div className="mail-builder-variable-list">
                {choices.map((v) => (
                  <div className="mail-builder-variable" key={v.name}>
                    <code>{v.token}</code>
                    {v.example && <small>{v.example}</small>}
                    <span>
                      <button
                        type="button"
                        disabled={!selected || info?.tag === "img"}
                        onClick={() =>
                          changeElement(selected ?? undefined, (el) => {
                            el.appendChild(el.ownerDocument.createTextNode(v.token));
                          })
                        }
                      >
                        No texto
                      </button>
                      {info?.linkId && (
                        <button
                          type="button"
                          onClick={() =>
                            changeElement(info.linkId ?? undefined, (el) => el.setAttribute("href", v.token))
                          }
                        >
                          No link
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(v.token);
                          toast.success(`${v.token} copiado!`);
                        }}
                        aria-label={`Copiar ${v.token}`}
                      >
                        <Copy size={11} />
                      </button>
                    </span>
                  </div>
                ))}
              </div>

              <details className="mail-builder-source mt-3" style={{ borderTop: "1px solid var(--border)", paddingTop: "10px", margin: "8px 0 0" }}>
                <summary>
                  <Plus size={13} /> Criar variável personalizada
                </summary>
                <p>Será salva no fluxo ao clicar em "Aplicar no e-mail".</p>
                <label>
                  Nome
                  <input
                    value={variableName}
                    onChange={(e) => setVariableName(e.target.value)}
                    maxLength={60}
                    placeholder="Ex: cupom_vip"
                  />
                </label>
                <label>
                  Valor de exemplo
                  <input
                    value={variableExample}
                    onChange={(e) => setVariableExample(e.target.value)}
                    maxLength={300}
                    placeholder="Ex: VOLTA10"
                  />
                </label>
                <label>
                  Descrição opcional
                  <input
                    value={variableDescription}
                    onChange={(e) => setVariableDescription(e.target.value)}
                    maxLength={200}
                    placeholder="Ex: Cupom da campanha"
                  />
                </label>
                {variableError && <small className="mail-builder-var-err">{variableError}</small>}
                <button
                  type="button"
                  onClick={addVariable}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-primary/40 bg-primary/15 py-1.5 text-xs font-semibold text-primary hover:bg-primary/20"
                >
                  <Plus size={13} /> Adicionar variável
                </button>
              </details>
            </div>

            {/* Adicionar Blocos */}
            <div className="mail-builder-add">
              <strong>
                <Plus size={14} /> Adicionar bloco
              </strong>
              <p>Arraste para dentro da prévia ou clique para adicionar ao final da seção selecionada.</p>
              <div>
                <button
                  type="button"
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData("application/x-nebula-block", "title");
                    e.dataTransfer.effectAllowed = "copy";
                  }}
                  onClick={() => addBlock("title")}
                >
                  <Type size={14} /> Título
                </button>
                <button
                  type="button"
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData("application/x-nebula-block", "text");
                    e.dataTransfer.effectAllowed = "copy";
                  }}
                  onClick={() => addBlock("text")}
                >
                  Texto
                </button>
                <button
                  type="button"
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData("application/x-nebula-block", "button");
                    e.dataTransfer.effectAllowed = "copy";
                  }}
                  onClick={() => addBlock("button")}
                >
                  <Link2 size={14} /> Botão
                </button>
                <button
                  type="button"
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData("application/x-nebula-block", "link");
                    e.dataTransfer.effectAllowed = "copy";
                  }}
                  onClick={() => addBlock("link")}
                >
                  <Link2 size={14} /> Link
                </button>
                <button
                  type="button"
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData("application/x-nebula-block", "image");
                    e.dataTransfer.effectAllowed = "copy";
                  }}
                  onClick={() => addBlock("image")}
                >
                  <ImageIcon size={14} /> Imagem
                </button>
              </div>
            </div>

            <details
              ref={sourceDetailsRef}
              open={sourceOpen}
              onToggle={(e) => setSourceOpen((e.currentTarget as HTMLDetailsElement).open)}
              className="mail-builder-source"
            >
              <summary>
                <Code2 size={14} /> HTML completo <span>avançado</span>
              </summary>
              <p>Para estruturas ou estilos personalizados. A prévia atualiza ao digitar.</p>
              <textarea
                spellCheck={false}
                value={draft}
                onChange={(e) => {
                  const next = recoverEscapedHtml(e.target.value);
                  setDraft(next);
                  setSelected(null);
                  setError("");
                }}
                aria-label="Código HTML completo"
              />
            </details>

            <small>
              Tokens como <code className="text-primary">{"{{nome|cliente}}"}</code> e{" "}
              <code className="text-primary">{"{{checkout_url}}"}</code> ficam salvos no HTML e vão no prompt de implementação.
            </small>
          </aside>
        </div>
      </section>
    </div>,
    document.body,
  );
}
