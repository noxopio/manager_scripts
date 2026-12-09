# Comparación de estructura: dev vs pp

- Endpoints comparados: **1** · con cambios: **1**
- Solo en dev: **0** · solo en pp: **0**
- **Campos eliminados: 2** · **agregados: 3** · **posibles/confirmados renombres: 6** · **cambios de tipo: 0**
- dev: 1 peticiones, 1 respuestas JSON
- pp: 1 peticiones, 1 respuestas JSON

Leyenda: −quitado (está en dev, no en pp) · +añadido · ~tipo cambiado · ⇄renombre confirmado por mapeo o posible por heurística. Un posible renombre requiere validación.

## Endpoints con cambios

### `POST /v1/users`


| Cambio | dev: ruta anterior | pp: ruta nueva | Tipo / criterio |
|---|---|---|---|
| Eliminado | $.phone | — | string |
| Eliminado | $.createdAt | — | string |
| Agregado | — | $.department | string |
| Agregado | — | $.locale | string |
| Agregado | — | $.updatedAt | string |
| Renombrado | $.id | $.accountId | number; confirmado por configuración |
| Renombrado | $.firstName | $.givenName | string; confirmado por configuración |
| Renombrado | $.lastName | $.familyName | string; confirmado por configuración |
| Renombrado | $.email | $.emailAddress | string; confirmado por configuración |
| Renombrado | $.role | $.accessLevel | string; confirmado por configuración |
| Renombrado | $.active | $.enabled | boolean; confirmado por configuración |
