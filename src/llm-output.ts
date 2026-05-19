/** Limpia salidas del LLM para mostrar solo texto usable en chat. */

export function sanitizeOutreachDraft(raw: string): string {
  let s = raw.trim();
  s = s.replace(/<thought>[\s\S]*?<\/thought>/gi, '').trim();
  s = s.replace(/<PROSPECTION_DISPATCH>[\s\S]*?<\/PROSPECTION_DISPATCH>/gi, '').trim();
  s = s.replace(/<PROSPECTION_DISPATCH>[\s\S]*/gi, '').trim();
  s = s.replace(/<\/?response>/gi, '').replace(/<\/?text>/gi, '').trim();

  const start = s.search(/\b(Hola|Estimad[oa])\b/i);
  if (start > 0) {
    s = s.slice(start).trim();
  }

  const lines = s.split('\n');
  const cleaned: string[] = [];
  for (const line of lines) {
    const t = line.trim();
    if (!t) {
      cleaned.push('');
      continue;
    }
    if (
      /^(El usuario|Debo |Mi rol|Estructura|Consideraciones|Drafting|Final draft|Ajuste|Este mensaje|Responde solo|Reglas:|URL referencia)/i.test(
        t,
      )
    ) {
      continue;
    }
    if (/^<\/?[a-z]/i.test(t)) continue;
    cleaned.push(line);
  }
  return cleaned.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

export function extractFirstEmail(contact?: string): string | null {
  if (!contact) return null;
  const m = contact.match(/[\w.+-]+@[\w.-]+\.\w+/);
  return m ? m[0].toLowerCase() : null;
}
