import { app } from "../../scripts/app.js";
import { api } from "../../scripts/api.js";

const MEDIA_EXTS = {
    image: [".png", ".jpg", ".jpeg", ".webp", ".bmp", ".gif"],
    doc: [".txt", ".md", ".csv", ".json", ".log", ".yaml", ".yml", ".xml", ".pdf"],
    video: [".mp4", ".webm", ".mov", ".mkv", ".avi", ".m4v"],
    audio: [".wav", ".mp3", ".flac", ".ogg", ".m4a", ".aac"],
};

const TEXT_DOC_EXTS = [".txt", ".md", ".csv", ".json", ".log", ".yaml", ".yml", ".xml"];

function removeExtraNoteInputSlot(node) {
    if (!Array.isArray(node.inputs)) {
        return;
    }
    for (let i = node.inputs.length - 1; i >= 0; i--) {
        if (node.inputs[i]?.name === "note") {
            node.removeInput(i);
        }
    }
}

function appendToNoteWidget(node, lineToInsert) {
    const noteWidget = node.widgets?.find((w) => w.name === "note");
    if (!noteWidget || !lineToInsert) {
        return;
    }
    const current = typeof noteWidget.value === "string" ? noteWidget.value : "";
    const sep = current.length === 0 ? "" : current.endsWith("\n") ? "" : "\n";
    const updated = `${current}${sep}${lineToInsert}`;
    noteWidget.value = updated;
    if (noteWidget.inputEl) {
        noteWidget.inputEl.value = updated;
        noteWidget.inputEl.dispatchEvent(new Event("input", { bubbles: true }));
    }
    if (noteWidget.callback) {
        noteWidget.callback(updated);
    }
    app.canvas?.setDirty(true, true);
}

function formatNow() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function pickLocalFile(acceptExts, readText = false) {
    return new Promise((resolve) => {
        const input = document.createElement("input");
        input.type = "file";
        input.accept = acceptExts.join(",");
        input.style.display = "none";
        input.addEventListener("change", () => {
            const file = input.files?.[0];
            input.remove();
            if (!file) {
                resolve({ name: "", ext: "", textContent: "" });
                return;
            }
            const ext = "." + (file.name.split(".").pop() || "").toLowerCase();
            if (readText && TEXT_DOC_EXTS.includes(ext)) {
                const reader = new FileReader();
                reader.onload = () =>
                    resolve({
                        name: file.name,
                        ext,
                        textContent: typeof reader.result === "string" ? reader.result : "",
                    });
                reader.onerror = () => resolve({ name: file.name, ext, textContent: "" });
                reader.readAsText(file, "utf-8");
            } else {
                resolve({ name: file.name, ext, textContent: "" });
            }
        });
        document.body.appendChild(input);
        input.click();
    });
}

async function importToBackendAssets(kind, filename) {
    try {
        const res = await api.fetchApi("/notelink/import", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ kind, filename }),
        });
        if (!res.ok) {
            return { rel_path: `assets/${kind}/${filename}`, exists: false, view_url: "" };
        }
        return await res.json();
    } catch {
        return { rel_path: `assets/${kind}/${filename}`, exists: false, view_url: "" };
    }
}

function getItemsList(node) {
    node.properties = node.properties || {};
    if (!Array.isArray(node.properties.noteLinkItems)) {
        node.properties.noteLinkItems = [];
    }
    return node.properties.noteLinkItems;
}

function ensureAlertBanner(node) {
    if (node._noteLinkAlertBox) {
        return node._noteLinkAlertBox;
    }

    const box = document.createElement("div");
    box.style.cssText = [
        "display: none",
        "margin: 4px 0",
        "padding: 7px 9px",
        "border-radius: 6px",
        "background: #450a0a",
        "border: 1px solid #ef4444",
        "color: #fecaca",
        "font-size: 11px",
        "line-height: 1.4",
    ].join(";");

    const noteWidget = node.widgets?.find((w) => w.name === "note");
    const anchorEl = noteWidget?.inputEl?.parentElement || noteWidget?.inputEl;
    if (anchorEl && anchorEl.parentElement) {
        anchorEl.parentElement.insertBefore(box, anchorEl);
    }

    node._noteLinkAlertBox = box;
    return box;
}

async function validateWorkflowPaths(node) {
    const items = getItemsList(node);
    const fileItems = items.filter((it) => typeof it.relPath === "string" && it.relPath.startsWith("assets/"));
    const banner = ensureAlertBanner(node);

    if (!fileItems.length) {
        banner.style.display = "none";
        banner.innerHTML = "";
        return;
    }

    const paths = fileItems.map((it) => it.relPath);
    try {
        const res = await api.fetchApi("/notelink/check", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ paths }),
        });
        if (!res.ok) return;
        const data = await res.json();
        const missingSet = new Set(data.missing || []);

        fileItems.forEach((it) => {
            it.missing = missingSet.has(it.relPath);
            if (!it.missing && !it.src) {
                it.src = `/notelink/asset?path=${encodeURIComponent(it.relPath)}`;
            }
        });

        if (missingSet.size > 0) {
            const listHtml = [...missingSet]
                .map((p) => `<div>• <code>${p}</code></div>`)
                .join("");
            banner.innerHTML = `<div style="font-weight:700;margin-bottom:3px;">Thiếu file trong thư mục NoteLink:</div>${listHtml}`;
            banner.style.display = "block";
        } else {
            banner.style.display = "none";
            banner.innerHTML = "";
        }

        renderAttachments(node);
    } catch {
        // Bỏ qua nếu server chưa sẵn sàng
    }
}

function ensureAttachmentsContainer(node) {
    if (node._noteLinkAttachmentsBox) {
        return node._noteLinkAttachmentsBox;
    }

    const box = document.createElement("div");
    box.style.cssText = [
        "display: none",
        "flex-direction: column",
        "gap: 6px",
        "margin: 6px 0 2px 0",
        "max-height: 260px",
        "overflow-y: auto",
        "padding-right: 2px",
    ].join(";");
    box.addEventListener("pointerdown", (e) => e.stopPropagation());
    box.addEventListener("wheel", (e) => e.stopPropagation(), { passive: true });

    const noteWidget = node.widgets?.find((w) => w.name === "note");
    const anchorEl = noteWidget?.inputEl?.parentElement || noteWidget?.inputEl;
    if (anchorEl && anchorEl.parentElement) {
        anchorEl.parentElement.insertBefore(box, anchorEl.nextSibling);
    } else if (typeof node.addDOMWidget === "function") {
        node.addDOMWidget("notelink_attachments", "div", box);
    }

    node._noteLinkAttachmentsBox = box;
    return box;
}

function renderAttachments(node) {
    const box = ensureAttachmentsContainer(node);
    const items = getItemsList(node);
    box.innerHTML = "";

    if (!items.length) {
        box.style.display = "none";
        app.canvas?.setDirty(true, true);
        return;
    }

    box.style.display = "flex";

    items.forEach((item, idx) => {
        const isMissing = Boolean(item.missing);
        const card = document.createElement("div");
        card.style.cssText = [
            `border: 1px solid ${isMissing ? "#dc2626" : "#374151"}`,
            "border-radius: 6px",
            `background: ${isMissing ? "#261012" : "#12151c"}`,
            "padding: 6px 8px",
            "color: #e5e7eb",
            "font-size: 12px",
        ].join(";");

        const header = document.createElement("div");
        header.style.cssText = [
            "display: flex",
            "align-items: center",
            "justify-content: space-between",
            "gap: 6px",
        ].join(";");

        const titleWrap = document.createElement("div");
        titleWrap.style.cssText = [
            "min-width: 0",
            "flex: 1",
            "overflow: hidden",
            "text-overflow: ellipsis",
            "white-space: nowrap",
        ].join(";");

        const badge = document.createElement("span");
        badge.textContent = `[${item.typeLabel}] `;
        badge.style.cssText = `color: ${isMissing ? "#f87171" : "#93c5fd"}; font-weight: 600;`;

        const pathSpan = document.createElement("span");
        pathSpan.textContent = item.relPath || item.value || "";
        pathSpan.title = item.relPath || item.value || "";
        pathSpan.style.cssText = `color: ${isMissing ? "#fca5a5" : "#f3f4f6"};`;

        titleWrap.appendChild(badge);
        titleWrap.appendChild(pathSpan);

        const actions = document.createElement("div");
        actions.style.cssText = "display: flex; gap: 4px; flex-shrink: 0;";

        const toggleBtn = document.createElement("button");
        toggleBtn.type = "button";
        toggleBtn.textContent = item.expanded ? "Ẩn" : "Xem";
        toggleBtn.style.cssText = [
            "padding: 2px 8px",
            "border-radius: 4px",
            "border: 1px solid #4b5563",
            "background: #1f2937",
            "color: #f9fafb",
            "font-size: 11px",
            "cursor: pointer",
        ].join(";");
        toggleBtn.addEventListener("click", (e) => {
            e.preventDefault();
            e.stopPropagation();
            item.expanded = !item.expanded;
            renderAttachments(node);
        });

        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.textContent = "×";
        delBtn.title = "Xóa mục này";
        delBtn.style.cssText = [
            "padding: 2px 7px",
            "border-radius: 4px",
            "border: 1px solid #7f1d1d",
            "background: #450a0a",
            "color: #fecaca",
            "font-size: 11px",
            "font-weight: 700",
            "cursor: pointer",
        ].join(";");
        delBtn.addEventListener("click", (e) => {
            e.preventDefault();
            e.stopPropagation();
            items.splice(idx, 1);
            renderAttachments(node);
            validateWorkflowPaths(node);
        });

        actions.appendChild(toggleBtn);
        actions.appendChild(delBtn);

        header.appendChild(titleWrap);
        header.appendChild(actions);
        card.appendChild(header);

        if (item.expanded) {
            const body = document.createElement("div");
            body.style.cssText = [
                "margin-top: 6px",
                "padding-top: 6px",
                "border-top: 1px solid #262f3f",
                "display: flex",
                "flex-direction: column",
                "gap: 6px",
            ].join(";");

            const pathRow = document.createElement("div");
            pathRow.style.cssText = [
                "font-size: 11px",
                `color: ${isMissing ? "#f87171" : "#9ca3af"}`,
                "word-break: break-all",
            ].join(";");
            pathRow.textContent = isMissing
                ? `THIẾU FILE: ${item.relPath || item.value || ""}`
                : `Đường dẫn: ${item.relPath || item.value || ""}`;
            body.appendChild(pathRow);

            if (!isMissing && item.kind === "image" && item.src) {
                const img = document.createElement("img");
                img.src = item.src;
                img.style.cssText = [
                    "max-width: 100%",
                    "max-height: 180px",
                    "object-fit: contain",
                    "border-radius: 4px",
                    "background: #0b0d12",
                ].join(";");
                body.appendChild(img);
            } else if (!isMissing && item.kind === "video" && item.src) {
                const video = document.createElement("video");
                video.src = item.src;
                video.controls = true;
                video.style.cssText = [
                    "max-width: 100%",
                    "max-height: 180px",
                    "border-radius: 4px",
                    "background: #0b0d12",
                ].join(";");
                body.appendChild(video);
            } else if (!isMissing && item.kind === "audio" && item.src) {
                const audio = document.createElement("audio");
                audio.src = item.src;
                audio.controls = true;
                audio.style.cssText = "width: 100%; height: 32px;";
                body.appendChild(audio);
            } else if (item.kind === "doc") {
                const docView = document.createElement("pre");
                docView.textContent =
                    item.textContent || "(Chỉ lưu đường dẫn tài liệu trong thư mục NoteLink/assets/doc)";
                docView.style.cssText = [
                    "margin: 0",
                    "padding: 6px",
                    "max-height: 140px",
                    "overflow: auto",
                    "border-radius: 4px",
                    "background: #0b0d12",
                    "color: #d1d5db",
                    "font-size: 11px",
                    "white-space: pre-wrap",
                    "word-break: break-word",
                ].join(";");
                body.appendChild(docView);
            }

            card.appendChild(body);
        }

        box.appendChild(card);
    });

    app.canvas?.setDirty(true, true);
}

async function addAssetItem(node, kind, typeLabel, rawName, textContent = "") {
    const clean = (rawName || "").trim();
    if (!clean) return;

    const imported = await importToBackendAssets(kind, clean);
    const relPath = imported.rel_path || `assets/${kind}/${clean}`;
    const missing = imported.exists === false;

    const items = getItemsList(node);
    items.push({
        kind,
        typeLabel,
        relPath,
        value: clean,
        src: imported.view_url || "",
        textContent,
        missing,
        expanded: true,
    });

    renderAttachments(node);
    validateWorkflowPaths(node);
    appendToNoteWidget(node, `[${typeLabel}] ${relPath}`);
}

async function handleImageInsert(node) {
    const picked = await pickLocalFile(MEDIA_EXTS.image, false);
    if (picked.name) {
        await addAssetItem(node, "image", "Hình ảnh", picked.name);
        return;
    }
    const manual = window.prompt("Nhập tên hoặc đường dẫn file ảnh:", "");
    if (manual && manual.trim()) {
        await addAssetItem(node, "image", "Hình ảnh", manual.trim());
    }
}

async function handleDocInsert(node) {
    const picked = await pickLocalFile(MEDIA_EXTS.doc, true);
    if (picked.name) {
        await addAssetItem(node, "doc", "Tài liệu", picked.name, picked.textContent);
        return;
    }
    const manual = window.prompt("Nhập tên hoặc đường dẫn tài liệu:", "");
    if (manual && manual.trim()) {
        await addAssetItem(node, "doc", "Tài liệu", manual.trim());
    }
}

async function handleMediaInsert(node, kind, label) {
    const picked = await pickLocalFile(MEDIA_EXTS[kind], false);
    if (picked.name) {
        await addAssetItem(node, kind, label, picked.name);
        return;
    }
    const manual = window.prompt(`Nhập tên hoặc đường dẫn ${label}:`, "");
    if (manual && manual.trim()) {
        await addAssetItem(node, kind, label, manual.trim());
    }
}

function handleTimeInsert(node) {
    const nowStr = formatNow();
    const items = getItemsList(node);
    items.push({
        kind: "time",
        typeLabel: "Thời gian",
        relPath: nowStr,
        value: nowStr,
        missing: false,
        expanded: true,
    });
    renderAttachments(node);
    appendToNoteWidget(node, `[Thời gian] ${nowStr}`);
}

function handleMapInsert(node) {
    const loc = (window.prompt("Nhập vị trí / tọa độ / link bản đồ:", "") || "").trim();
    if (!loc) return;
    const items = getItemsList(node);
    items.push({
        kind: "map",
        typeLabel: "Bản đồ",
        relPath: loc,
        value: loc,
        missing: false,
        expanded: true,
    });
    renderAttachments(node);
    appendToNoteWidget(node, `[Bản đồ] ${loc}`);
}

function ensureBottomButtonBar(node) {
    if (node._noteLinkBottomBar) {
        return;
    }

    const bar = document.createElement("div");
    bar.style.cssText = [
        "display: grid",
        "grid-template-columns: repeat(3, minmax(0, 1fr))",
        "gap: 6px",
        "padding: 6px 2px 2px 2px",
        "box-sizing: border-box",
        "width: 100%",
    ].join(";");

    const buttons = [
        { text: "Hình ảnh", onClick: () => handleImageInsert(node) },
        { text: "Tài liệu", onClick: () => handleDocInsert(node) },
        { text: "Video", onClick: () => handleMediaInsert(node, "video", "Video") },
        { text: "Âm thanh", onClick: () => handleMediaInsert(node, "audio", "Âm thanh") },
        { text: "Thời gian", onClick: () => handleTimeInsert(node) },
        { text: "Bản đồ", onClick: () => handleMapInsert(node) },
    ];

    for (const item of buttons) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.textContent = item.text;
        btn.style.cssText = [
            "height: 28px",
            "padding: 0 6px",
            "border-radius: 5px",
            "border: 1px solid #4b556b",
            "background: #2f3545",
            "color: #f8fafc",
            "font-size: 12px",
            "font-weight: 600",
            "cursor: pointer",
            "white-space: nowrap",
            "overflow: hidden",
            "text-overflow: ellipsis",
        ].join(";");
        btn.addEventListener("pointerdown", (e) => e.stopPropagation());
        btn.addEventListener("click", (e) => {
            e.preventDefault();
            e.stopPropagation();
            item.onClick();
        });
        bar.appendChild(btn);
    }

    if (typeof node.addDOMWidget === "function") {
        node.addDOMWidget("notelink_actions", "div", bar);
    } else {
        const noteWidget = node.widgets?.find((w) => w.name === "note");
        const anchorEl = noteWidget?.inputEl?.parentElement || noteWidget?.inputEl;
        if (anchorEl && anchorEl.parentElement) {
            anchorEl.parentElement.appendChild(bar);
        }
    }

    node._noteLinkBottomBar = bar;
}

app.registerExtension({
    name: "ComfyUI.NoteLink.BoardNote",

    async beforeRegisterNodeDef(nodeType, nodeData) {
        if (nodeData.name === "NoteLink_BoardNote") {
            const origCreated = nodeType.prototype.onNodeCreated;
            nodeType.prototype.onNodeCreated = function () {
                if (origCreated) {
                    origCreated.apply(this, arguments);
                }
                removeExtraNoteInputSlot(this);
                this.size = [380, 400];
                this.color = "#2b2d36";
                this.bgcolor = "#18191f";
                this.resizable = true;
                requestAnimationFrame(() => {
                    ensureAlertBanner(this);
                    ensureAttachmentsContainer(this);
                    ensureBottomButtonBar(this);
                    renderAttachments(this);
                    validateWorkflowPaths(this);
                });
            };

            const origConfigure = nodeType.prototype.onConfigure;
            nodeType.prototype.onConfigure = function () {
                if (origConfigure) {
                    origConfigure.apply(this, arguments);
                }
                removeExtraNoteInputSlot(this);
                requestAnimationFrame(() => {
                    ensureAlertBanner(this);
                    ensureAttachmentsContainer(this);
                    ensureBottomButtonBar(this);
                    renderAttachments(this);
                    validateWorkflowPaths(this);
                });
            };

            const origExecuted = nodeType.prototype.onExecuted;
            nodeType.prototype.onExecuted = function () {
                if (origExecuted) {
                    origExecuted.apply(this, arguments);
                }
                validateWorkflowPaths(this);
            };
        }
    },
});