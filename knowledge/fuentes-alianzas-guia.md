# No tengo fuentes — cómo empezar (México)

## Aclaración

**Fuente ≠ contacto.** Una fuente es una **página pública** donde aparecen organizaciones, convocatorias o programas. El agente lee esa página y **propone** posibles aliados; tú revisas antes de escribir.

**Ya tienes fuentes iniciales** en `config/alliance-sources-mx.json` (~25 entradas). No necesitabas conocerlas de antes: son el “starter pack” nacional + CDMX.

## En 20 minutos sin red personal

1. Abre `config/alliance-sources-mx.json` en el editor.
2. Googlea una frase de esta lista y **pega la URL** que parezca directorio o convocatorias (no artículos de prensa sueltos):

| Búsqueda | Qué buscas |
|----------|------------|
| `site:gob.mx convocatoria investigación` | CONAHCYT, SEP, programas federales |
| `dirección investigación posgrado universidad México` | DAIP / DGIP de cualquier universidad |
| `coordinación posgrado UNAM IPN UAM` | CDMX y país |
| `innovación cívica CDMX laboratorio` | OSC y gobierno local |
| `directorio organizaciones civiles México CEMEFI` | OSC |
| `red tecnología social México` | SocialTIC, etc. |

3. En el chat con **Peranto Alianzas**: «Añade fuente https://… sector academia» → acción `ADD_ALLIANCE_SOURCE`.
4. Cuando tengas 3–5 URLs propias, di: **«Escanea aliados en México»**.

## Qué fuente sirve y cuál no

**Sí:** directorios, convocatorias abiertas, páginas “Investigación y posgrado”, redes de universidades, portales de innovación cívica.

**No:** login LinkedIn, PDFs sueltos sin contexto, noticias de un solo evento, páginas vacías o solo formulario de contacto sin descripción del programa.

## Si el escaneo no saca leads

- La página puede ser muy genérica → añade una URL más específica (ej. `/convocatorias` en vez de home).
- Activa `ENABLE_BROWSER_PLUGIN=true` para sitios con mucho JavaScript.
- Prioriza universidades donde **tú** podrías llegar (CDMX, EdoMex, Puebla).

## Chile

No añadas fuentes chilenas al catálogo MX salvo inbound explícito. Usa Andino/FEACH solo como **evidencia** en contenido (agente Growth), no en prospección activa.
