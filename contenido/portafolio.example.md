# Plantilla de contenido para el chat del portafolio.

# Copia este archivo como contenido/portafolio.md y escribe tus propias fichas.

# contenido/portafolio.md está en .gitignore y no debe subirse al repositorio.

#

# Cada ficha empieza con === ENTRADA ===.

# Campos obligatorios: id, categoria, nivel, tags, actualizado, PREGUNTA y RESPUESTA.

# Opcionales: alias, vence, estado, PREGUNTA_EN y RESPUESTA_EN.

# Si no indicas estado, la ficha se importa como borrador.

# PREGUNTA_EN y RESPUESTA_EN deben incluirse juntas.

#

# Para validar sin escribir en la base:

# npm run kb:import-md -- --dry-run

=== ENTRADA ===
id: ejemplo-presentacion
categoria: perfil
nivel: dominio
tags: perfil, presentacion, experiencia
alias: cuentame de ti | quien eres | hablame de ti | presentate
actualizado: 2026-01-01

PREGUNTA:
¿Cómo te presentarías?

RESPUESTA:
Soy una persona interesada en el desarrollo de software. Me gusta aprender construyendo proyectos y entender cómo funcionan las herramientas que uso. Esta es una ficha genérica de ejemplo; reemplaza el texto por tu propia presentación antes de publicar.

=== ENTRADA ===
id: ejemplo-proyectos
categoria: proyectos
nivel: aprendiendo
tags: proyectos, portafolio, practica
alias: que proyectos tienes | que has construido | muestrame tus proyectos
actualizado: 2026-01-01

PREGUNTA:
¿Qué tipo de proyectos has hecho?

RESPUESTA:
He trabajado en proyectos de ejemplo para practicar frontend, backend y pruebas automatizadas. Esta ficha es genérica; describe aquí tus proyectos reales, qué tecnologías usaste y qué aprendiste.
