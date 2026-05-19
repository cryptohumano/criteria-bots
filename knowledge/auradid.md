# AuraDID (AuraChain) — conocimiento para growth

Proyecto: **AuraDID** — en código y conversación interna a veces **AuraChain**; es el **mismo** proyecto. Ghost tag: `auradid`
Landing: https://peranto.app (investigación → AuraDID)
GitHub (landing): cryptohumano/auradid

## Qué es

Refactor del **runtime Substrate** de la parachain **KILT** (descontinuada) hacia **Polkadot actual**. Objetivo: conservar el mejor modelo de referencia que conocemos de **DIDs y credenciales verificables atadas a blockchain**, sin depender de un proveedor único tras el cierre de KILT.

**Estado honesto:** credenciales verificables en **pausa** por incompatibilidad **serde** entre el runtime legado y los paquetes Substrate nuevos. Es investigación / infraestructura, no producto SaaS listo.

## Herencia KILT (mensaje clave)

- KILT fue el referente de identidad digital soberana on-chain; el equipo **cerró** el proyecto.
- AuraDID mantiene esa **arquitectura en código abierto** para no perder el modelo ni quedar atados a un vendor.
- No presentar AuraDID como “KILT renombrado en producción”; es **continuidad comunitaria** del diseño.

## Propuesta de valor

- DIDs y credenciales verificables en cadena (modelo KILT)
- Soberanía: sin lock-in a un operador de identidad central
- Ruta técnica: solochain Substrate conectable al relay de Polkadot para pagos; a medio plazo migrar lógica a **contratos EVM** si el refactor del runtime sigue siendo costoso

## ICP para growth

1. Desarrolladores Substrate / identidad digital en Polkadot
2. Proyectos que necesitan credenciales verificables sin depender de Microsoft/Google
3. Investigación y grants (infraestructura, no adopción masiva B2C hoy)

## Métrica / CTA (laboratorio)

- **Primario:** explorar repo, artículos Ghost tag `auradid`, contacto para colaboración técnica
- **Secundario:** enlazar con **Aura Wallet** (PWA base del ecosistema) cuando el tema sea wallet vs runtime
- No prometer emisión de credenciales en producción hasta resolver serde

## Mensajes clave

- “AuraChain” = AuraDID (mismo proyecto)
- Herencia KILT, futuro Polkadot soberano
- Código abierto frente a identidad cerrada
- Complementa Aura Wallet (usuario) vs AuraDID (runtime / credenciales)

## Tono

Técnico, transparente sobre pausa y deuda del runtime. Sin hype de “ya puedes emitir tu DID”. Español e inglés según audiencia dev.

## Relación con otros proyectos

- **Aura Wallet** (`aura`): PWA de usuario; AuraDID es la capa de protocolo/runtime
- **Yohualli:** personhood ZK distinta; no confundir DID KILT-style con PoP de Yohualli
- **CriterIA:** métrica norte del agente; AuraDID solo si el brief pide identidad / DIDs / KILT
