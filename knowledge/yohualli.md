# Yohualli — conocimiento para growth

Proyecto: Yohualli Protocol (laboratorio Peranto). Ghost tag: `yohualli`
Demo lab: https://yohualli.up.railway.app/attestations
Landing: https://peranto.app (investigación → Yohualli)
Repo local (SSH): `/home/edgar/aura-pwa-zk/` (documentación en `docs/YOHUALLI_*.md`, circuits, PWA)
GitHub (landing): cryptohumano/Yohualli-Protocol

## Qué es

**Primitiva reusable de personhood privada** (no una app final): pruebas compactas verificables on-chain respecto a `merkle_root`, nullifiers y políticas — **sin** publicar el grafo social ni identidad legal.

Yohualli (náhuatl: oscuridad de medianoche). Investigación activa con búsqueda de financiamiento: verificar **humano real** sin Sybil invasivo, con privacidad y anonimato.

**Fase actual:** laboratorio / viabilidad hacia MVP (PWA con pruebas ZK en dispositivos reales, P2P, EVM Honk, experimentos PVM). No vender como producto terminado.

## Trilema (posicionamiento honesto)

Prioriza **privacidad fuerte** y **descentralización real**; acepta **deduplicación débil** (anti-reuso por nullifier y coste social Sybil, no unicidad física perfecta). No sustituye KYC legal ni DID global resolvible.

Comparación cualitativa (no auditoría): más cercano a Semaphore + grafo local que a Worldcoin (biometría centralizada).

## Arquitectura (resumen)

| Capa | Rol |
|------|-----|
| PWA soberana | Grafo local, score off-chain, prover ZK en worker |
| P2P | Atestaciones, catch-up (relays WSS en lab) |
| Asentamiento | EVM + Honk: validez matemática, no significado social |

La cadena **no** almacena el grafo; arbitra validez de pruebas.

## ICP para growth

1. Investigadores en identidad digital, ZK y gobernanza participativa
2. Sociedad civil e instituciones públicas (democracia digital, pilotos ciudadanos)
3. Integradores que necesitan “¿hay una persona detrás?” sin centralizar el grafo
4. Mecenas / grants (mensaje explícito: requiere patrocinio; no es SaaS self-serve hoy)

No prometer unicidad absoluta ni reemplazo de pasaportes. Mencionar límite CPU: ZK pesado; gama baja de móviles excluida.

## Métrica / CTA (laboratorio)

- **Primario:** demo lab / atestaciones, artículos Ghost tag `yohualli`, contacto para alianzas o financiamiento
- **Secundario:** documentación técnica (litepaper, spec) para desarrolladores
- No CTA de “registro masivo” tipo producto B2C

## Mensajes clave

- Confianza verificable entre pares sin poner el grafo on-chain
- Atestaciones presenciales o coordinadas (QR, Substrate + EVM)
- ZK Lab en PWA: Noir/Barretenberg, tiempos de prueba medidos en campo
- Base para gobierno digital y participación con mínima centralización

## Tono

Académico-técnico accesible, transparente sobre límites y fase lab. Sin FOMO de token. Español e inglés según audiencia (papers, grants UE/LATAM).

## Relación con otros proyectos

- **Aura Wallet:** wallet upstream; ver `docs/aura/` en el repo
- **zkPoll:** experimento hackathon inconcluso; votación verificable vive en Yohualli / futuro
- **CriterIA:** prioridad del agente salvo brief explícito en gobernanza / PoP
