#!/usr/bin/env bash
# Cola de aprobación Peranto Growth — operación manual (sin n8n)
set -euo pipefail
cd "$(dirname "$0")/.."

HOST="${PERANTO_HOST:-http://localhost:3000}"
AGENT="${PERANTO_AGENT_ID:-}"
QUEUE_FILE=".data/approval-queue.json"
EXPORT_DIR=".data/exports"

if [[ -z "$AGENT" ]] && curl -sf "$HOST/api/agents" &>/dev/null; then
  AGENT=$(curl -sf "$HOST/api/agents" | sed -n 's/.*"id":"\([^"]*\)".*/\1/p' | head -1)
fi

BASE=""
Q=""
if [[ -n "$AGENT" ]]; then
  BASE="$HOST/api/agents/$AGENT/plugins/peranto-growth/approval"
  Q="agentId=$AGENT"
fi

cmd="${1:-pending}"
id="${2:-}"

py_read_item() {
  python3 - "$id" "$QUEUE_FILE" <<'PY'
import json, sys
from pathlib import Path
item_id, path = sys.argv[1], Path(sys.argv[2])
if not path.exists():
    sys.exit(2)
queue = json.loads(path.read_text())
item = next((i for i in queue if i.get("id") == item_id), None)
if not item:
    sys.exit(1)
print(json.dumps(item))
PY
}

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"

py_format_item() {
  python3 "$SCRIPT_DIR/approval_format.py"
}

py_list_pending() {
  python3 - "$QUEUE_FILE" <<'PY'
import json, sys
from pathlib import Path
path = Path(sys.argv[1])
if not path.exists():
    print("(cola vacía — genera un pack con QUEUE_SOCIAL_PACK en Eliza)")
    sys.exit(0)
queue = json.loads(path.read_text())
pending = [i for i in queue if i.get("status") == "pending"]
if not pending:
    print("(0 pendientes)")
    sys.exit(0)
for i in pending:
    title = i.get("title", "")[:65]
    print(f"{i['id']}  [{i['type']:14}]  {title}")
print(f"\n({len(pending)} pendientes) — show: ./scripts/approval.sh show <id>")
PY
}

py_export_item() {
  python3 - "$id" "$EXPORT_DIR" "$QUEUE_FILE" <<'PY'
import json, re, sys
from pathlib import Path

item_id, out_dir, queue_path = sys.argv[1], Path(sys.argv[2]), Path(sys.argv[3])
queue = json.loads(queue_path.read_text())
item = next((i for i in queue if i.get("id") == item_id), None)
if not item:
    sys.exit(1)

out_dir.mkdir(parents=True, exist_ok=True)
t = item["type"]
safe = re.sub(r"[^\w.-]+", "_", item["title"][:40]).strip("_") or "draft"
ext = "html" if t == "ghost_draft" else "txt"
path = out_dir / f"{t}-{safe}-{item_id[-8:]}.{ext}"

body = item["body"]
if t == "x_thread":
    tweets = [p.strip() for p in body.split("\n---\n") if p.strip()]
    lines = [f"# {item['title']}\n"]
    for i, tweet in enumerate(tweets, 1):
        lines.append(f"## Tweet {i}\n{tweet}\n")
    body = "\n".join(lines)
elif t == "tiktok_script":
    try:
        data = json.loads(body)
        body = json.dumps(data, indent=2, ensure_ascii=False)
    except json.JSONDecodeError:
        pass

path.write_text(f"# {item['title']}\n# id: {item_id}\n# type: {t}\n\n{body}", encoding="utf-8")
print(path)
PY
}

case "$cmd" in
  pending)
    py_list_pending
    ;;
  show)
    [[ -n "$id" ]] || { echo "Uso: $0 show <id>" >&2; exit 1; }
    if py_read_item 2>/dev/null | py_format_item; then
      :
    elif [[ -n "$BASE" ]] && curl -sf "$BASE/$id?$Q" | python3 -c "import json,sys; print(json.dumps(json.load(sys.stdin)['item']))" | py_format_item; then
      :
    else
      echo "Ítem no encontrado: $id" >&2
      exit 1
    fi
    ;;
  export)
    [[ -n "$id" ]] || { echo "Uso: $0 export <id>" >&2; exit 1; }
    if ! py_export_item; then
      echo "Ítem no encontrado: $id" >&2
      exit 1
    fi
    echo "Exportado → ver ruta arriba"
    ;;
  export-pending)
    mkdir -p "$EXPORT_DIR"
    ids=$(python3 - "$QUEUE_FILE" <<'PY'
import json, sys
from pathlib import Path
q = json.loads(Path(sys.argv[1]).read_text())
print("\n".join(i["id"] for i in q if i.get("status") == "pending"))
PY
)
    [[ -n "$ids" ]] || { echo "(nada pendiente)"; exit 0; }
    while IFS= read -r iid; do
      id="$iid" py_export_item
    done <<< "$ids"
    echo "Listo en $EXPORT_DIR/"
    ;;
  approve|push-ghost|reject)
    [[ -n "$id" ]] || { echo "Uso: $0 $cmd <id>" >&2; exit 1; }
    [[ -n "$BASE" ]] || {
      echo "Arranca elizaos dev (o exporta PERANTO_AGENT_ID) para $cmd." >&2
      exit 1
    }
    case "$cmd" in
      approve)
        curl -sS -X POST "$BASE/$id/approve?$Q" | python3 -m json.tool 2>/dev/null || curl -sS -X POST "$BASE/$id/approve?$Q"
        ;;
      push-ghost)
        curl -sS -X POST "$BASE/$id/push-ghost?$Q" | python3 -m json.tool 2>/dev/null || curl -sS -X POST "$BASE/$id/push-ghost?$Q"
        ;;
      reject)
        curl -sf -X POST "$BASE/$id/reject?$Q"
        ;;
    esac
    echo
    ;;
  *)
    cat <<EOF >&2
Uso: $0 <comando> [id]

Revisión (sin servidor — lee .data/approval-queue.json):
  pending              Lista compacta de pendientes
  show <id>            Ver borrador formateado
  export <id>          Guardar en $EXPORT_DIR/
  export-pending       Exportar todos los pendientes

Publicación (requiere elizaos dev):
  approve <id>         Aprobar (Ghost → draft automático)
  push-ghost <id>      Solo subir borrador Ghost
  reject <id>          Rechazar

Agent: ${AGENT:-no detectado}
EOF
    exit 1
    ;;
esac
