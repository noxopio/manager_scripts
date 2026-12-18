[← Volver al README](../README.md)

# ⌘ Referencia de la CLI

```text
mfs [-b rama] [-B base] [-i "cmd"] [-r "cmd"] [-m "msg"] <comando> [lista.txt]
```

- Las opciones van **antes** del comando y se pueden combinar.
- `lista.txt` es opcional. Por defecto se usa `listRep.txt` del directorio actual. Acepta rutas relativas o absolutas.
- Los repos se buscan como carpetas dentro del **directorio actual**. La carpeta de cada repo es el último tramo de la URL sin `.git`.

---

## Comandos que leen la lista

| Comando | Qué hace | Ejecución |
|---|---|---|
| `pull` | Clona los repos que faltan (`git clone --depth=1 -b <rama>`). En los que ya existen cambia a `<rama>` y hace `git pull` | Paralelo |
| `install` | Ejecuta el comando de instalación solo en los repos **sin** `node_modules` | Paralelo |
| `updeps` | Ejecuta el comando de instalación en **todos** los repos (no borra `node_modules`) | Paralelo |
| `run` | Ejecuta el comando de cada repo; los marcados con `#NEW` se abren en otra ventana | Paralelo, en primer plano |
| `status` | `git status -sb` de cada repo | Secuencial |
| `commit` | `git add .` + `git commit -m <msg>` en los repos con cambios | Paralelo |
| `push` | `git push` en los repos con commits pendientes; sin upstream, `git push -u origin HEAD` | Paralelo |
| `checkout` | Cambia a la rama `-b`; si solo existe en el remoto, la trae (`fetch --depth=1`) | Paralelo |
| `newbranch` | Crea la rama `-b` y cambia a ella, desde la rama actual o desde `-B` | Paralelo |
| `unlock` | Lista los repos con `.git/index.lock` y, tras confirmar, borra esos bloqueos | Interactivo |

## Comandos sin lista

| Comando | Qué hace |
|---|---|
| `help` | Muestra ejemplos de uso y ofrece abrir el README con VS Code (`code`) |
| `list` | Genera `listRep.txt`: plantilla de ejemplo o importación desde GitHub / Azure DevOps. Ver [configuración](configuracion.md#generar-la-lista-con-mfs-list) |
| `ui [lista] [--port N] [--no-open] [--reuse]` | Abre el [panel web](panel-web.md). Con `--reuse`, si ya hay un panel abierto en esta carpeta, abre ese en el navegador en vez de arrancar otro |
| `ui --chrome` · `--edge` · `--tab` · `--browser <valor>` | Abre el panel con otro navegador en lugar del predeterminado. Ver [Navegador](panel-web.md#navegador) |
| `launcher [nombre]` | Añade la carpeta actual al selector **Launch Pad**, con ese nombre si se indica. La primera vez crea el único icono «Launch Pad» (Escritorio y Menú Inicio). Ver [Abrir el panel con doble clic](panel-web.md#abrir-el-panel-con-doble-clic) |
| `launcher --list` | Carpetas de Launch Pad, con su último uso. Marca con ⚠ las que ya no existen |
| `launcher --forget` | Quita la carpeta actual de Launch Pad (no borra nada del disco) |
| `launcher --remove` | Quita el icono «Launch Pad» y la lista de carpetas |
| `hub [--no-open]` | Abre el selector Launch Pad en `http://127.0.0.1:4776` (lo lanza el icono). Si ya está abierto, lo reutiliza. Admite `--chrome`, `--edge`, `--tab` y `--browser <valor>` |
| `ps` | Lista los procesos Node con su PID y comando, y marca los paneles `mfs ui` |
| `kill` | Muestra esos procesos y, tras confirmar, los termina, con opción de respetar los paneles (ver [alcance](#alcance-de-ps-y-kill)) |
| `border` | Pregunta si se muestran bordes en los mensajes y guarda la preferencia |
| `version` | Muestra la versión instalada (archivo `VERSION`) |
| `doctor` | Revisa el entorno: bash 4+, git, npm, node 18+, `code`, instalación, bloque de `~/.bashrc`, CRLF, clon de origen de `mfs update`, `mfs har` y `MFS_BASH`. Una línea `[OK]` / `[AVISO]` / `[FALLO]` / `[INFO]` por comprobación; sale con 1 si hay algún FALLO. Nunca imprime el token |
| `har <a> <b> [opciones]` | Compara la **estructura** (campos, tipos y subtipos; nunca valores) de dos HAR, dos JSON o dos carpetas (`.har` unidos; `.json` emparejados por nombre). Resumen en consola y detalle en `har-<A>-vs-<B>.md` en la carpeta actual (o `--out x.md`). Sale con 0 sin cambios, 1 con cambios y 2 si hay un error. Opciones: `--names A,B` (nombres en el reporte), `--out x.md`, `--strict` (los `△ revisar` cuentan como cambio), `--strip-prefix /dev-api,/api` (prefijos de ruta que cambian entre ambientes), `--ignore ignore.json` (rutas a ignorar con `*`), `--renames renames.json` (renombres confirmados), `--all` (también los endpoints sin cambios). Detalle y ejemplos en el [README](../Manager_install/readme.md#comparador-har-y-json-mfs-har) |
| `update` | `git pull --ff-only` en el clon desde el que se instaló y reinstala sin preguntas. Funciona desde cualquier carpeta |
| `uninstall_manager` | Pide confirmación, borra `~/manager_scripts` y el bloque de `~/.bashrc` |

## Opciones

| Opción | Uso | Valor por defecto |
|---|---|---|
| `-b <rama>` | Rama para `pull` y `checkout`; nombre de la rama nueva en `newbranch` (obligatorio) | `main` |
| `-B <rama>` | Rama base de `newbranch` (local o remota) | rama actual de cada repo |
| `-i "<cmd>"` | Comando de instalación para `install` y `updeps` | `npm install` |
| `-r "<cmd>"` | Sustituye el comando de `run` de **todos** los repos | el de cada línea de la lista |
| `-m "<msg>"` | Mensaje de `commit` (obligatorio) | — |

---

## Ejemplos

```bash
mfs pull                                # clona o actualiza en main
mfs -b develop pull                     # clona o actualiza en develop
mfs -i "npm ci" install                 # instala con npm ci donde falte node_modules
mfs run ../listas/front.txt             # ejecuta otra lista
mfs -r "npm run dev" run                # mismo comando para todos

mfs status
mfs -m "fix: corrige login" commit
mfs push
mfs -b develop checkout
mfs -b feature/pagos newbranch              # desde la rama actual
mfs -b feature/pagos -B develop newbranch   # desde develop
```

Para procesar un solo repo de la lista (es lo que hace el panel internamente):

```bash
MFS_ONLY=nombre-del-repo mfs pull
```

---

## Comportamiento que conviene conocer

### `pull` sin `-b`

Sin `-b`, `pull` usa `main`. Si algún repo ya clonado está en otra rama, lo avisa y los lista (`repo (dev → main)`). En una terminal pregunta:

| Respuesta | Qué hace |
|---|---|
| `m` o Enter | **Mantiene la rama** de cada repo: solo `git pull` |
| `c` | Cambia esos repos a `main` |
| `n` | Cancela |

- Sin terminal interactiva (scripts) solo avisa y cambia a `main`, como antes.
- `MFS_KEEP_BRANCH=1 mfs pull` mantiene la rama sin preguntar.
- El panel hace lo mismo con el campo **Rama** vacío: pregunta y ofrece **Mantener su rama**.

- **Clon superficial.** `pull` clona con `--depth=1`. Para tener el historial completo, entra en el repo y ejecuta `git pull --unshallow`. El clon falla si la rama indicada no existe en el remoto.
- **`commit` incluye todo.** Ejecuta `git add .`, que incluye también los archivos sin seguimiento (por ejemplo un `package-lock.json` recién generado). Cada repo hace commit en su rama actual. Revisa antes con `mfs status`.
- **`push` afecta a toda la lista.** Sube cada repo que tenga commits pendientes y publica con `-u origin HEAD` las ramas sin upstream. Nunca usa `--force`.
- **`newbranch`** omite los repos donde la rama ya existe (para esos, usa `checkout`).
- **Repos bloqueados.** `pull`, `commit`, `push`, `checkout` y `newbranch` omiten los repos con `.git/index.lock`, avisan y marcan la ejecución como fallida.
- **Orden.** La CLI no procesa los repos en el orden de la lista.
- **`run` se queda en primer plano** hasta que terminan todos los procesos; se detiene con `Ctrl+C`.

### Fallos y códigos de salida

| Situación | Resultado |
|---|---|
| Un repo falla en `pull`, `install`, `updeps`, `status` o en los comandos git | El resto sigue; al final, `[ERROR]` y código de salida `1` |
| Repo con `.git/index.lock` | Se omite, se avisa y la salida es `1` |
| Repo sin clonar en `install`, `updeps`, `run`, `commit`, `push`, `checkout` o `newbranch` | Se informa con `[ERROR]`, pero **no** cambia el código de salida |
| Un proceso de `run` termina con error | No se refleja en el código de salida |
| Lista inexistente | Error inmediato, código `1` |

### Alcance de `ps` y `kill`

`mfs ps` lista los procesos cuyo ejecutable es `node`, con su PID y su comando, y marca los paneles `mfs ui` abiertos (`← panel mfs ui`).

> [!CAUTION]
> `mfs kill` no distingue qué lanzó mfs: puede terminar **cualquier** proceso Node del equipo, no solo los de mfs.

Antes de terminar nada, `mfs kill` muestra la lista y pregunta:

| Respuesta | Qué hace |
|---|---|
| `s` | Termina todos |
| `p` (solo si hay paneles abiertos) | Termina todos **menos los paneles** `mfs ui` |
| `n` o Enter | Cancela |

- Sin terminal interactiva se niega; en un script, `MFS_YES=1 mfs kill`.
- **Git Bash:** solo aparecen los procesos que ve MSYS (los lanzados desde Git Bash). Un `node.exe` iniciado desde PowerShell o desde un IDE puede no aparecer.
- **Linux y macOS:** se usa `ps -eo pid,args`, así que el PID es correcto.
- Para terminar procesos concretos de forma selectiva, usa **Procesos Node** en el panel (muestra el repo y el puerto de cada uno) o `npx kill-port <puerto>`.

---

## Navegación entre carpetas (`cdlist`)

El instalador también carga estas funciones en la terminal:

| Comando | Qué hace |
|---|---|
| `cdl` / `cdlist` | Lista las subcarpetas y entra en la elegida |
| `cdlist 2` | Entra directamente en la subcarpeta número 2 |
| `cda` | Añade la carpeta actual a favoritas |
| `cdf` / `cdf 1` | Lista las favoritas / entra en la favorita 1 |
| `cdr` | Quita una favorita |

Las favoritas se guardan en `~/.cdlist_favorites` y se conservan al desinstalar.
