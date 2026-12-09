# har-compare (prototipo)

Compara la **estructura** de las respuestas JSON de dos HAR (por ejemplo dev y pp): campos quitados, añadidos, renombrados y tipos cambiados. **No compara valores.** Solo necesita Node 16 o superior, sin dependencias.

## 1. Capturar los HAR
En cada ambiente:
1. Abre DevTools (F12) → **Network**. Marca **Preserve log** y filtra por **Fetch/XHR**.
2. Haz el mismo recorrido por el portal en los dos ambientes.
3. Clic derecho en la lista → **Save all as HAR with content** (en Chrome nuevo: el icono de descarga, *Export HAR*).

> Los HAR incluyen cookies y tokens. No los subas al repositorio ni los compartas. El script no lee ni guarda cabeceras.

## 2. Comparar
```bash
node tools/har-compare/cli.js dev.har pp.har --names dev,pp --out reporte.md
```
**Captura por partes**: puedes guardar varios HAR por ambiente (uno por flujo: login, pedidos, reportes…) en una carpeta para cada uno. Los HAR de cada carpeta se unen y los endpoints se emparejan por URL, así que los nombres de archivo no tienen que coincidir. Si una sección cambia, vuelves a capturar solo ese HAR.
```bash
#   dev/login.har  dev/pedidos.har      pp/login.har  pp/pedidos.har
node tools/har-compare/cli.js dev/ pp/ --names dev,pp --out reporte.md
```

| Opción | Qué hace |
|---|---|
| `--names dev,pp` | nombres de los ambientes en el informe |
| `--ignore ignore.json` | rutas a ignorar, con `*` (ver `ignore.example.json`) |
| `--out reporte.md` | detalle de cada cambio en Markdown |
| `--all` | en consola, lista también los endpoints sin cambios |

Código de salida: `0` sin cambios, `1` hay cambios, `2` error de lectura.

## 3. Comparar JSON sueltos (sin HAR)
Útil cuando solo son uno o dos endpoints, o cuando la respuesta viene de `curl` o Postman. Para obtener la respuesta desde el navegador: en **Network**, clic derecho en la petición → **Copy** → **Copy response**, y pégala en un archivo `.json`.
```bash
# una respuesta frente a otra
node tools/har-compare/cli.js dev.json pp.json --names dev,pp
# varias: una carpeta por ambiente; se emparejan los .json con el mismo nombre
#   dev/users.json ↔ pp/users.json · dev/orders.json ↔ pp/orders.json
node tools/har-compare/cli.js dev/ pp/ --names dev,pp --out reporte.md
```
El modo se elige solo según lo que le pases. No se puede mezclar un HAR con JSON, ni dentro de una carpeta. Un JSON copiado no lleva cookies ni tokens.

## Cómo lee los resultados
- **Endpoints**: se emparejan por `MÉTODO /ruta?nombres-de-params`. Los segmentos que parecen ids (números, UUID, hashes) pasan a `:id`, así que `/users/123` y `/users/999` son el mismo endpoint.
- **Rutas**: `$.data.items[].name`. `[]` significa "cada elemento del array"; `{*}` es un objeto usado como diccionario por id (`{"101": {...}, "102": {...}}`).
- **Clasificación de los cambios**:
  - `−` quitado: está en el primero y no en el segundo;
  - `+` añadido;
  - `~` el tipo cambió;
  - `⇄` posible renombre: mismo padre, mismo tipo y nombre parecido (`userId` → `user_id`).
- **Avisos, que no cuentan como cambio**:
  - un campo `null` en un lado: suele ser un dato y no la estructura;
  - campos que no se pueden comparar porque en el otro ambiente su contenedor era `null` o un array vacío.
- **Respuestas de error**: si un endpoint solo responde con error en uno de los ambientes, se informa del **status** y no se comparan sus campos.
- **Varias respuestas del mismo endpoint**: se unen las formas de todas. La forma sale de las respuestas 2xx.


```bash 
node tools/har-compare/cli.js ../127.0.0.1.har ../127.0.021.har --names 127.0.0.1,127.0.0.21 --out reporte.md
```
## Reporte mejorado de cambios de campos

El archivo Markdown muestra una tabla por endpoint con **Eliminado**, **Agregado**,
**Renombrado** y **Cambio de tipo**, además de un resumen de cantidades.
La comparación por defecto inspecciona los **cuerpos de las respuestas JSON** (no los request bodies).

Los renombres no se pueden demostrar solo mirando dos JSON: se sugieren de forma conservadora
cuando el nombre y tipo se parecen. Si los nombres son muy distintos, usa un mapa:

```bash
node cli.js dev.har pp.har --names dev,pp --renames renames.example.json --out reporte.md
```

El archivo `renames.example.json` mapea rutas completas de la respuesta anterior a
la nueva; un mapeo solo se aplica si ambas rutas aparecen como eliminada/agregada
y pertenecen al mismo objeto padre. Así evitas falsos positivos.
Las diferencias de rutas de endpoint se muestran como endpoints solo en uno de los HAR;
no se emparejan automáticamente endpoints cuya URL cambió.
