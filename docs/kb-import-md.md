# Importar contenido desde Markdown

Este flujo permite escribir fichas de preguntas y respuestas en un archivo de texto, validarlas y hacer un upsert por `id` en D1 sin borrar el resto del contenido.

## Archivo de contenido

El archivo personal vive en `contenido/portafolio.md`. Está en `.gitignore` y no debe subirse al repositorio. La plantilla pública es `contenido/portafolio.example.md`.

Cada ficha empieza con `=== ENTRADA ===`:

```text
=== ENTRADA ===
id: mi-entrada
categoria: perfil
nivel: dominio
tags: perfil, presentacion
alias: cuentame de ti | quien eres
actualizado: 2026-12-21
vence: 2027-01-29
estado: draft

PREGUNTA:
¿Quién eres?

RESPUESTA:
Texto de la respuesta.

Puede tener varios párrafos y líneas en blanco.
```

Campos obligatorios: `id`, `categoria`, `nivel`, `tags`, `actualizado`, `PREGUNTA` y `RESPUESTA`.

Campos opcionales: `alias`, `vence`, `estado`, `PREGUNTA_EN` y `RESPUESTA_EN`. Si no se indica `estado`, la ficha se importa como `draft`. `PREGUNTA_EN` y `RESPUESTA_EN` deben incluirse juntas.

## Validar sin escribir

Desde la raíz del repositorio:

```sh
npm run kb:import-md -- --dry-run
```

El comando usa `contenido/portafolio.md` por defecto y muestra fichas, IDs, categorías, estados y advertencias. No requiere base de datos y no escribe nada.

Para usar otro archivo:

```sh
npm run kb:import-md -- --input ruta/al/archivo.md --dry-run
```

Las advertencias actuales son:

- alias repetidos entre fichas distintas;
- fichas sin alias;
- respuestas de más de 2000 caracteres.

## Importar como borrador

El modo de importación hace upsert por `id`:

- inserta fichas nuevas;
- actualiza las fichas existentes con el mismo `id`;
- no borra otras fichas;
- no toca `profile`, `chips` ni `unworkedTopics`;
- reemplaza únicamente las traducciones, tags y alias de las fichas importadas;
- sube `kb_version` para invalidar la caché de decisiones;
- se puede ejecutar de nuevo sin duplicar filas.

Antes de escribir, el script ejecuta `kb:export` y guarda un respaldo fuera del repositorio. Por defecto usa `~/portfolio-chat-backups`. Se puede cambiar con `--backup-dir`, pero la ruta debe quedar fuera del repositorio.

### Base local

```sh
npm run kb:import-md -- --input contenido/portafolio.md --local --database portfolio-chat-db
```

### Staging remoto

Para una base remota hay que pasar una copia temporal de `wrangler.toml` fuera del repositorio. La copia debe contener el `database_id` real de staging y no debe commitearse.

Ejemplo de configuración temporal:

```toml
name = "portfolio-chat-api"
compatibility_date = "2026-12-01"

[[env.staging.d1_databases]]
binding = "DB"
database_name = "portfolio-chat-db-staging"
database_id = "<STAGING_D1_DATABASE_ID>"
```

El ID real de staging está configurado en la variable `STAGING_D1_DATABASE_ID` del environment `staging` de GitHub.

```sh
npm run kb:import-md -- \
  --input contenido/portafolio.md \
  --remote \
  --database portfolio-chat-db-staging \
  --config /ruta/fuera/del/repo/wrangler.staging.toml \
  --env staging
```

El script exige `--database`, exige `--config` para `--remote` y rechaza una configuración que esté dentro del repositorio.

## Revisar y publicar

1. Ejecuta el `--dry-run`.
2. Importa sin publicar: las fichas quedan en `draft` y no aparecen en el chat público.
3. Revisa el contenido con la API administrativa (`/api/admin/entries`) o con `/docs`, si el admin está configurado.
4. Prueba en staging.
5. Publica solo las fichas aprobadas:

```sh
npm run kb:import-md -- \
  --input contenido/portafolio.md \
  --remote \
  --database portfolio-chat-db-staging \
  --config /ruta/fuera/del/repo/wrangler.staging.toml \
  --env staging \
  --publish id-aprobado-1,id-aprobado-2
```

También se puede usar `estado: published` dentro de una ficha, pero no se recomienda antes de revisar el contenido.

## Producción

El script detecta los nombres de base de producción conocidos y también `--env production`. En esos casos se niega a importar salvo que se añada `--yes-production`. Úsalo solo después de revisar y probar el contenido en staging.
