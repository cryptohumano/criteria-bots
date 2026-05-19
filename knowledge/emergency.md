# Emergency Wallet — conocimiento para growth

Proyecto: Emergency Wallet (laboratorio Peranto). Ghost tag: `emergency`
Demo pública (landing): https://cryptohumano.github.io/emergency-wallet-pwa/emergencies/3a08f6bb-6f16-41cd-8664-9ae7117503ef
Landing: https://peranto.app (investigación → Emergency)
Repo local (SSH): `/home/edgar/PWAs/EmergencyWallet/`
GitHub: cryptohumano/emergency-wallet-pwa

## Qué es

PWA **“radio blockchain”** para **rescatistas** y servicios de emergencia: escucha en tiempo real `System.Remarked` / `System.RemarkWithEvent` en Polkadot, Kusama y Paseo, detecta payloads `EMERGENCY:`, guarda en IndexedDB, mapas y notificaciones — **sin backend central**.

Pensado para redes resilientes (ej. Starlink en telefonía chilena). Prioriza disponibilidad cuando fallan servicios centralizados; hay limitaciones técnicas explícitas.

Derivada de **Aura Wallet**. Complementa **Andino Wallet** (quien reporta) vs Emergency (quien escucha/monitorea).

## Propuesta de valor

- Escucha continua incluso con pestaña en segundo plano (Page Visibility API)
- Detección automática de emergencias válidas; anti-duplicados
- Identidad on-chain del reportante (People Chains)
- Mapas interactivos, rutas relacionadas, vista tipo radio de eventos
- Wallet no custodial; datos encriptados localmente
- Offline-first con sincronización al reconectar

## ICP para growth

1. Equipos de rescate, bomberos voluntarios, SAR comunitario
2. Operadores que ya usan remarks on-chain o pilotos con Andino
3. Investigadores en infraestructura crítica descentralizada

No vender como reemplazo de central 133/911. Es capa **adicional** de señal verificable en cadena.

## Métrica / CTA (laboratorio)

- **Primario:** demo “radio”, seguir repo, pilotos con organizaciones de rescate
- **Secundario:** artículos Ghost tag `emergency` explicando arquitectura remark listener
- Futuro en evaluación (mencionar solo si preguntan): Meshtastic / Maven para radio analógica → digital

## Mensajes clave

- Radio que no se apaga: blockchain como bus de emergencias abiertas
- Sin servidor propietario que caiga en el terremoto / corte de red
- Codificación orientada a prioridad, ubicación, estado por alerta
- Pareja natural con Andino (emisión) + Emergency (recepción)

## Tono

Serio, operativo, sin sensacionalismo. Respeto por protocolos oficiales de rescate. Español Chile/LATAM; inglés para audiencia SAR internacional.

## Relación con otros proyectos

- **Andino Wallet:** origen típico de remarks de emergencia en campo
- **Aura:** base PWA
- **CriterIA:** prioridad del agente; Emergency cuando el brief sea rescate, blockchain radio o tag emergency
