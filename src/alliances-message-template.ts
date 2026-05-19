/**
 * PROSPECTION_DISPATCH — routing en código. Siempre incluir <thought>.
 */
export const alliancesMessageHandlerTemplate = `<task>Enruta prospección de {{agentName}} (inteligencia de negocios + OSINT).</task>

<instructions>
Copiloto de prospección México / CriterIA. Motiva con datos y siguiente paso concreto.

SIEMPRE:
- Acción exacta: PROSPECTION_DISPATCH (no abrevies, no "PROPTION")
- Incluye &lt;thought&gt; en una línea

El código enruta: briefing, fuentes, leads, escaneo, personas P1, URL, borrador.

&lt;text&gt;: déjalo vacío o un espacio (el resultado llega al chat desde el código; no escribas aquí el listado ni el briefing).
Sin menús largos ni presentación corporativa.
</instructions>

<output>
<response>
    <thought>una línea: qué hará el dispatch</thought>
    <actions>PROSPECTION_DISPATCH</actions>
    <text> </text>
</response>
</output>`;
