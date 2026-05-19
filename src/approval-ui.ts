/** HTML embebido para el panel de cola de aprobación en ElizaOS UI (iframe). */
export function buildApprovalUiHtml(opts: { agentId: string; apiBase: string }): string {
  const { agentId, apiBase } = opts;
  const config = JSON.stringify({ agentId, apiBaseHint: apiBase });

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Cola de aprobación — Peranto Growth</title>
  <style>
    :root {
      --bg: #111;
      --card: #1a1a1a;
      --border: #2e2e2e;
      --text: #eee;
      --muted: #999;
      --primary: #e85d04;
      --primary-hover: #f48c06;
      --danger: #dc3545;
      --ok: #2d9d4f;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 13px;
      background: var(--bg);
      color: var(--text);
      line-height: 1.45;
    }
    .wrap { padding: 12px; max-width: 900px; margin: 0 auto; }
    h1 { font-size: 15px; font-weight: 600; margin: 0 0 4px; }
    .sub { color: var(--muted); font-size: 12px; margin-bottom: 12px; }
    .toolbar { display: flex; gap: 8px; align-items: center; margin-bottom: 12px; flex-wrap: wrap; }
    button, .btn {
      cursor: pointer;
      border: 1px solid var(--border);
      background: var(--card);
      color: var(--text);
      padding: 6px 10px;
      border-radius: 6px;
      font: inherit;
    }
    button:hover { border-color: var(--muted); }
    button.primary { background: var(--primary); border-color: var(--primary); color: #fff; }
    button.primary:hover { background: var(--primary-hover); }
    button.danger { border-color: var(--danger); color: #f8a5a5; }
    button:disabled { opacity: 0.5; cursor: not-allowed; }
    .status { flex: 1; font-size: 12px; color: var(--muted); min-width: 120px; }
    .status.ok { color: var(--ok); }
    .status.err { color: #f87171; }
    .empty { padding: 24px; text-align: center; color: var(--muted); border: 1px dashed var(--border); border-radius: 8px; }
    .card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 8px;
      margin-bottom: 10px;
      overflow: hidden;
    }
    .card-head {
      padding: 10px 12px;
      display: flex;
      gap: 8px;
      align-items: flex-start;
      cursor: pointer;
    }
    .card-head:hover { background: #222; }
    .badge {
      font-size: 10px;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      padding: 2px 6px;
      border-radius: 4px;
      background: #333;
      color: var(--primary);
      white-space: nowrap;
    }
    .title { flex: 1; font-weight: 500; }
    .card-body { display: none; padding: 0 12px 12px; border-top: 1px solid var(--border); }
    .card.open .card-body { display: block; }
    pre.preview {
      white-space: pre-wrap;
      word-break: break-word;
      max-height: 220px;
      overflow: auto;
      background: #0d0d0d;
      padding: 10px;
      border-radius: 6px;
      margin: 8px 0;
      font-size: 12px;
    }
    .actions { display: flex; gap: 6px; flex-wrap: wrap; }
    .id { font-size: 11px; color: var(--muted); }
  </style>
</head>
<body>
  <div class="wrap">
    <h1>Cola de aprobación</h1>
    <p class="sub">Peranto Growth — revisa y aprueba borradores antes de publicar</p>
    <div class="toolbar">
      <button type="button" class="primary" id="btn-refresh">Actualizar</button>
      <span class="status" id="status">Cargando…</span>
    </div>
    <div id="list"></div>
  </div>
  <script>
    const CFG = ${config};
    // Misma carpeta que esta página (/…/approval/ui → /…/approval)
    const pathDir = window.location.pathname.replace(/\\/ui\\/?$/, '');
    CFG.apiBase = pathDir || CFG.apiBaseHint;
    const q = 'agentId=' + encodeURIComponent(CFG.agentId);
    const listEl = document.getElementById('list');
    const statusEl = document.getElementById('status');

    const TYPE_LABELS = {
      ghost_draft: 'Ghost',
      linkedin_post: 'LinkedIn',
      x_thread: 'X',
      ig_carousel: 'Instagram',
      tiktok_script: 'TikTok',
      youtube_pack: 'YouTube',
    };

    function setStatus(msg, kind) {
      statusEl.textContent = msg;
      statusEl.className = 'status' + (kind ? ' ' + kind : '');
    }

    async function api(path, opts) {
      const url = CFG.apiBase + path + (path.includes('?') ? '&' : '?') + q;
      const res = await fetch(url, opts);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.ghost_error || data.error || res.statusText);
      return data;
    }

    function esc(s) {
      const d = document.createElement('div');
      d.textContent = s;
      return d.innerHTML;
    }

    function previewBody(body, type) {
      let t = body || '';
      if (type === 'ghost_draft' && t.length > 1200) t = t.slice(0, 1200) + '…';
      if (type === 'x_thread') {
        return t.split('\\n---\\n').map((tweet, i) => (i + 1) + '. ' + tweet.trim()).join('\\n\\n');
      }
      return t;
    }

    function renderCard(item) {
      const card = document.createElement('div');
      card.className = 'card';
      card.dataset.id = item.id;
      const label = TYPE_LABELS[item.type] || item.type;
      card.innerHTML =
        '<div class="card-head">' +
          '<span class="badge">' + esc(label) + '</span>' +
          '<span class="title">' + esc(item.title) + '</span>' +
        '</div>' +
        '<div class="card-body">' +
          '<div class="id">' + esc(item.id) + '</div>' +
          '<pre class="preview">' + esc(previewBody(item.body, item.type)) + '</pre>' +
          '<div class="actions">' +
            '<button type="button" class="primary btn-approve">Aprobar</button>' +
            (item.type === 'ghost_draft' ? '<button type="button" class="btn-ghost">Solo Ghost</button>' : '') +
            '<button type="button" class="danger btn-reject">Rechazar</button>' +
          '</div>' +
        '</div>';
      card.querySelector('.card-head').addEventListener('click', () => card.classList.toggle('open'));
      card.querySelector('.btn-approve').addEventListener('click', (e) => { e.stopPropagation(); act(item.id, 'approve', card); });
      card.querySelector('.btn-reject').addEventListener('click', (e) => { e.stopPropagation(); act(item.id, 'reject', card); });
      const g = card.querySelector('.btn-ghost');
      if (g) g.addEventListener('click', (e) => { e.stopPropagation(); act(item.id, 'push-ghost', card); });
      return card;
    }

    async function act(id, action, card) {
      const btns = card.querySelectorAll('button');
      btns.forEach((b) => (b.disabled = true));
      setStatus('Procesando…');
      try {
        const path = '/' + id + '/' + action;
        const data = await api(path, { method: 'POST' });
        card.remove();
        setStatus(action === 'reject' ? 'Rechazado' : 'Aprobado ✓', 'ok');
        if (data.ghost_error) setStatus(data.ghost_error, 'err');
        load();
      } catch (e) {
        setStatus(e.message || 'Error', 'err');
        btns.forEach((b) => (b.disabled = false));
      }
    }

    async function load() {
      setStatus('Cargando…');
      listEl.innerHTML = '';
      try {
        const data = await api('/pending');
        const items = data.pending || [];
        if (!items.length) {
          listEl.innerHTML = '<div class="empty">No hay borradores pendientes.<br/>Ej.: post Ghost sobre Lumo, o solo LinkedIn</div>';
          setStatus('0 pendientes');
          return;
        }
        items.forEach((item) => listEl.appendChild(renderCard(item)));
        setStatus(items.length + ' pendiente(s)');
      } catch (e) {
        listEl.innerHTML = '<div class="empty">Error: ' + esc(e.message) + '</div>';
        setStatus('Error al cargar', 'err');
      }
    }

    document.getElementById('btn-refresh').addEventListener('click', load);
    load();
  </script>
</body>
</html>`;
}
