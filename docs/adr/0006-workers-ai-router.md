# ADR 0006: Workers AI como enrutador opcional

- Estado: aceptado
- Fecha: 2026-12-21

## Contexto

El enrutador solo necesita clasificar la intención y elegir hasta tres IDs de una shortlist publicada. No debe redactar respuestas visibles. El proveedor debe ser seleccionable por configuración, funcionar en staging con la capa gratuita de Cloudflare Workers AI y no consumir Gemini.

## Decisión

`ROUTER_PROVIDER` admite `gemini`, `workers-ai` o `none`; el valor por defecto sigue siendo `gemini` para no cambiar producción. Staging usa `workers-ai` con el binding `AI`, modelo `@cf/zai-org/glm-4.7-flash` y `ROUTER_PROVIDER=none` como modo solo local.

El modelo elegido es `@cf/zai-org/glm-4.7-flash` porque:

- Está vigente y no aparece en las listas de modelos deprecados ni en los modelos que exigen plan pagado o créditos de AI Gateway.
- Cloudflare lo recomienda como reemplazo de la familia Llama 3.x retirada.
- Es multilingüe y rápido, adecuado para preguntas en español y prompts cortos.
- Soporta `response_format` con JSON Schema, además de salida estructurada validada después con Zod.
- Es económico en la asignación gratuita de 10,000 Neurons diarios: 5,500 Neurons por millón de tokens de entrada y 36,400 por millón de salida. El prompt solo incluye hasta 12 candidatas con ID, preguntas y alias, nunca respuestas ni el perfil.
- Está alojado por Cloudflare y su ficha declara retención cero de datos.

Alternativas descartadas: `@cf/google/gemma-4-26b-a4b-it` y `@cf/qwen/qwen3.8-27b` tienen mayor costo por token y capacidades de razonamiento/visión innecesarias; `@cf/ibm-granite/granite-4.0-h-micro` es más barato pero está menos orientado al español; los modelos Llama 3.x recomendados anteriormente están deprecados; los modelos GLM 5.x, Kimi y DeepSeek frontier exigen pago.

El adaptador envía un prompt de sistema que prohíbe responder y trata la pregunta como dato no confiable. La respuesta se exige como JSON estricto, se valida con Zod y se rechaza cualquier ID fuera de la shortlist. Ante JSON inválido, error del binding, timeout o cuota agotada, el caso de uso responde con el matcher local.

Los fallos se registran con `requestId`, proveedor, nombre, estado y mensaje del error; nunca con el texto de la pregunta ni secretos. Se mantiene la caché de decisiones por hash de pregunta y `kb_version`, el límite por minuto, el nuevo tope diario por IP (`IP_DAILY_LIMIT`) y el tope diario global. `none` no llama a ningún proveedor y no registra un fallo.

## Evaluación

El 2026-12-21 se ejecutó una única evaluación con 29 preguntas en español y las 11 fichas publicadas, invocando directamente el adaptador con el binding real de Workers AI mediante un preview remoto temporal, sin tocar D1. Se envió la shortlist completa (sin el matcher local) para medir el peor caso del modelo: 22/29 casos cumplieron el criterio estricto, 3 agotaron el timeout de 8 s y 4 quedaron sin IDs (saludo clasificado como `smalltalk`, país clasificado como `off_topic`, salario con `portfolio_question` sin IDs y BMO como `off_topic` porque su nombre solo aparece en la respuesta). Ningún caso devolvió un ID incorrecto. En el flujo real, el matcher local reduce la shortlist para alias exactos y el fallback cubre los timeouts; conviene revisar estos casos al monitorear staging.

## Consecuencias

Staging puede enrutar sin Gemini y sin costo mientras no se superen los 10,000 Neurons diarios. Producción conserva Gemini hasta que se cambie explícitamente su configuración. La evaluación de enrutamiento con las fichas publicadas es pequeña y de una sola ejecución para cuidar la cuota gratuita; las pruebas unitarias usan un binding simulado.
