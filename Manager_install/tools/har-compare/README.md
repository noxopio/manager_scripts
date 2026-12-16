# Comparador HAR — estructura de respuestas JSON

Requiere **Node.js >= 16**; sin paquetes npm externos. Compara dos HAR de Chrome/Edge exportados *with content*, dos JSON o carpetas homogéneas.

**Nunca compara valores**: los datos de cada ambiente pueden ser distintos (`name` puede ser cualquier nombre). Compara rutas de campos, tipos, **subtipos** (entero/decimal; fecha, UUID, email, URL o número dentro de un `string`), presencia, nulabilidad, el cuerpo de la **petición**, los parámetros de query, el `Content-Type` y el status HTTP. Los subtipos se infieren al leer cada valor, pero el valor no se guarda ni se escribe en el reporte.

## Uso

Con mfs instalado se usa `mfs har`. Muestra el resumen en consola y guarda el detalle en `har-<A>-vs-<B>.md` en la carpeta actual, salvo que pases `--out`. El README de mfs (sección *Comparador HAR y JSON*) explica cada opción con ejemplos.

```bash
mfs har dev.har pp.har --names dev,pp --all          # exit code 1 = hay cambios; no es un error
mfs har dev/ pp/ --names dev,pp                      # carpetas de .har o de .json
mfs har dev.har pp.har --ignore ignore.example.json
mfs har dev.har pp.har --renames renames.example.json
mfs har dev.har pp.har --strip-prefix /dev-api,/api  # la ruta base cambia entre ambientes
mfs har dev.har pp.har --strict --out reporte.md     # los puntos "revisar" cuentan como cambio
```

Sin mfs, las mismas opciones con `node cli.js <a> <b> …`. Ahí, sin `--out`, solo se muestra el resumen en consola (mfs añade `--auto-out`, que guarda `har-<A>-vs-<B>.md`). Tests: `node tests/test.js`.

## Reporte

- `−` **eliminado**: ruta encontrada solo en A.
- `+` **agregado**: ruta encontrada solo en B.
- `~` **tipo cambiado**: misma ruta con tipos distintos.
- `⇄` **renombrado**: emparejamiento entre ruta eliminada y ruta agregada. Se señala si es **confirmado por configuración** o **sugerido por heurística**.
  Si además cambió el tipo (`userId: number` → `user_id: string`) se indica como **renombrado + tipo**.
- `?` **ambigüedad**: candidatos alternativos. En caso de empate no se confirma el cambio: los campos siguen como agregado y eliminado.
- `req` **petición**: las mismas marcas aplicadas al cuerpo enviado (`postData` JSON o nombres de un formulario).
- **query**: mismo método y ruta con parámetros distintos (`?page&size` → `?page&limit`); se emparejan en vez de salir como "solo en A" / "solo en B".
- **Content-Type**: el tipo de contenido de la respuesta cambió.
- `△` **revisar**: diferencias que dependen de los datos de la muestra, por eso no cuentan como cambio salvo con `--strict`:
  - `número`: solo enteros en un lado, con decimales en el otro;
  - `subtipo`: `string(date-time)` → `string(texto)`, etc. (solo si cada lado tiene un único subtipo);
  - `presencia`: el campo está siempre en un lado y solo a veces en el otro (requiere al menos 2 objetos por lado);
  - `nulabilidad`: en un lado también llega `null`.
- **No verificado** (sección del reporte): lo que estas capturas no permiten afirmar, como una sola muestra, respuestas sin cuerpo, solo errores o contenedores vacíos. Un "sin cambios" en esos endpoints es parcial: captura más muestras para confirmarlo.

Código de salida: `0` sin cambios, `1` hay cambios (incluye petición, query y Content-Type; los `△` solo con `--strict`), `2` error de lectura.

La puntuación de confianza (0–100) **no es una probabilidad calibrada**. Se basa en alias conocidos, distancia entre nombres, igualdad de tipos y similitud de campos hijos; nunca se infieren renombres a partir de valores reales. Un campo `createdAt` no se supone equivalente a `updatedAt`.

## Configuración opcional

`--renames renames.json` utiliza el formato sencillo heredado para todos los endpoints coincidentes:

```json
{"$.firstName":"$.givenName","$.id":"$.accountId"}
```

El archivo `renames.example.json` trae un ejemplo; **no debes mantenerlo para cada servicio**. Solo úsalo para confirmar equivalencias conocidas. La comparación automática funciona sin él. Las asignaciones explícitas solo se aplican cuando existen ambas rutas. La herramienta no verifica semántica del contrato API.

`--ignore ignore.json` acepta un array de patrones glob sobre rutas JSON; el ejemplo incluye campos de auditoría.

## Cómo empareja

Las respuestas se agrupan por `MÉTODO + path + nombres de query params`, omitiendo dominio y normalizando IDs evidentes. Si solo cambian los parámetros de query y hay un único candidato por lado, se emparejan y se reporta la diferencia de query. Una ruta distinta no se empareja salvo con `--strip-prefix`. Para múltiples capturas de una ruta se fusionan las estructuras de las respuestas exitosas 2xx. Si solo hay errores se usa su esquema; si una captura solo contiene errores y la otra éxito, se omite la comparación de campos para evitar falsos positivos.

Los arrays se representan con `[]` y los objetos anidados con sus rutas JSON (`$.data.items[].name`). Cuando el contenedor es `null` o array vacío, puede ser imposible comparar campos internos; se indica como aviso, no como eliminación.

## Seguridad y limitaciones

Los HAR originales pueden contener **cookies, cabeceras Authorization, tokens y datos sensibles**. No publiques HAR sin anonimizar y usa este programa localmente. El reporte incluye rutas de endpoints, nombres de campos y estados HTTP, pero no escribe cuerpos, tokens ni cookies. El algoritmo sí lee los cuerpos JSON en memoria para extraer su estructura.

Los renombres muy distintos que no comparten estructura pueden no reconocerse (`cd` → `code`, `status` → `state`); aparecen como eliminado + agregado, nunca se pierden. El comparador no valida compatibilidad de negocio. No detecta, por diseño, cambios de valor (`version: "v1"` → `"v2"`, un enum `USER` → `ADMIN`) ni claves concretas de diccionarios por id (`{*}`).
