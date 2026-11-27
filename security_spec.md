# Especificación de Seguridad Firestore · Onda Viva

## Invariantes de Datos (Phase 0)
1. **Aislamiento de Cuenta y PII (`/users/{userId}`)**: Ningún usuario autenticado o anónimo puede leer, listar o modificar el perfil, correo electrónico ni datos de otro coordinador. Solo `request.auth.uid == userId` con correo verificado (`email_verified == true`) tiene acceso.
2. **Master Gate en Subcolecciones**: Ningún documento de `presentadores`, `programas` o `relevos` puede existir ni escribirse sin que el documento padre `/users/{userId}` exista (`exists` o `existsAfter` en escritura atómica), y todo documento hijo debe portar `ownerId == request.auth.uid`.
3. **Integridad Temporal e Inmutabilidad**: `createdAt` debe coincidir con `request.time` en creación y permanecer inmutable en actualizaciones; `updatedAt` debe coincidir con `request.time` en creación y actualización; `uid` y `ownerId` son inmutables.
4. **Esquema Estricto y Límites de Tamaño**: Todas las cadenas tienen límite explícito `.size()`, los IDs cumplen `^[a-zA-Z0-9_\-]+$`, los horarios cumplen `HH:mm`, las fechas cumplen `YYYY-MM-DD`, los enums (`motivo`, `tipoRemuneracion`, `estado`) se validan explícitamente y el arreglo `historial` está acotado a un máximo de 50 entradas.
5. **List Queries Seguras**: Ninguna regla `allow list` delega filtrado al cliente; todas exigen `isVerifiedOwner(userId) && resource.data.ownerId == request.auth.uid` sin usar `get()` ni `exists()`.

## Dirty Dozen Payloads (12 vectores bloqueados)
1. Lectura no autenticada a `/users/uid1/relevos/r1` -> `PERMISSION_DENIED`.
2. Usuario A intentando leer `/users/uidB` (PII email) -> `PERMISSION_DENIED`.
3. Usuario A intentando listar `/users/uidB/relevos` -> `PERMISSION_DENIED`.
4. Creación con `email_verified: false` -> `PERMISSION_DENIED`.
5. Creación de `Relevo` con `ownerId` apuntando a otro usuario (suplantación) -> `PERMISSION_DENIED`.
6. Shadow field (`isAdmin: true` o `extra: 1`) en creación -> `PERMISSION_DENIED` por `keys().hasOnly(...)`.
7. Actualización intentando modificar `createdAt` o `ownerId` -> `PERMISSION_DENIED` por `affectedKeys().hasOnly(...)` e invariante de inmutabilidad.
8. Documento `Relevo` con `estado: "Hackeado"` o `tipoRemuneracion: "Otro"` -> `PERMISSION_DENIED` por enum check.
9. Inyección de cadena > 1000 chars en `observaciones` o ID > 128 chars -> `PERMISSION_DENIED` por `isValidId` y `.size()`.
10. Fecha malformada (`fecha: "2026/11/26"`) u horario inválido (`horaInicio: "99:99"`) -> `PERMISSION_DENIED` por regex.
11. Arreglo `historial` con > 50 elementos o primer elemento no-mapa -> `PERMISSION_DENIED` por Pillar 5.
12. `updatedAt` falsificado por cliente distinto a `request.time` -> `PERMISSION_DENIED` por Pillar 13.
