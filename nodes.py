import os
import shutil
import folder_paths


class AnyType(str):
    def __ne__(self, __value: object) -> bool:
        return False


ANY = AnyType("*")

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
ASSETS_ROOT = os.path.join(BASE_DIR, "assets")

SUBDIR_MAP = {
    "image": "image",
    "doc": "doc",
    "video": "video",
    "audio": "audio",
}


def _ensure_assets_dirs() -> None:
    os.makedirs(ASSETS_ROOT, exist_ok=True)
    for sub in SUBDIR_MAP.values():
        os.makedirs(os.path.join(ASSETS_ROOT, sub), exist_ok=True)


def _safe_rel_asset_path(rel_path: str) -> str | None:
    if not isinstance(rel_path, str) or not rel_path.strip():
        return None
    normalized = rel_path.strip().replace("\\", "/")
    if os.path.isabs(normalized) or normalized.startswith("/"):
        return None
    full_path = os.path.abspath(os.path.join(BASE_DIR, normalized))
    base_abs = os.path.abspath(BASE_DIR)
    if os.path.commonpath([base_abs, full_path]) != base_abs:
        return None
    return full_path


def _find_source_file(filename: str) -> str | None:
    if not filename:
        return None
    if os.path.isfile(filename):
        return filename

    candidates = [
        os.path.join(folder_paths.get_input_directory(), filename),
        os.path.join(folder_paths.get_output_directory(), filename),
    ]
    for path in candidates:
        if os.path.isfile(path):
            return path
    return None


def import_file_to_assets(kind: str, filename: str) -> dict:
    _ensure_assets_dirs()
    sub = SUBDIR_MAP.get(kind, "doc")
    clean_name = os.path.basename(filename or "").strip()
    if not clean_name:
        return {"ok": False, "error": "Tên file trống"}

    target_dir = os.path.join(ASSETS_ROOT, sub)
    target_full = os.path.join(target_dir, clean_name)

    if not os.path.exists(target_full):
        src = _find_source_file(filename)
        if src:
            try:
                shutil.copy2(src, target_full)
            except OSError as exc:
                return {"ok": False, "error": f"Không copy được file: {exc}"}

    rel_path = f"assets/{sub}/{clean_name}"
    exists = os.path.isfile(target_full)
    return {
        "ok": True,
        "rel_path": rel_path,
        "exists": exists,
        "view_url": f"/notelink/asset?path={rel_path}" if exists else "",
    }


def check_asset_paths(paths: list[str]) -> dict:
    _ensure_assets_dirs()
    existing = []
    missing = []
    for p in paths or []:
        full = _safe_rel_asset_path(p)
        if full and os.path.isfile(full):
            existing.append(p)
        else:
            missing.append(p)
    return {"existing": existing, "missing": missing}


# Đăng ký route HTTP nhẹ cho ComfyUI server để xem file trong NoteLink/assets/
try:
    from aiohttp import web
    from server import PromptServer

    routes = PromptServer.instance.routes

    @routes.get("/notelink/asset")
    async def get_notelink_asset(request):
        rel_path = request.query.get("path", "")
        full = _safe_rel_asset_path(rel_path)
        if not full or not os.path.isfile(full):
            return web.Response(status=404, text="File not found")
        return web.FileResponse(full)

    @routes.post("/notelink/import")
    async def post_notelink_import(request):
        try:
            data = await request.json()
        except Exception:
            return web.json_response({"ok": False, "error": "Invalid JSON"}, status=400)
        kind = data.get("kind", "doc")
        filename = data.get("filename", "")
        result = import_file_to_assets(kind, filename)
        return web.json_response(result)

    @routes.post("/notelink/check")
    async def post_notelink_check(request):
        try:
            data = await request.json()
        except Exception:
            return web.json_response({"ok": False, "error": "Invalid JSON"}, status=400)
        paths = data.get("paths", [])
        result = check_asset_paths(paths)
        return web.json_response({"ok": True, **result})
except Exception:
    pass


class BoardNote:
    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {
                "note": (
                    "STRING",
                    {
                        "multiline": True,
                        "default": "",
                        "placeholder": "Nhập ghi chú tự do...",
                    },
                ),
            },
            "optional": {
                "in": (ANY,),
            },
        }

    RETURN_TYPES = (ANY,)
    RETURN_NAMES = ("out",)
    FUNCTION = "process"
    CATEGORY = "NoteLink"
    OUTPUT_NODE = False

    def process(self, note="", **kwargs):
        incoming = kwargs.get("in", None)
        return (incoming if incoming is not None else note,)


NODE_CLASS_MAPPINGS = {
    "NoteLink_BoardNote": BoardNote,
}

NODE_DISPLAY_NAME_MAPPINGS = {
    "NoteLink_BoardNote": "BoardNote",
}