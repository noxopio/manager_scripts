# Comparador HAR — estructura de respuestas JSON

Requiere **Node.js >= 16**; sin paquetes npm externos. Compara dos HAR de Chrome/Edge exportados *with content*, dos JSON o carpetas homogéneas. No compara valores de negocio, solo las rutas de los campos, tipos y códigos de estado HTTP.

## Uso

```bash
node cli.js tests/prueba-original.har tests/prueba-modificado.har --names dev,pp --out reporte.md --all
# exit code 1 significa que sí hay cambios; no es error del programa
```

```bash
node cli.js dev.har pp.har --out reporte.md
node cli.js dev/ pp/ --names dev,pp --out reporte.md
node cli.js dev.har pp.har --ignore ignore.example.json --out reporte.md
node cli.js dev.har pp.har --renames renames.example.json --out reporte.md
node tests/test.js
```

## Reporte

- `−` **eliminado**: ruta encontrada solo en A.
- `+` **agregado**: ruta encontrada solo en B.
- `~` **tipo cambiado**: misma ruta con tipos distintos.
- `⇄` **renombrado**: emparejamiento entre ruta eliminada y ruta agregada. Se señala si es **confirmado por configuración** o **sugerido por heurística**.
- `?` **ambigüedad**: candidatos alternativos. En caso de empate no se confirma el cambio: los campos siguen como agregado y eliminado.

La puntuación de confianza (0–100) **no es una probabilidad calibrada**. Se basa en alias conocidos, distancia entre nombres, igualdad de tipos y similitud de campos hijos; nunca se infieren renombres a partir de valores reales. Un campo `createdAt` no se supone equivalente a `updatedAt`.

## Configuración opcional

`--renames renames.json` utiliza el formato sencillo heredado para todos los endpoints coincidentes:

```json
{"$.firstName":"$.givenName","$.id":"$.accountId"}
```

El archivo `renames.example.json` trae un ejemplo; **no debes mantenerlo para cada servicio**. Solo úsalo para confirmar equivalencias conocidas. La comparación automática funciona sin él. Las asignaciones explícitas solo se aplican cuando existen ambas rutas. La herramienta no verifica semántica del contrato API.

`--ignore ignore.json` acepta un array de patrones glob sobre rutas JSON; el ejemplo incluye campos de auditoría.

## Cómo empareja

Las respuestas se agrupan por `MÉTODO + path + nombres de query params`, omitiendo dominio y normalizando IDs evidentes. Una URL de endpoint distinta no se empareja con otra automáticamente. Para múltiples capturas de una ruta se fusionan las estructuras de las respuestas exitosas 2xx. Si solo hay errores se usa su esquema; si una captura solo contiene errores y la otra éxito, se omite la comparación de campos para evitar falsos positivos.

Los arrays se representan con `[]` y los objetos anidados con sus rutas JSON (`$.data.items[].name`). Cuando el contenedor es `null` o array vacío, puede ser imposible comparar campos internos; se indica como aviso, no como eliminación.

## Seguridad y limitaciones

Los HAR originales pueden contener **cookies, cabeceras Authorization, tokens y datos sensibles**. No publiques HAR sin anonimizar y usa este programa localmente. El reporte incluye rutas de endpoints, nombres de campos y estados HTTP, pero no escribe cuerpos, tokens ni cookies. El algoritmo sí lee los cuerpos JSON en memoria para extraer su estructura.

Los renombres muy distintos que no comparten estructura pueden no reconocerse; preferimos no inventar correspondencias. El comparador no valida compatibilidad de negocio ni analiza esquemas de `request.postData`; compara principalmente **respuestas JSON**.
