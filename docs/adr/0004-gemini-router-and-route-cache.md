# ADR 0004: Gemini enruta y D1 responde

- Estado: aceptado
- Fecha: 2026-12-20

Gemini recibe la pregunta normalizada y una shortlist de hasta 12 entradas con IDs, preguntas y alias. Nunca recibe respuestas, perfil ni temas pendientes. Devuelve intención, hasta tres IDs, confianza e idioma en JSON validado; los IDs se limitan a la shortlist. El caso de uso valida que cada entrada siga publicada y vigente, y construye el texto visible exclusivamente con sus traducciones almacenadas en D1.

Las decisiones se cachean por SHA-256 de la pregunta normalizada y `kb_version`. Una escritura de contenido debe incrementar esa versión para invalidar las decisiones previas. Las fallas de Gemini usan el matcher local con umbral; sin coincidencia el sistema responde `no_answer` y encola la pregunta. Respuestas de confianza media salen de D1 y también quedan en revisión.

No se usan vectores ni FTS5; el matcher léxico local puede sustituirse por una búsqueda más avanzada si las métricas lo justifican.
