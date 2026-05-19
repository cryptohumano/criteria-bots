# Estrategia México (CDMX y región) — alianzas y CriterIA

## Prioridad geográfica

- **Primario:** México — CDMX y zona metropolitana, luego estados con hubs académicos (EdoMex, Puebla, Querétaro, Jalisco, Nuevo León, Yucatán).
- **Secundario:** LATAM hispanohablante si el encaje es claro.
- **Chile y demos andinos:** evidencia práctica del laboratorio (FEACH, Andino, Emergency), **no** mercado activo de prospección salvo que surja inbound internacional.

Operador del agente: basado en **CDMX**. Reuniones, pilotos y casos de estudio presenciales o híbridos en México primero.

## ICP para aliados (no solo usuario final)

1. **Universidades y posgrado** — coordinaciones de posgrado, bibliotecas, centros de escritura, investigación aplicada.
2. **Centros de investigación** — CONAHCYT, institutos, redes ANUIES.
3. **OSC y fundaciones** — problemas sociales con componente documental o evidencia.
4. **Gobierno / innovación cívica** — solo donde haya mandato explícito y datos públicos (sin spam a funcionarios).
5. **Equipos de producto en misión social** — quien ya busca socio técnico o de investigación.

## CriterIA como caso de estudio

Métrica de éxito del aliado: **trial + primer documento evaluado** en https://criteria.peranto.app/register

Ofrecer: piloto acotado, co-diseño etnometodológico, informe de encaje (¿software sí/no?).

## Otros proyectos del lab

Si el problema no es redacción académica, etiquetar `lab_hint`: lumo, yohualli, auradid, aura, andino, emergency, kume — o **ninguno** si la respuesta honesta es proceso organizacional sin software.

## Qué NO hacer en prospección México

- Cold email masivo a @gob.mx o listas compradas.
- Scraping de LinkedIn con mensajes automáticos.
- Prometer producción lista de proyectos en pausa (AuraDID serde, etc.).

## Automatización

El catálogo `config/alliance-sources-mx.json` define **todas** las fuentes públicas a barrer. El agente itera el catálogo; tú amplías JSON cuando encuentres nuevos directorios. Cada corrida → cola `.data/alliance-leads.json` → revisión humana antes de contactar.
