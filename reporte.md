# Comparación de estructura: dev vs pp

- Endpoints comparados: **1** · con cambios: **1**
- Solo en dev: **0** · solo en pp: **0**
- **Campos eliminados: 2** · **agregados: 3** · **posibles/confirmados renombres: 6** · **cambios de tipo: 0**
- Hallazgos a revisar (dependen de la muestra): **0** · endpoints con partes no verificadas: **1**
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
| Renombrado | $.active | $.enabled | boolean; alias conocido; 94% (estimación) |
| Renombrado | $.email | $.emailAddress | string; alias conocido; 94% (estimación) |
| Renombrado | $.firstName | $.givenName | string; alias conocido; 94% (estimación) |
| Renombrado | $.id | $.accountId | number; alias conocido; 94% (estimación) |
| Renombrado | $.lastName | $.familyName | string; alias conocido; 94% (estimación) |
| Renombrado | $.role | $.accessLevel | string; alias conocido; 94% (estimación) |
| Request: Eliminado | $.userId | — | number |
| Request: Eliminado | $.phone | — | string |
| Request: Agregado | — | $.accountId | number |
| Request: Agregado | — | $.department | string |
| Request: Agregado | — | $.locale | string |
| Request: Renombrado | $.active | $.enabled | boolean; alias conocido; 94% (estimación) |
| Request: Renombrado | $.email | $.emailAddress | string; alias conocido; 94% (estimación) |
| Request: Renombrado | $.firstName | $.givenName | string; alias conocido; 94% (estimación) |
| Request: Renombrado | $.lastName | $.familyName | string; alias conocido; 94% (estimación) |
| Request: Renombrado | $.role | $.accessLevel | string; alias conocido; 94% (estimación) |

## No verificado

Partes que estas capturas no permiten afirmar. Un "sin cambios" aquí es parcial.

- `POST /v1/users`: dev: una sola muestra: la presencia/opcionalidad no se puede afirmar · pp: una sola muestra: la presencia/opcionalidad no se puede afirmar
