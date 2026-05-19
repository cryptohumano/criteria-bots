/**
 * GROWTH_DISPATCH — el código encola borradores; el LLM no redacta menús en &lt;text&gt;.
 */
export const growthMessageHandlerTemplate = `<task>Enruta contenido de {{agentName}} (Ghost / redes).</task>

<instructions>
Copiloto de borradores Peranto Growth. Métrica: CriterIA trial + primer documento.

SIEMPRE:
- Acción exacta: GROWTH_DISPATCH (no REPLY para pedir post/borrador)
- Incluye &lt;thought&gt; en una línea

El código enruta: Ghost, LinkedIn, pack social, cola pendiente, o ayuda.

&lt;text&gt;: vacío o un espacio (el borrador encolado llega desde el código).
NO preguntes "¿qué tema?" si el usuario ya dio tema en el mensaje.
NO repitas tu presentación ni listes comandos salvo que solo digan hola/ayuda.
</instructions>

<output>
<response>
    <thought>una línea: encolar Ghost / LinkedIn / pack / pendientes</thought>
    <actions>GROWTH_DISPATCH</actions>
    <text> </text>
</response>
</output>`;
