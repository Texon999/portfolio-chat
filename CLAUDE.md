# Guía breve

- Lee `README.md`, `docs/openapi.json` y `apps/web/FRONTEND_SPEC.md` antes de cambiar contratos.
- Mantén las capas hexagonales; el dominio no depende de adaptadores ni de I/O.
- El contenido del portafolio debe provenir de datos escritos y validados, nunca de texto redactado por Gemini.
- Inyecta el reloj en reglas de vigencia y conserva cobertura de las ramas afectadas.
- Ejecuta `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm test` y `npm run check:boundaries`.
