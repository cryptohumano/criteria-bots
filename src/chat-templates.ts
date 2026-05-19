/**
 * Plantilla de respuesta sin bloque <providers>.
 * Evita que REPLY vuelva a llamar al LLM (el texto del primer turno no llegaba al chat).
 */
export const perantoMessageHandlerTemplate = `<task>Generate dialog and actions for the character {{agentName}}.</task>

<instructions>
Write a thought and plan for {{agentName}}, then the message for the user.

Context (knowledge, recent messages, character) is already in this prompt — do NOT request extra providers.

Rules:
- For normal chat: use action REPLY only and put the full answer in <text>.
- For plugin tasks (queue, scan, draft, etc.): use the matching action name instead of REPLY.
- Never include a <providers> block. Omit providers entirely.
- Use IGNORE only when you should not respond at all.

Put code in fenced blocks when needed.
</instructions>

<keys>
"thought" — short plan
"actions" — comma-separated, e.g. REPLY or RUN_MX_ALLIANCE_SCAN
"text" — message the user will see (required for REPLY)
</keys>

<output>
Respond ONLY with this XML (no text outside it):
<response>
    <thought>Your thought here</thought>
    <actions>REPLY</actions>
    <text>Your response text here</text>
</response>
</output>`;
