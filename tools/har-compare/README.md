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
| Opción | Qué hace |
|---|---|
| `--names dev,pp` | nombres de los ambientes en el informe |
| `--ignore ignore.json` | rutas a ignorar, con `*` (ver `ignore.example.json`) |
| `--out reporte.md` | detalle de cada cambio en Markdown |
| `--all` | en consola, lista también los endpoints sin cambios |

Código de salida: `0` sin cambios, `1` hay cambios, `2` error de lectura.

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
##node tools/har-compare/cli.js ../127.0.0.1.har ../127.0.021.har --names 127.0.0.1,127.0.0.21 --out reporte.md