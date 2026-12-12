/**
 * ContentRenderer -- renders JSON content blocks into a visual preview.
 *
 * Supported block types:
 *   paragraph, heading, subheading, list, callout, quote, image,
 *   table, stat-cards, pros-cons, info-box, process-steps, prompt,
 *   tool-link, related-link, neighborhood-card, timeline, chart, video
 *
 * Any other type is shown as a plain summary of its fields and saved
 * unchanged.
 *
 * When `editable` is true, text blocks become contentEditable so you
 * can make quick inline corrections before saving.
 */

import { useEffect, useState } from "react";
import DOMPurify from "dompurify";
import {
  Plus,
  Heading2,
  AlignLeft,
  List,
  AlertCircle,
  Quote,
  ImagePlus,
  Sparkles,
  Trash2,
  X,
  Wrench,
  Link2,
  ExternalLink,
  AlertTriangle,
} from "lucide-react";
import ImageUpload from "./ImageUpload";
import PexelsSearch from "./PexelsSearch";
import BlockNotes from "./BlockNotes";
import { getConfig } from "../config";
import { getClient } from "../lib/supabase";
import { useWorkspace } from "../contexts/WorkspaceContext";

/* ------------------------------------------------------------------ */
/*  Link helpers for tool-link / related-link blocks                  */
/* ------------------------------------------------------------------ */

/** Full URL on the public site for a path like "/flood-zone-map", or null if no Site URL is set. */
function siteHref(path) {
  if (!path) return null;
  if (/^https?:\/\//i.test(path)) return path;
  const base = (getConfig().siteUrl || "").replace(/\/+$/, "");
  if (!base) return null;
  return `${base}/${String(path).replace(/^\/+/, "")}`;
}

function postPath(slug) {
  const prefix = (getConfig().blogPathPrefix || "/blog").replace(/\/+$/, "");
  return `${prefix}/${slug}`;
}

// One fetch of the workspace's post slugs, shared by every related-link block.
const slugCache = new Map();

function usePostSlugs() {
  const { workspaceId } = useWorkspace();
  const key = workspaceId || "all";
  const [posts, setPosts] = useState(() =>
    Array.isArray(slugCache.get(key)) ? slugCache.get(key) : null
  );

  useEffect(() => {
    let cancelled = false;
    const cached = slugCache.get(key);
    if (Array.isArray(cached)) {
      setPosts(cached);
      return;
    }
    if (!cached) {
      const supabase = getClient();
      if (!supabase) return;
      let query = supabase
        .from("blog_posts")
        .select("slug, title, status")
        .order("title");
      if (workspaceId) query = query.eq("workspace_id", workspaceId);
      slugCache.set(
        key,
        query.then(({ data }) => {
          slugCache.set(key, data || []);
          return data || [];
        })
      );
    }
    Promise.resolve(slugCache.get(key)).then((data) => {
      if (!cancelled) setPosts(data);
    });
    return () => {
      cancelled = true;
    };
  }, [key, workspaceId]);

  return posts;
}

export default function ContentRenderer({
  content,
  editable = false,
  onInlineEdit,
  onInsertBlock,
  onRemoveBlock,
  slug = "untitled",
  editorNotes = [],
  onAddNote,
  onToggleResolved,
}) {
  if (!content || !Array.isArray(content)) return null;

  return (
    <>
      {content.map((block, i) => (
        <div key={i} data-block-index={i} className="relative group/block">
          {/* Insert image button — shown between blocks in edit mode */}
          {editable && onInsertBlock && (
            <BlockInserter
              index={i}
              slug={slug}
              onInsertBlock={onInsertBlock}
            />
          )}

          {renderBlock(block, i, editable, onInlineEdit, onRemoveBlock, slug)}

          {/* Inline notes icon — shown in edit mode */}
          {editable && onAddNote && onToggleResolved && (
            <BlockNotes
              blockIndex={i}
              notes={editorNotes}
              onAddNote={onAddNote}
              onToggleResolved={onToggleResolved}
            />
          )}
        </div>
      ))}

      {/* Insert button after the last block */}
      {editable && onInsertBlock && content.length > 0 && (
        <BlockInserter
          index={content.length}
          slug={slug}
          onInsertBlock={onInsertBlock}
        />
      )}
    </>
  );
}

/* ------------------------------------------------------------------ */
/*  BlockInserter — appears between blocks to add any block type      */
/* ------------------------------------------------------------------ */

const BLOCK_TYPES = [
  { type: "heading", label: "Heading", icon: Heading2 },
  { type: "paragraph", label: "Paragraph", icon: AlignLeft },
  { type: "list", label: "List", icon: List },
  { type: "callout", label: "Callout", icon: AlertCircle },
  { type: "quote", label: "Quote", icon: Quote },
  { type: "image", label: "Image", icon: ImagePlus },
  { type: "prompt", label: "Prompt", icon: Sparkles },
  { type: "tool-link", label: "Tool link", icon: Wrench },
  { type: "related-link", label: "Related post", icon: Link2 },
];

function BlockInserter({ index, slug, onInsertBlock }) {
  const [open, setOpen] = useState(false);
  const [activeType, setActiveType] = useState(null);
  const [text, setText] = useState("");
  const [listItems, setListItems] = useState([""]);

  function reset() {
    setOpen(false);
    setActiveType(null);
    setText("");
    setListItems([""]);
  }

  function handlePickType(type) {
    if (type === "image") {
      setActiveType("image");
      return;
    }
    setActiveType(type);
  }

  function handleInsertText() {
    const trimmed = text.trim();
    if (!trimmed) return;

    switch (activeType) {
      case "heading":
        onInsertBlock(index, { type: "heading", text: trimmed });
        break;
      case "paragraph":
        onInsertBlock(index, { type: "paragraph", text: trimmed });
        break;
      case "callout":
        onInsertBlock(index, { type: "callout", text: trimmed });
        break;
      case "quote":
        onInsertBlock(index, { type: "quote", text: trimmed });
        break;
      case "prompt":
        onInsertBlock(index, { type: "prompt", text: trimmed });
        break;
    }
    reset();
  }

  function handleInsertList() {
    const items = listItems.map((s) => s.trim()).filter(Boolean);
    if (items.length === 0) return;
    onInsertBlock(index, { type: "list", items });
    reset();
  }

  return (
    <div className="relative flex items-center justify-center h-0 -my-px z-10">
      {/* Thin hover zone */}
      <div className="absolute inset-x-0 -top-3 -bottom-3 group/insert">
        {!open && (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2
                       flex items-center gap-1 px-2.5 py-1 rounded-full
                       bg-white border border-slate-200 shadow-sm
                       text-xs text-slate-400 hover:text-blue-600 hover:border-blue-300
                       opacity-0 group-hover/insert:opacity-100 transition-opacity"
          >
            <Plus className="w-3.5 h-3.5" />
            Add block
          </button>
        )}
      </div>

      {open && (
        <div className="absolute top-2 left-0 right-0 bg-white border border-slate-200 rounded-lg shadow-lg z-20">
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-100">
            <span className="text-xs font-semibold text-slate-700">
              {activeType
                ? BLOCK_TYPES.find((b) => b.type === activeType)?.label
                : "Add a block"}
            </span>
            <button
              type="button"
              onClick={reset}
              className="text-slate-400 hover:text-slate-600"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Type picker */}
          {!activeType && (
            <div className="grid grid-cols-4 gap-1 p-3">
              {BLOCK_TYPES.map(({ type, label, icon: Icon }) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => handlePickType(type)}
                  className="flex flex-col items-center gap-1.5 px-2 py-3 rounded-lg
                             text-slate-500 hover:text-blue-600 hover:bg-blue-50 transition-colors"
                >
                  <Icon className="w-4.5 h-4.5" />
                  <span className="text-[10px] font-medium leading-none">
                    {label}
                  </span>
                </button>
              ))}
            </div>
          )}

          {/* Text input for heading / paragraph / callout / quote / prompt */}
          {activeType &&
            ["heading", "paragraph", "callout", "quote", "prompt"].includes(
              activeType
            ) && (
              <div className="p-3 space-y-2">
                {activeType === "prompt" && (
                  <p className="text-[10px] text-violet-500 font-medium">
                    This instruction is for Claude — it won&apos;t appear on the
                    published post.
                  </p>
                )}
                <textarea
                  autoFocus
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder={
                    activeType === "heading"
                      ? "Heading text..."
                      : activeType === "prompt"
                      ? "e.g. Generate a comparison chart of flood insurance costs by zone..."
                      : activeType === "callout"
                      ? "Callout text..."
                      : activeType === "quote"
                      ? "Quote text..."
                      : "Paragraph text..."
                  }
                  rows={activeType === "prompt" ? 4 : 3}
                  className={`w-full px-3 py-2 text-sm border rounded-lg resize-none
                    focus:outline-none focus:ring-2 focus:ring-blue-200 focus:border-blue-300
                    ${
                      activeType === "prompt"
                        ? "border-violet-200 bg-violet-50/50 text-violet-900 placeholder:text-violet-300"
                        : "border-slate-200 text-slate-700 placeholder:text-slate-400"
                    }`}
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveType(null)}
                    className="px-3 py-1.5 text-xs text-slate-500 hover:text-slate-700"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    onClick={handleInsertText}
                    disabled={!text.trim()}
                    className="px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-lg
                               hover:bg-slate-800 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                  >
                    Insert
                  </button>
                </div>
              </div>
            )}

          {/* List input */}
          {activeType === "list" && (
            <div className="p-3 space-y-2">
              {listItems.map((item, j) => (
                <div key={j} className="flex items-center gap-2">
                  <span className="w-1.5 h-1.5 bg-blue-400 rounded-full flex-shrink-0" />
                  <input
                    autoFocus={j === listItems.length - 1}
                    type="text"
                    value={item}
                    onChange={(e) => {
                      const next = [...listItems];
                      next[j] = e.target.value;
                      setListItems(next);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        setListItems([...listItems, ""]);
                      }
                    }}
                    placeholder={`Item ${j + 1}`}
                    className="flex-1 px-2.5 py-1.5 text-sm border border-slate-200 rounded-md
                               focus:outline-none focus:ring-2 focus:ring-blue-200 focus:border-blue-300
                               text-slate-700 placeholder:text-slate-400"
                  />
                  {listItems.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setListItems(listItems.filter((_, k) => k !== j))
                      }
                      className="text-slate-300 hover:text-red-400"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
              <button
                type="button"
                onClick={() => setListItems([...listItems, ""])}
                className="text-xs text-blue-600 hover:text-blue-700 font-medium"
              >
                + Add item
              </button>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setActiveType(null)}
                  className="px-3 py-1.5 text-xs text-slate-500 hover:text-slate-700"
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={handleInsertList}
                  disabled={listItems.every((s) => !s.trim())}
                  className="px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-lg
                             hover:bg-slate-800 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                >
                  Insert
                </button>
              </div>
            </div>
          )}

          {/* Tool link / related post */}
          {(activeType === "tool-link" || activeType === "related-link") && (
            <LinkInserter
              type={activeType}
              index={index}
              onInsertBlock={onInsertBlock}
              onBack={() => setActiveType(null)}
              onDone={reset}
            />
          )}

          {/* Image upload + Pexels */}
          {activeType === "image" && (
            <ImageInserter
              slug={slug}
              index={index}
              onInsertBlock={onInsertBlock}
              onBack={() => setActiveType(null)}
              onDone={reset}
            />
          )}
        </div>
      )}
    </div>
  );
}

function ImageInserter({ slug, index, onInsertBlock, onBack, onDone }) {
  const [tab, setTab] = useState("upload");
  const { pexelsApiKey } = getConfig();

  function handleImageSelected(url) {
    onInsertBlock(index, { type: "image", src: url, alt: "", caption: "" });
    onDone();
  }

  return (
    <div className="p-3 space-y-2">
      {/* Tabs: Upload / Pexels */}
      <div className="flex gap-1 bg-slate-100 rounded-lg p-0.5">
        <button
          type="button"
          onClick={() => setTab("upload")}
          className={`flex-1 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
            tab === "upload" ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"
          }`}
        >
          Upload
        </button>
        <button
          type="button"
          onClick={() => setTab("pexels")}
          disabled={!pexelsApiKey}
          title={!pexelsApiKey ? "Add a Pexels API key in Settings" : "Search free stock photos"}
          className={`flex-1 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
            tab === "pexels" ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"
          } disabled:opacity-40 disabled:cursor-not-allowed`}
        >
          Pexels
        </button>
      </div>

      {tab === "upload" && (
        <ImageUpload slug={slug} previewHeight="h-32" onUpload={handleImageSelected} />
      )}

      {tab === "pexels" && pexelsApiKey && (
        <PexelsSearch apiKey={pexelsApiKey} onSelect={handleImageSelected} />
      )}

      <div className="flex justify-start">
        <button
          type="button"
          onClick={onBack}
          className="px-3 py-1.5 text-xs text-slate-500 hover:text-slate-700"
        >
          Back
        </button>
      </div>
    </div>
  );
}

const inputClass =
  "w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-200 focus:border-blue-300 text-slate-700 placeholder:text-slate-400";

function LinkInserter({ type, index, onInsertBlock, onBack, onDone }) {
  const posts = usePostSlugs();
  const [linkText, setLinkText] = useState("");
  const [target, setTarget] = useState("");
  const isTool = type === "tool-link";
  const published = (posts || []).filter((p) => p.status === "published");

  function handleInsert() {
    const text = linkText.trim();
    const t = target.trim();
    if (!text || !t) return;
    onInsertBlock(
      index,
      isTool
        ? { type: "tool-link", label: "Free Tool", href: t.startsWith("/") || /^https?:/i.test(t) ? t : `/${t}`, linkText: text }
        : { type: "related-link", slug: t, linkText: text }
    );
    onDone();
  }

  return (
    <div className="p-3 space-y-2">
      <input
        autoFocus
        type="text"
        value={linkText}
        onChange={(e) => setLinkText(e.target.value)}
        placeholder={isTool ? "Link text, e.g. Check any address on our flood zone map" : "Link text, e.g. Still deciding? Start with our head-to-head"}
        className={inputClass}
      />
      {isTool ? (
        <input
          type="text"
          value={target}
          onChange={(e) => setTarget(e.target.value)}
          placeholder="Page on your site, e.g. /flood-zone-map"
          className={`${inputClass} font-mono`}
        />
      ) : (
        <select
          value={target}
          onChange={(e) => {
            setTarget(e.target.value);
            if (!linkText.trim()) {
              const p = published.find((x) => x.slug === e.target.value);
              if (p) setLinkText(p.title);
            }
          }}
          className={inputClass}
        >
          <option value="">{posts ? "Pick a published post..." : "Loading posts..."}</option>
          {published.map((p) => (
            <option key={p.slug} value={p.slug}>
              {p.title}
            </option>
          ))}
        </select>
      )}
      <div className="flex justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={onBack}
          className="px-3 py-1.5 text-xs text-slate-500 hover:text-slate-700"
        >
          Back
        </button>
        <button
          type="button"
          onClick={handleInsert}
          disabled={!linkText.trim() || !target.trim()}
          className="px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-lg
                     hover:bg-slate-800 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
        >
          Insert
        </button>
      </div>
    </div>
  );
}

/** Opens a page of the public site in a new tab; plain text when no Site URL is set. */
function SiteLink({ path }) {
  const href = siteHref(path);
  if (!href) {
    return (
      <span
        className="font-mono text-xs text-slate-400"
        title="Set your Site URL in Settings to make this clickable"
      >
        {path}
      </span>
    );
  }
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1 font-mono text-xs text-blue-600 hover:text-blue-800 hover:underline"
      title={`Open ${href}`}
    >
      {path}
      <ExternalLink className="w-3 h-3" />
    </a>
  );
}

function RelatedLinkBlock({ block, i, editable, onInlineEdit }) {
  const posts = usePostSlugs();
  const target = posts?.find((p) => p.slug === block.slug);
  let problem = null;
  if (posts && block.slug) {
    if (!target) problem = "No post has this slug — the link is broken.";
    else if (target.status !== "published")
      problem = `"${target.title}" is ${target.status === "needs-review" ? "in review" : target.status}, not published — readers can't open it.`;
  }

  return (
    <div className="my-6 p-4 bg-slate-50 rounded-lg border border-slate-200">
      <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider mb-1">
        Related reading
      </p>
      <p className="font-semibold text-blue-700">
        {editable ? (
          <EditableText text={block.linkText || ""} index={i} field="linkText" onInlineEdit={onInlineEdit} />
        ) : (
          block.linkText
        )}{" "}
        &rarr;
      </p>
      <div className="mt-1.5 flex items-center gap-2 flex-wrap">
        <SiteLink path={postPath(block.slug || "")} />
        {target && target.status === "published" && (
          <span className="text-xs text-slate-400">{target.title}</span>
        )}
      </div>
      {problem && (
        <p className="mt-2 flex items-start gap-1.5 text-xs text-amber-700">
          <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0 mt-px" />
          {problem}
        </p>
      )}
    </div>
  );
}

/** Timeline items are sometimes saved as JSON strings — parse those. */
function coerceItem(item) {
  if (item && typeof item === "object") return item;
  if (typeof item !== "string") return {};
  const t = item.trim();
  if (t.startsWith("{")) {
    try {
      const parsed = JSON.parse(t);
      if (parsed && typeof parsed === "object") return parsed;
    } catch {
      /* not JSON — treat as text */
    }
  }
  return { text: item };
}

function youtubeId(block) {
  if (block.youtube_id) return block.youtube_id;
  const m = String(block.src || block.url || "").match(
    /(?:youtube(?:-nocookie)?\.com\/(?:embed\/|watch\?v=|shorts\/)|youtu\.be\/)([\w-]{11})/
  );
  return m ? m[1] : null;
}

function EditableText({ text, index, field, onInlineEdit }) {
  return (
    <span
      contentEditable
      suppressContentEditableWarning
      onBlur={(e) => {
        const newText = e.target.innerText;
        if (newText !== text) {
          onInlineEdit?.(index, field, newText);
        }
      }}
      className="outline-none focus:bg-blue-50/50 focus:ring-1 focus:ring-blue-200 rounded px-0.5 -mx-0.5"
    >
      {text}
    </span>
  );
}

function renderBlock(block, i, editable, onInlineEdit, onRemoveBlock, slug) {
  switch (block.type) {
    case "paragraph":
      return (
        <p key={i} className="text-slate-600 leading-relaxed mb-6 text-base">
          {editable ? (
            <EditableText
              text={block.text || ""}
              index={i}
              field="text"
              onInlineEdit={onInlineEdit}
            />
          ) : (
            block.text
          )}
        </p>
      );

    case "heading":
      return (
        <h2
          key={i}
          className="text-2xl font-bold text-slate-900 mt-10 mb-4 relative pl-4 border-l-4 border-blue-500"
          style={{ fontFamily: "Inter, system-ui, sans-serif" }}
        >
          {editable ? (
            <EditableText
              text={block.text || ""}
              index={i}
              field="text"
              onInlineEdit={onInlineEdit}
            />
          ) : (
            block.text
          )}
        </h2>
      );

    case "subheading":
      return (
        <h3
          key={i}
          className="text-xl font-bold text-slate-800 mt-8 mb-3"
          style={{ fontFamily: "Inter, system-ui, sans-serif" }}
        >
          {editable ? (
            <EditableText
              text={block.text || ""}
              index={i}
              field="text"
              onInlineEdit={onInlineEdit}
            />
          ) : (
            block.text
          )}
        </h3>
      );

    case "list":
      return (
        <ul key={i} className="mb-6 space-y-2 pl-1">
          {block.items?.map((item, j) => (
            <li
              key={j}
              className="flex items-start gap-3 text-slate-600 text-base leading-relaxed"
            >
              <span className="w-1.5 h-1.5 bg-blue-500 rounded-full mt-2.5 flex-shrink-0" />
              <span>{typeof item === "string" ? item : item.text}</span>
            </li>
          ))}
        </ul>
      );

    case "callout":
      return (
        <div
          key={i}
          className="bg-blue-50 border-l-4 border-blue-400 p-5 rounded-r-lg mb-6"
        >
          {block.title && (
            <p className="text-blue-700 font-semibold text-xs uppercase tracking-wider mb-1.5">
              {block.title}
            </p>
          )}
          <p className="text-slate-700 text-base leading-relaxed">
            {editable ? (
              <EditableText
                text={block.text || ""}
                index={i}
                field="text"
                onInlineEdit={onInlineEdit}
              />
            ) : (
              block.text
            )}
          </p>
        </div>
      );

    case "quote":
      return (
        <blockquote
          key={i}
          className="border-l-4 border-slate-300 pl-5 my-8 italic"
        >
          <p className="text-slate-500 text-lg leading-relaxed">
            &ldquo;{block.text}&rdquo;
          </p>
          {(block.author || block.attribution) && (
            <cite className="text-slate-400 text-sm font-medium mt-2 block not-italic">
              &mdash; {block.author || block.attribution}
            </cite>
          )}
        </blockquote>
      );

    case "image":
      return (
        <figure key={i} className="my-8 relative group/img">
          <div className="rounded-lg overflow-hidden bg-slate-100">
            <img
              src={block.src}
              alt={block.alt || ""}
              className="w-full h-auto"
              loading="lazy"
            />
          </div>

          {editable ? (
            <div className="mt-2 space-y-1.5">
              <input
                type="text"
                value={block.alt || ""}
                onChange={(e) => onInlineEdit?.(i, "alt", e.target.value)}
                placeholder="Alt text (for accessibility & SEO)"
                className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-200 focus:border-blue-300 text-slate-600"
              />
              <input
                type="text"
                value={block.caption || ""}
                onChange={(e) => onInlineEdit?.(i, "caption", e.target.value)}
                placeholder="Caption (optional)"
                className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-200 focus:border-blue-300 text-slate-500 italic"
              />
              {onRemoveBlock && (
                <button
                  type="button"
                  onClick={() => onRemoveBlock(i)}
                  className="flex items-center gap-1 px-2 py-1 text-xs text-red-500 hover:text-red-700 hover:bg-red-50 rounded transition-colors"
                >
                  <Trash2 className="w-3 h-3" />
                  Remove image
                </button>
              )}
            </div>
          ) : (
            block.caption && (
              <figcaption className="text-center text-slate-400 text-sm mt-2 italic">
                {block.caption}
              </figcaption>
            )
          )}
        </figure>
      );

    case "table":
      return (
        <div
          key={i}
          className="my-8 overflow-x-auto rounded-lg border border-slate-200"
        >
          <table className="w-full text-sm">
            <thead>
              <tr>
                {block.headers?.map((h, j) => (
                  <th
                    key={j}
                    className="bg-slate-800 text-white text-left px-4 py-2.5 font-medium text-xs uppercase tracking-wide"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows?.map((row, j) => (
                <tr
                  key={j}
                  className={j % 2 === 0 ? "bg-white" : "bg-slate-50"}
                >
                  {row.map((cell, k) => (
                    <td
                      key={k}
                      className={`px-4 py-2.5 text-slate-600 border-b border-slate-100 ${
                        k === 0 ? "font-medium text-slate-800" : ""
                      }`}
                    >
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );

    case "stat-cards":
      return (
        <div key={i} className="grid grid-cols-2 md:grid-cols-4 gap-3 my-8">
          {block.cards?.map((card, j) => (
            <div
              key={j}
              className="bg-slate-50 rounded-lg p-4 text-center border border-slate-100"
            >
              <div className="text-xl font-bold text-blue-600">
                {card.number}
              </div>
              <div className="text-sm font-medium text-slate-700 mt-1">
                {card.label}
              </div>
              {card.sublabel && (
                <div className="text-xs text-slate-400 mt-0.5">
                  {card.sublabel}
                </div>
              )}
            </div>
          ))}
        </div>
      );

    case "pros-cons":
      return (
        <div key={i} className="grid md:grid-cols-2 gap-3 my-8">
          <div className="bg-emerald-50 rounded-lg p-5 border border-emerald-100">
            <h4 className="font-bold text-emerald-800 mb-2 text-sm">
              {block.prosTitle || "Pros"}
            </h4>
            <ul className="space-y-1.5">
              {block.pros?.map((item, j) => (
                <li
                  key={j}
                  className="flex items-start gap-2 text-sm text-slate-700"
                >
                  <span className="text-emerald-500 mt-0.5 flex-shrink-0">
                    &#x2713;
                  </span>
                  <span>{typeof item === "string" ? item : item.text}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="bg-red-50 rounded-lg p-5 border border-red-100">
            <h4 className="font-bold text-red-800 mb-2 text-sm">
              {block.consTitle || "Cons"}
            </h4>
            <ul className="space-y-1.5">
              {block.cons?.map((item, j) => (
                <li
                  key={j}
                  className="flex items-start gap-2 text-sm text-slate-700"
                >
                  <span className="text-red-400 mt-0.5 flex-shrink-0">
                    &#x2717;
                  </span>
                  <span>{typeof item === "string" ? item : item.text}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      );

    case "info-box":
      return (
        <div
          key={i}
          className={`my-6 p-4 rounded-lg border-l-4 ${
            block.variant === "warning"
              ? "bg-amber-50 border-amber-400"
              : "bg-blue-50 border-blue-400"
          }`}
        >
          <p
            className="text-slate-700 text-sm leading-relaxed"
            dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(block.content || "") }}
          />
        </div>
      );

    case "process-steps":
      return (
        <div key={i} className="my-8 space-y-3">
          {block.steps?.map((step, j) => (
            <div key={j} className="flex gap-3 items-start">
              <div className="w-7 h-7 bg-blue-500 rounded-full flex items-center justify-center text-white font-bold text-xs flex-shrink-0">
                {j + 1}
              </div>
              <div>
                <h4 className="font-bold text-slate-800 text-sm">
                  {step.title}
                </h4>
                <p className="text-slate-500 text-sm mt-0.5 leading-relaxed">
                  {step.text}
                </p>
              </div>
            </div>
          ))}
        </div>
      );

    case "prompt":
      return (
        <div key={i} className="my-6 relative group/prompt">
          <div className="flex items-start gap-3 p-4 rounded-lg border-2 border-dashed border-violet-300 bg-violet-50/60">
            <Sparkles className="w-4 h-4 text-violet-400 mt-0.5 flex-shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-[10px] font-semibold text-violet-400 uppercase tracking-wider mb-1">
                Prompt — not published
              </p>
              <p className="text-sm text-violet-800 leading-relaxed whitespace-pre-wrap">
                {editable ? (
                  <EditableText
                    text={block.text || ""}
                    index={i}
                    field="text"
                    onInlineEdit={onInlineEdit}
                  />
                ) : (
                  block.text
                )}
              </p>
            </div>
            {editable && onRemoveBlock && (
              <button
                type="button"
                onClick={() => onRemoveBlock(i)}
                className="flex-shrink-0 p-1 text-violet-300 hover:text-red-500 transition-colors
                           opacity-0 group-hover/prompt:opacity-100"
                title="Remove prompt"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      );

    case "tool-link":
      return (
        <div key={i} className="my-6 p-4 bg-slate-50 rounded-lg border border-slate-200 flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-blue-50 flex items-center justify-center flex-shrink-0 text-blue-600">
            {block.icon ? <span className="text-lg">{block.icon}</span> : <Wrench className="w-4 h-4" />}
          </div>
          <div className="min-w-0">
            <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider mb-0.5">
              {editable ? (
                <EditableText text={block.label || "Free Tool"} index={i} field="label" onInlineEdit={onInlineEdit} />
              ) : (
                block.label || "Free Tool"
              )}
            </p>
            <p className="font-semibold text-blue-700">
              {editable ? (
                <EditableText text={block.linkText || ""} index={i} field="linkText" onInlineEdit={onInlineEdit} />
              ) : (
                block.linkText
              )}{" "}
              &rarr;
            </p>
            <div className="mt-1">
              <SiteLink path={block.href || ""} />
            </div>
          </div>
        </div>
      );

    case "related-link":
      return (
        <RelatedLinkBlock key={i} block={block} i={i} editable={editable} onInlineEdit={onInlineEdit} />
      );

    case "neighborhood-card":
      return (
        <div key={i} className="my-8 rounded-lg border border-slate-200 overflow-hidden">
          <div className="bg-slate-800 text-white px-5 py-3">
            <h3 className="font-bold">{block.name}</h3>
            {block.subtitle && <p className="text-white/70 text-sm mt-0.5">{block.subtitle}</p>}
          </div>
          <div className="p-5">
            {block.stats?.length > 0 && (
              <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                {block.stats.map((stat, j) => (
                  <div key={j}>
                    <div className="font-bold text-slate-800 text-sm">{stat.value}</div>
                    <div className="text-xs text-slate-500">{stat.label}</div>
                  </div>
                ))}
              </div>
            )}
            {block.tags?.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-3 mt-3 border-t border-slate-100">
                {block.tags.map((tag, j) => (
                  <span key={j} className="text-xs bg-slate-100 px-2.5 py-0.5 rounded-full text-slate-600">
                    {tag}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      );

    case "timeline": {
      const items = (block.items || []).map(coerceItem);
      return (
        <div key={i} className="my-8 space-y-4">
          {items.map((item, j) => (
            <div key={j} className="flex gap-3 items-start">
              <div className="flex flex-col items-center flex-shrink-0 self-stretch">
                <div className="w-2.5 h-2.5 bg-blue-500 rounded-full mt-1" />
                {j < items.length - 1 && <div className="w-0.5 flex-1 bg-blue-100 mt-1" />}
              </div>
              <div className="pb-1">
                {item.year && <div className="text-sm font-bold text-slate-800">{item.year}</div>}
                <p className="text-slate-600 text-sm mt-0.5 leading-relaxed">{item.text}</p>
              </div>
            </div>
          ))}
        </div>
      );
    }

    case "chart":
      return (
        <figure key={i} className="my-8 p-5 bg-white rounded-lg border border-slate-200">
          {block.title && <h4 className="text-center font-bold text-slate-800 mb-3 text-sm">{block.title}</h4>}
          <div
            dangerouslySetInnerHTML={{
              __html: DOMPurify.sanitize(block.svg || "", { USE_PROFILES: { svg: true, svgFilters: true } }),
            }}
          />
          {block.source && <figcaption className="text-center text-xs text-slate-400 mt-2">{block.source}</figcaption>}
        </figure>
      );

    case "video": {
      const id = youtubeId(block);
      return (
        <figure key={i} className="my-8">
          {block.title && <p className="font-semibold text-slate-800 text-sm mb-2">{block.title}</p>}
          {id ? (
            <div className="aspect-video rounded-lg overflow-hidden bg-slate-100">
              <iframe
                src={`https://www.youtube-nocookie.com/embed/${id}`}
                title={block.title || "Video"}
                className="w-full h-full"
                allow="accelerometer; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                loading="lazy"
              />
            </div>
          ) : (
            <a href={block.src} target="_blank" rel="noopener noreferrer" className="text-sm text-blue-600 hover:underline break-all">
              {block.src}
            </a>
          )}
          {block.caption && <figcaption className="text-xs text-slate-500 mt-2">{block.caption}</figcaption>}
        </figure>
      );
    }

    default: {
      const fields = Object.entries(block).filter(
        ([k, v]) => k !== "type" && (typeof v === "string" || typeof v === "number")
      );
      return (
        <div key={i} className="my-4 p-3 bg-slate-50 border border-slate-200 rounded-lg text-sm">
          <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider mb-1">
            {block.type || "block"} &middot; no preview in the CMS, saved as-is
          </p>
          {fields.length > 0 ? (
            <dl className="space-y-0.5">
              {fields.map(([k, v]) => (
                <div key={k} className="flex gap-2">
                  <dt className="font-mono text-xs text-slate-400 flex-shrink-0">{k}</dt>
                  <dd className="text-slate-600 break-words min-w-0">{String(v)}</dd>
                </div>
              ))}
            </dl>
          ) : null}
        </div>
      );
    }
  }
}
