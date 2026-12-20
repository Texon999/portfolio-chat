# ADR 0005: Admin credentials and sessions

- Estado: aceptado
- Fecha: 2026-12-20

El admin usa una sola cuenta configurada por secretos, PBKDF2-SHA256 con salt aleatorio de 16 bytes y un JWT HS256 con `iss`, `aud`, `sub`, `iat` y `exp` de 15 minutos. La app verifica de forma constante el resultado derivado y limita login por IP.

Cloudflare Workers rechaza PBKDF2 con más de 100.000 iteraciones. Por eso el hash se fija en ese máximo, y el parser rechaza otros costos. El límite está confirmado en el repositorio oficial de workerd: [límite de PBKDF2](https://github.com/cloudflare/workerd/issues/1346). La documentación de Web Crypto de Workers describe el soporte de `deriveBits`: [Web Crypto API](https://developers.cloudflare.com/workers/runtime-apis/web-crypto/).

No se guardan contraseñas ni tokens en D1. `ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH` y `JWT_SECRET` se configuran como secretos del entorno.
