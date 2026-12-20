# ADR 0001 — Pipeline fijo, base en contexto y arquitectura hexagonal

- **Estado:** Aceptada
- **Fecha:** 2026-12-17

## Decisiones

1. **Pipeline fijo en lugar de agente con herramientas:** Una sola llamada a Gemini por pregunta libre, precedida por filtros puros y seguida por validación Zod de `{ answerable, answer, usedEntryIds }`.
2. **Base completa en contexto para v1 (15–50 entradas):** Resuelve sinónimos y preguntas compuestas sin mantener embeddings ni buscador complejo. Al crecer, se reemplazará detrás de `KnowledgePort`.
3. **Chips directos sin LLM:** `POST /api/chat/chip` responde directo desde `knowledge/entries.json`.
4. **D1 sobre KV para contadores y logs (Fase 2):** Mejor margen de escrituras diarias; verificar cuotas vigentes en `developers.cloudflare.com` antes de desplegar.
5. **Caducidad con `validUntil` e inyección de reloj:** Evita afirmar disponibilidad vencida y permite pruebas deterministas.
6. **Hexagonal comprobada con `dependency-cruiser` en CI.**
