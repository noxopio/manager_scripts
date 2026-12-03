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
| `ui [lista] [--port N] [--no-open]` | Abre el [panel web](panel-web.md) |
| `ps` | Muestra los procesos de Node encontrados con `ps aux` |
| `kill` | Termina esos procesos (ver [alcance](#alcance-de-ps-y-kill)) |
| `border` | Pregunta si se muestran bordes en los mensajes y guarda la preferencia |
| `version` | Muestra la versión instalada (archivo `VERSION`) |
| `update` | `git pull --ff-only` en el clon desde el que se instaló y reinstala sin preguntas |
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

> [!WARNING]
> `mfs pull` sin `-b` cambia **todos** los repos ya clonados a `main`. Si trabajas en otra rama, indica siempre `-b`.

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

> [!CAUTION]
> `mfs kill` no distingue qué lanzó mfs: termina **todos** los procesos de la lista, incluidos los paneles `mfs ui` abiertos.

- Ambos filtran la salida de `ps aux` con `grep '[n]ode'`. Coincide con cualquier proceso cuya línea contenga `node`, no solo con el ejecutable `node`.
- En **Git Bash** la primera columna es el PID, y solo aparecen los procesos que ve MSYS (los lanzados desde Git Bash). Un `node.exe` iniciado desde PowerShell o desde un IDE puede no aparecer.
- En **Linux y macOS** la primera columna de `ps aux` es el usuario, no el PID: ahí `ps` y `kill` no funcionan como se espera.
- Para terminar procesos concretos de forma selectiva, usa **Procesos Node** en el panel, o `npx kill-port <puerto>`.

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
