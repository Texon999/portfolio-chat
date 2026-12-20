# ADR 0001 — Pipeline de routing y arquitectura hexagonal

- **Estado:** Aceptada
- **Fecha:** 2026-12-17

## Decisiones

1. Gemini enruta preguntas; el sistema arma respuestas visibles desde contenido propio y validado.
2. D1 guarda el contenido. Un matcher local crea una shortlist antes del LLM; no se usan embeddings ni FTS.
3. `POST /api/chat/chip` responde directamente desde entradas publicadas en D1.
4. Toda edición de contenido actualiza `meta.kb_version` en la misma transacción.
5. `validUntil` se evalúa con un reloj inyectado.
6. `dependency-cruiser` verifica las capas hexagonales en CI.
