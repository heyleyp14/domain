# Auditoría del auto-registro público (HU-1)

Fecha: 05/12/2026 · Alcance: `POST /api/auth/register`, pantalla `/registro`, enlace desde `/login`,
validación compartida y documentación asociada. Repositorios: `authcore` y `domain`.

## Resumen ejecutivo

El flujo funciona de punta a punta y la interfaz aplicaba la regla de contraseña de HU-1, pero la API
pública no: aceptaba claves de 6 caracteres sin letras y números, no limitaba intentos y no validaba
la forma del usuario. Se corrigieron esas brechas en AuthCore, se agregó un límite de solicitudes por
IP para registro y login, y se cubrió la lógica con pruebas unitarias. No se modificó HTTPS ni la
infraestructura, que quedan como riesgo operativo documentado.

## Método

- Revisión de código de AuthCore y del frontend, contraste con HU-1 de `matriz-pruebas.md`, el
  contrato OpenAPI y las decisiones D2.
- Pruebas unitarias de AuthCore sin MySQL (`AuthServiceRegisterTest`, `RateLimiterTest`,
  `PublicAuthRateLimitFilterTest`).
- Pruebas de interfaz con Vitest para los casos 201, 409, 429 y validación local.
- No se ejecutaron `humo.sh` ni `verificar-authcore.sh`: requieren los servicios y las bases reales.

## Hallazgos y estado

| # | Severidad | Hallazgo | Evidencia | Corrección | Estado |
|---|---|---|---|---|---|
| 1 | Alta | Registro y login públicos sin límite de intentos: permitían crear cuentas o probar claves en masa. | `SecurityConfig` deja ambos endpoints públicos; no existía filtro ni dependencia de rate limiting. | `PublicAuthRateLimitFilter` + `RateLimiter` (ventana fija en memoria, configurable). Login: 30/min por IP; registro: 20/hora por IP. Responde 429 con `Retry-After`. | Corregido |
| 2 | Alta | La API aceptaba contraseñas de 6 caracteres sin letras y números, evadiendo la regla de la interfaz (D2). | `RegisterRequest` exigía `@Size(min = 6)`; `AuthService.register` no validaba complejidad. | `AuthService` exige mínimo 8 con al menos una letra y un número; `RegisterRequest` exige `min = 8`. La interfaz mantiene la misma regla. | Corregido |
| 3 | Media | El username solo se validaba como no vacío: longitudes fuera de 3–50, espacios internos y valores mayores a la columna podían llegar a la base (500). | `RegisterRequest` solo tenía `@NotBlank`; columna `varchar(255)`. | `@Size(min = 3, max = 50)` y `@Pattern` sin espacios; `AuthService` recorta y revalida. | Corregido |
| 4 | Media | Dos registros simultáneos del mismo usuario podían devolver 500 por la restricción única en vez de 409. | `findByUsername` + `save` sin capturar `DataIntegrityViolationException`. | `UserRepositoryJpaAdapter.save` usa `saveAndFlush` y traduce `DataIntegrityViolationException` a `UserAlreadyExistsException` (409). | Corregido |
| 5 | Media | Sin pruebas automatizadas de registro/login en AuthCore. | Solo existían pruebas de imágenes, contexto y Cloudinary. | `AuthServiceRegisterTest` (7 casos), `RateLimiterTest` (3 casos) y `PublicAuthRateLimitFilterTest` (6 casos). | Corregido |
| 6 | Baja | El 409 incluye el username consultado, lo que confirma su existencia (enumeración). | `UserAlreadyExistsException` interpola el nombre. | Sin cambio: el POS es interno y la interfaz ya muestra ese mensaje. | Aceptado |
| 7 | Baja | `show-sql: true` en la configuración por defecto. | `authcore/src/main/resources/application.yml`. | Sin cambio: es configuración de desarrollo; no expone contraseñas en claro. | Aceptado |
| 8 | Alta (operación) | Sin HTTPS: credenciales y JWT viajan en claro. | Despliegue en EC2 sobre puerto 80. | Fuera de alcance de este cambio; requiere certificado y proxy TLS. | Pendiente (infraestructura) |
| 9 | Baja | `imageUrl` acepta cualquier URL http(s). | `RegisterRequest`. | Sin cambio: el backend no descarga la URL y la interfaz de registro no la envía; no hay SSRF del servidor. | Aceptado |
| 10 | Informativo | Sin CORS configurado. | `SecurityConfig`. | Correcto: frontend y API comparten origen a través de nginx. | Sin acción |
| 11 | Alta (re-auditoría) | La clave del límite usaba el primer `X-Forwarded-For`, falsificable: nginx añade la IP real al final del valor del cliente, así que un atacante podía variar el primer valor y evadir el 429. | `PublicAuthRateLimitFilter.clientKey` + `frontend/nginx.conf` (`$proxy_add_x_forwarded_for`). | Se prioriza `X-Real-IP` (que nginx sobrescribe), luego el último `X-Forwarded-For` y por último `remoteAddr`; cubierto con `PublicAuthRateLimitFilterTest`. | Corregido |

## Correcciones aplicadas

AuthCore:

- `application/service/AuthService.java`: normaliza el username (recorte, 3–50, sin espacios) y exige
  contraseña de 8+ con letra y dígito antes de consultar o guardar.
- `infrastructure/adapters/in/rest/dto/RegisterRequest.java`: reglas Jakarta alineadas con HU-1.
- `infrastructure/adapters/in/rest/PublicAuthRateLimitFilter.java` y `RateLimiter.java`: límite por
  IP para `POST /api/auth/login` y `POST /api/auth/register`, con `429` y `Retry-After`. La IP se
  toma de `X-Real-IP`, luego del último `X-Forwarded-For` y, si no hay proxy, de `remoteAddr`. Los
  topes se ajustan con `authcore.rate-limit.*.max-requests` y `window-seconds`.
- `infrastructure/adapters/out/persistence/UserRepositoryJpaAdapter.java`: `saveAndFlush` y traducción
  de la violación de unicidad a `UserAlreadyExistsException`, que responde 409.
- Pruebas nuevas: `AuthServiceRegisterTest`, `RateLimiterTest` y `PublicAuthRateLimitFilterTest`
  (16 casos en total).

Frontend:

- `pages/Registro.tsx` y `pages/Login.tsx`: mensaje claro ante `429`, en lugar del genérico
  `Error 429`.
- `Registro.test.tsx` y `Login.test.tsx`: cobertura del 429.

Documentación:

- `docs-tecnicos/api/authcore-openapi.yaml`: contraseña 8+, usuario 3–50 sin espacios, respuesta 429.
- `docs-tecnicos/matriz-pruebas.md`: HU-1 criterios 3 y 5 pasan a cubiertos; conteo actualizado.
- `authcore/README.md`: diferencias D2 actualizadas.

## Riesgos residuales y límites

- El limitador es en memoria y por instancia: con varias réplicas cada una lleva su propio conteo.
  Para el despliegue actual de una sola EC2 es suficiente.
- La clave del límite se resuelve en este orden: `X-Real-IP` (nginx la sobrescribe con la IP real), el
  último valor de `X-Forwarded-For` y, por último, la IP de la conexión. La re-auditoría detectó que la
  versión inicial tomaba el primer `X-Forwarded-For`, que el cliente puede falsificar; se corrigió y se
  añadieron pruebas del filtro. Usuarios tras la misma NAT comparten cupo.
- El 429 no se probó contra los servicios reales en esta sesión; sí la unidad del limitador y el
  manejo de la interfaz.
- Persisten los riesgos D2 ajenos a este flujo (por ejemplo, rutas protegidas que responden 403 en
  lugar de 401).

## Retest ejecutado

| Comando | Resultado |
|---|---|
| `bash gradlew compileJava compileTestJava` (authcore) | OK |
| `bash gradlew test --tests '*AuthServiceRegisterTest' --tests '*RateLimiterTest' --tests '*PublicAuthRateLimitFilterTest'` | 16 pruebas, 0 fallas |
| `npx vitest run Registro.test.tsx Login.test.tsx Usuarios.test.tsx` | 14 pruebas, 0 fallas |
| `npm test` (frontend) | 137/138; única falla preexistente de `ReporteDiario` por vencimiento del token con relojes falsos |
| `npm run lint` | 0 errores; advertencias preexistentes |
| `npm run build` | OK |
| `bash -n scripts/verificar-authcore.sh` y parseo YAML del OpenAPI | OK |

Pendiente de ejecutar con servicios levantados: `scripts/verificar-authcore.sh` (se esperan 12 OK y
2 brechas D2 de 401/403) y una ráfaga manual para confirmar el 429 real.
