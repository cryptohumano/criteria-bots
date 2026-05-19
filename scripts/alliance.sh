#!/usr/bin/env bash
# Cola de leads de alianzas (Peranto Alianzas)
set -euo pipefail
cd "$(dirname "$0")/.."

LEADS_FILE=".data/alliance-leads.json"
HOST="${PERANTO_HOST:-http://localhost:3000}"
AGENT_ID="${PERANTO_AGENT_ID:-}"

if [[ -z "$AGENT_ID" ]] && [[ -f .eliza/config.json ]]; then
  AGENT_ID="$(python3 -c "import json; print(json.load(open('.eliza/config.json')).get('agents',[{}])[0].get('id',''))" 2>/dev/null || true)"
fi

API="${HOST}/api/agents/${AGENT_ID}/plugins/peranto-alliances/leads"

cmd="${1:-pending}"

case "$cmd" in
  pending|list)
    if [[ -f "$LEADS_FILE" ]]; then
      python3 - <<'PY'
import json
from pathlib import Path
leads = json.loads(Path(".data/alliance-leads.json").read_text())
open_ = [l for l in leads if l.get("status") in ("new", "reviewed", "contact_drafted")]
print(f"{len(open_)} lead(s) en cola:\n")
for l in open_[:30]:
    print(f"• [{l.get('criteria_fit')}] {l.get('id')} — {l.get('org')}")
    print(f"  {l.get('problem_signal','')[:90]}…")
    print(f"  {l.get('url')}\n")
PY
    else
      echo "(sin $LEADS_FILE — ejecuta RUN_MX_ALLIANCE_SCAN en el agente Peranto Alianzas)"
    fi
    ;;
  api)
    curl -sS "${API}" | python3 -m json.tool
    ;;
  sources|count)
    python3 - <<'PY'
import json
from pathlib import Path

P1 = {"unam_posgrado","unam_dgapa","uam_investigacion","ipn","colmex","cide","conahcyt_convocatorias","snii","itesm_investigacion"}
P2 = {"anuies","conahcyt","sep","uam","udg_investigacion","chapingo_dgips","uaeh_colpos"}

def pri(s):
    if s["id"] in P1: return "P1"
    if s["id"] in P2: return "P2"
    if s.get("sector") in ("civico","osc"): return "P3"
    if s.get("sector") == "gobierno": return "P2"
    return "P3"

c = json.loads(Path("config/alliance-sources-mx.json").read_text())
sources = sorted(c["sources"], key=lambda s: (pri(s), s["sector"], s["id"]))
print(f"Catálogo MX: {len(sources)} fuentes\n")
for s in sources:
    print(f"  • [{pri(s)}] [{s['sector']}] {s['name']}\n    {s['url']}")
PY
    ;;
  scan-log|diag)
    if [[ -f .data/alliance-scan-last.json ]]; then
      python3 -m json.tool .data/alliance-scan-last.json
    else
      echo "(sin .data/alliance-scan-last.json — ejecuta escaneo en Peranto Alianzas)"
    fi
    ;;
  *)
    echo "Uso: $0 pending|list|api|sources|scan-log"
    exit 1
    ;;
esac
