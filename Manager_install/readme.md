```text
⌘ MFS / 01
──────────────────────────────
Orquestador multirepositorio

Un flujo de trabajo.
Varios repositorios.
──────────────────────────────
```

# MFS — Manager Scripts

CLI en Bash para clonar, actualizar, instalar, ejecutar y versionar varios repositorios git o microfrontends desde una sola lista, con un panel web local opcional (`mfs ui`).

La versión instalada se ve con `mfs version`. Código fuente y documentación ampliada: https://github.com/noxopio/manager_scripts

---

## Visión general

Describes los repositorios una vez en un `.txt` y operas sobre todos a la vez:
- desde la terminal: `mfs pull`, `mfs install`, `mfs run`, `mfs push`…;
- desde el panel `mfs ui`, que lanza los mismos scripts con un log por repo.

Todo funciona solo con la terminal. Node.js solo hace falta para el panel.

---

## ⟡ Funcionalidades

| Área | Qué ofrece |
|---|---|
| Orquestación | `pull`, `install`, `updeps` y `run` en paralelo sobre los repos de la lista. Exclusiones con `#EXCLUDE` y ventana propia con `#NEW` |
| Git | `status`, `commit` (con `git add .`), `push` (nunca `--force`), `checkout`, `newbranch` y `unlock` |
| Procesos | `mfs ps` / `mfs kill` en la terminal; Detener, Detener todo y Procesos Node en el panel |
| Automatización | Un proceso por repo, fallos aislados con código de salida 1 al final, `-i` y `-r` para cambiar los comandos de instalación y ejecución, `MFS_GIT_TOKEN` para repos privados |
| Panel web | Tarjetas por repo, acciones individuales y globales, log en vivo, editor e importador de listas, cURL, Base64 y paleta Ctrl+K |

---

## ◌ Instalación de la herramienta

**Requisitos**

| Herramienta | Uso |
|---|---|
| Bash | Git Bash en Windows (Git for Windows); bash en Linux, WSL o macOS |
| git | Todas las operaciones de repositorio |
| npm (u otro gestor) | Comandos por defecto de `install` (`npm install`) y `run` (`npm run start`) |
| Node.js 18+ | Solo para `mfs ui`, sin `npm install`. `mfs ui` comprueba la versión al arrancar |

**Pasos**

```bash
git clone https://github.com/noxopio/manager_scripts.git
cd manager_scripts/Manager_install
chmod +x *.sh
./manager_install.sh          # o: bash manager_install.sh (no "sh": en Ubuntu/Debian es dash)
source ~/.bashrc              # o abre una terminal nueva
mfs version
```

El instalador:
- copia esta carpeta en `~/manager_scripts`;
- añade a `~/.bashrc` un bloque entre `# >>> Manager Scripts START` y `# <<< Manager Scripts END`, que carga la función `mfs` y los atajos `cdlist`;
- guarda la ruta del clon para `mfs update`.

**Actualizar y desinstalar**

| Comando | Qué hace |
|---|---|
| `mfs update` | `git pull --ff-only` en el clon desde el que se instaló y reinstala sin preguntas |
| `./manager_install.sh --force` | Desinstala y vuelve a instalar desde la carpeta actual |
| `mfs uninstall_manager` | Pide confirmación, borra `~/manager_scripts` y el bloque de `~/.bashrc`. Conserva `~/.cdlist_favorites` |

> [!NOTE]
> Conserva la carpeta clonada: `mfs update` la necesita. Versión anterior solo terminal, sin panel: `git clone -b v8.0.2 https://github.com/noxopio/manager_scripts.git`

**Linux, WSL y zsh**

- WSL tiene su propio home y su propio `~/.bashrc`: instala mfs también dentro de WSL y clona en `~`, no en `/mnt/c/...`.
- Para el panel en WSL, instala Node dentro de Linux (por ejemplo con nvm). El Node de Windows no sirve.
- Con zsh, añade al final de `~/.zshrc`: `source ~/manager_scripts/manager_rc.sh`
- Con CRLF (`$'\r': command not found`), ver [Solución de problemas](#solucion-de-problemas).

---

## ◌ Archivo de repositorios (`listRep.txt`)

Un `.txt` con un repositorio por línea. Por defecto se llama `listRep.txt` y se lee del directorio actual, que es donde se clonan los repos. Cualquier comando acepta otra lista como último argumento: `mfs run ../listas/front.txt`.

```text
# Comentario: la línea se ignora
## Front
https://github.com/org/shell.git npm run dev #NEW
https://github.com/org/catalog.git
## Servicios
https://github.com/org/api-mock.git node server.js
#> health: /health
#> install: pnpm install
#> branch: develop
https://github.com/org/legacy.git #EXCLUDE
https://usuario@dev.azure.com/org/proyecto/_git/pagos
```

| Elemento | Regla |
|---|---|
| URL | Primera palabra. La carpeta del repo es el último tramo de la URL sin `.git` |
| Comando | El resto de la línea, tal cual (se respetan comillas y espacios). Lo usa `run`; por defecto `npm run start` |
| `#NEW` | Si es la última palabra, `run` abre ese repo en otra ventana de terminal |
| `#EXCLUDE` | En cualquier parte de la línea, la excluye de todo |
| `# …` | Línea de comentario (aunque tenga espacios delante) |
| `## Nombre` | Solo panel: agrupa los repos de debajo. La terminal lo ignora |
| `#> health: /ruta` | Solo panel: bajo un repo, health check cada 15 s mientras corre (ruta o URL completa) |
| `#> install: cmd` | Bajo un repo: su comando de `install` y `updeps`. `-i` (o Install con en el panel) manda sobre él |
| `#> branch: rama` | Bajo un repo: su rama de `pull`. `-b` (o el campo Rama del panel) manda sobre ella |

**Qué comando y qué rama se usan**

| Acción | Botones de la tarjeta (y P / I / R) | Terminal y botones globales o de grupo |
|---|---|---|
| Run | Comando de la línea del repo; si no tiene, Run con; si no, `npm run start` | `-r` / Run con; si está vacío, el de cada línea |
| Install / Updeps | `#> install:`; si no hay, Install con; si no, `npm install` | `-i` / Install con; si está vacío, el `#> install:` de cada repo |
| Pull | `#> branch:` → campo Rama → rama por defecto del remoto | `-b` / campo Rama → `#> branch:` → rama por defecto del remoto |

En el panel, el botón ⚙ de cada tarjeta edita estos tres valores (run, install y rama) y los guarda en el `.txt`. Un campo vacío los quita.

- Se admiten saltos de línea de Windows (CRLF).
- El archivo debe terminar en salto de línea: sin él, la terminal ignora la última línea.

> [!WARNING]
> El comando de cada línea se ejecuta con `eval`. Una lista es, en la práctica, un script: usa solo listas de confianza.

**Ventana de los repos `#NEW`**

| Sistema | Ventana |
|---|---|
| Windows (Git Bash) | `start bash` |
| macOS | Terminal.app |
| Linux con entorno gráfico | `$TERMINAL` o el primero disponible de `x-terminal-emulator`, `gnome-terminal`, `konsole`, `xfce4-terminal` y `xterm` |
| Dentro de tmux | Una ventana nueva de tmux |
| Sin entorno gráfico | En segundo plano, con la salida en `<repo>/mfs-run.log` |

### Repos privados

En la lista, pon en la URL solo el usuario y da el token por variable de entorno:

```text
https://usuario@dev.azure.com/org/proyecto/_git/repo
```

```bash
read -s MFS_GIT_TOKEN; export MFS_GIT_TOKEN   # pide el token sin mostrarlo
mfs pull
```

- Git obtiene el token a través de `git-askpass.sh` solo cuando el remoto pide credenciales.
  - No se escribe en la lista ni en `.git/config`.
  - Para estos comandos se desactiva el gestor de credenciales del sistema.
- `https://usuario:@host/...` equivale a `https://usuario@host/...`. Si la URL no trae usuario, se usa `MFS_GIT_USER` (por defecto `mfs`).
- Las URLs con `usuario:token@` siguen funcionando, pero dejan el token en la lista y en el `origin` del clon. Para limpiar un clon antiguo: `git remote set-url origin https://usuario@dev.azure.com/org/proyecto/_git/repo`

### Generar la lista con `mfs list`

Es interactivo y escribe `listRep.txt` en el directorio actual.

> [!WARNING]
> Si `listRep.txt` ya existe, se sobrescribe.

- **Plantilla**: respondiendo `s` a la primera pregunta, genera una lista de ejemplo comentada.
- **GitHub**: una organización o un usuario. El token es opcional y permite ver repos privados. Se muestra en pantalla mientras se escribe.
- **Azure DevOps**: pega la URL del proyecto o de uno de sus repos. Formatos aceptados:
  - `https://usuario@dev.azure.com/org/proyecto/_git/repo`
  - `https://org.visualstudio.com/proyecto`
  - `azure:org/proyecto`

  Necesita un PAT con permiso *Code: Read*; si se deja vacío, usa `MFS_GIT_TOKEN`. El token de la URL se ignora.
- **Filtro opcional** por nombre:
  - *Contiene*: basta una de las palabras.
  - *No contiene*: se descarta si tiene cualquiera.
  - Las palabras se separan con comas y `*` es comodín (`api-*`).

### Variables de entorno

| Variable | Uso |
|---|---|
| `MFS_GIT_TOKEN` | Token para repos privados |
| `MFS_GIT_USER` | Usuario para git cuando la URL no trae uno (por defecto `mfs`) |
| `MFS_ONLY` | Procesa solo el repo con ese nombre de carpeta |
| `MFS_BASH` | Ruta a `bash` para el panel, p. ej. `C:\Program Files\Git\bin\bash.exe` |
| `MFS_UI_PORT` | Puerto fijo del panel, igual que `--port` |
| `MFS_KEEP_BRANCH` | `1`: `pull` sin `-b` mantiene la rama de cada repo sin preguntar |
| `MFS_YES` | `1`: `mfs kill` sin terminal (scripts) termina sin pedir confirmación |
| `TERMINAL` | Linux: emulador preferido para los repos `#NEW` |

---

## ⌘ Referencia de comandos

```text
mfs [-b rama] [-B base] [-i "cmd"] [-r "cmd"] [-m "msg"] <comando> [lista.txt]
```

Las opciones van antes del comando y se pueden combinar.

**Comandos que leen la lista**

| Comando | Qué hace | Ejecución |
|---|---|---|
| `pull` | Clona los repos que faltan (`--depth=1`) y en los existentes cambia a su rama y hace `git pull`. La rama es `-b`, o el `#> branch:` del repo, o la rama por defecto del remoto | Paralelo |
| `install` | Comando de instalación solo en los repos sin `node_modules` | Paralelo |
| `updeps` | Comando de instalación en todos los repos (no borra `node_modules`) | Paralelo |
| `run` | Comando de cada repo; `#NEW` en otra ventana | Paralelo, en primer plano |
| `status` | `git status -sb` de cada repo | Secuencial |
| `commit` | `git add .` + `git commit -m <msg>` en los repos con cambios | Paralelo |
| `push` | `git push` en los repos con commits pendientes; sin upstream, `git push -u origin HEAD` | Paralelo |
| `checkout` | Cambia a la rama `-b`; si solo existe en el remoto, la trae | Paralelo |
| `newbranch` | Crea la rama `-b` y cambia a ella, desde la rama actual o desde `-B` | Paralelo |
| `unlock` | Lista los repos con `.git/index.lock` y, tras confirmar, los desbloquea | Interactivo |

**Comandos sin lista**

| Comando | Qué hace |
|---|---|
| `help` | Ejemplos de uso; ofrece abrir este README con VS Code (`code`) |
| `list` | Genera `listRep.txt` (plantilla o importación) |
| `ui [lista] [--port N] [--no-open] [--reuse]` | Panel web local (`--reuse`: si ya hay uno abierto en esta carpeta, abre ese). Se abre con tu navegador por defecto; `--chrome`, `--edge`, `--tab` o `--browser <ruta>` eligen otro |
| `launcher [nombre]` | Añade la carpeta actual al selector **Launch Pad** (un único icono en Escritorio y Menú Inicio que abre el panel de la carpeta elegida). `--list`, `--forget` (quita la actual), `--remove` (quita el icono y la lista) |
| `hub` | Abre el selector Launch Pad (es lo que lanza el icono). Admite las mismas opciones de navegador que `ui` |
| `ps` | Lista los procesos Node con su PID, el puerto en el que escuchan (o `-`) y el comando, y marca los paneles `mfs ui` |
| `kill` | Muestra esos procesos y, tras confirmar, los termina (ver [alcance de ps y kill](#alcance-de-ps-y-kill)) |
| `border` | Activa o desactiva los bordes de los mensajes |
| `version` | Versión instalada |
| `update` | Actualiza desde el clon de origen y reinstala (funciona desde cualquier carpeta) |
| `doctor` | Revisa el entorno: bash 4+, git, npm, node, `code`, instalación, CRLF, `mfs update` y `mfs har`. Sale con 1 si hay algún FALLO |
| `har <a> <b> [opciones]` | Compara la **estructura** (campos, tipos y subtipos; nunca valores) de dos HAR, dos JSON o dos carpetas. Resumen en consola y detalle en `har-<A>-vs-<B>.md` en la carpeta actual (o `--out x.md`). Sale con 0 sin cambios, 1 con cambios y 2 si hay un error. Todas las opciones en [Comparador HAR y JSON](#comparador-har-y-json-mfs-har) |
| `uninstall_manager` | Desinstala, previa confirmación |

**Opciones**

| Opción | Uso | Por defecto |
|---|---|---|
| `-b <rama>` | Rama de `pull` y `checkout`; nombre de la rama nueva en `newbranch` (obligatorio) | en `pull`: `#> branch:` o la rama por defecto del remoto |
| `-B <rama>` | Rama base de `newbranch` (local o remota) | rama actual |
| `-i "<cmd>"` | Comando de instalación de `install` y `updeps` | `#> install:` del repo, o `npm install` |
| `-r "<cmd>"` | Sustituye el comando de `run` de todos los repos | el de cada línea |
| `-m "<msg>"` | Mensaje de `commit` (obligatorio) | — |

---

## ⌘ Ejemplos de uso

```bash
mfs pull                                    # clona o actualiza en la rama de cada repo (#> branch: o la del remoto)
mfs -b develop pull                         # clona o actualiza en develop
mfs install                                 # instala donde falte node_modules
mfs -i "npm i --legacy-peer-deps" install   # con otro comando
mfs -i "npm ci" updeps                      # reinstala en todos
mfs run                                     # ejecuta la lista; Ctrl+C para detener
mfs run ../listas/front.txt                 # otra lista
mfs -r "npm run dev" run                    # mismo comando para todos

mfs status
mfs -m "fix: corrige login" commit
mfs push
mfs -b develop checkout
mfs -b feature/pagos newbranch              # desde la rama actual
mfs -b feature/pagos -B develop newbranch   # desde develop
mfs unlock

MFS_ONLY=nombre-del-repo mfs pull           # un solo repo de la lista

mfs har dev.har pp.har --names dev,pp       # estructura de las respuestas: dev frente a pp → har-dev-vs-pp.md
mfs har dev/ pp/                            # carpetas de .json emparejados por nombre de archivo
mfs har dev.har pp.har --strip-prefix /dev-api,/api   # la ruta base cambia entre ambientes
mfs har dev.har pp.har --strict             # también cuentan como cambio los puntos "revisar"
```

### Comportamiento que conviene conocer

> [!WARNING]
> `mfs pull` sin `-b` usa la rama de cada repo: su `#> branch:` o, si no tiene, la rama por defecto del remoto (`main`, `master`, `develop`…). Si algún repo ya clonado está en otra rama, lo avisa y pregunta: **m** o Enter mantiene la rama de cada repo (solo `git pull`), **c** cambia cada repo a la suya y **n** cancela. Sin terminal (scripts) cambia sin preguntar; `MFS_KEEP_BRANCH=1` mantiene la rama sin preguntar. El panel pregunta lo mismo si el campo Rama está vacío.

- **Clon superficial**: `pull` clona con `--depth=1`. Para el historial completo, ejecuta `git pull --unshallow` dentro del repo. El clon falla si la rama no existe en el remoto.
- **`commit` incluye todo**: `git add .` añade también los archivos sin seguimiento (por ejemplo un `package-lock.json` nuevo). Cada repo hace commit en su rama actual. Revisa antes con `mfs status`.
- **`push` afecta a toda la lista**: publica con `-u origin HEAD` las ramas sin upstream. Nunca usa `--force`.
- **`newbranch`** requiere `-b` y omite los repos donde la rama ya existe.
- **Repos bloqueados** (`.git/index.lock`): `pull`, `commit`, `push`, `checkout` y `newbranch` los omiten y avisan.
- **Orden**: la terminal no procesa los repos en el orden de la lista.

### Fallos y códigos de salida

| Situación | Resultado |
|---|---|
| Un repo falla en `pull`, `install`, `updeps`, `status` o en un comando git | El resto sigue; al final, error y código de salida 1 |
| Repo bloqueado | Se omite, se avisa y la salida es 1 |
| Repo sin clonar en `install`, `updeps`, `run` o en un comando git | Se informa, pero no cambia el código de salida |
| Un proceso de `run` termina con error | No se refleja en el código de salida |

### Alcance de ps y kill

`mfs ps` lista los procesos cuyo ejecutable es `node`, con su PID y su comando, y marca los paneles `mfs ui` abiertos.

> [!CAUTION]
> `mfs kill` puede terminar cualquier proceso Node del equipo, no solo los de mfs. Antes muestra la lista y pregunta: **s** todos, **p** todos menos los paneles `mfs ui` (si hay alguno abierto), **n** o Enter cancela. Sin terminal se niega; en un script, `MFS_YES=1 mfs kill`.

- En Git Bash solo aparecen los procesos que ve MSYS (los lanzados desde Git Bash).
- Para terminar procesos concretos, usa **Procesos Node** en el panel (con el repo y el puerto de cada uno) o `npx kill-port <puerto>`.

### Comparador HAR y JSON (mfs har)

```text
mfs har <a> <b> [opciones]
```

Compara la **estructura** de las respuestas de dos ambientes (por ejemplo dev frente a pp): rutas de campos, tipos, subtipos (entero o decimal; fecha, UUID, email, URL o número dentro de un `string`), presencia, `null`, el cuerpo de la petición, los parámetros de query, el `Content-Type` y el status HTTP. **Nunca compara valores**: los datos de cada ambiente pueden ser distintos. Necesita Node.js 16 o superior.

**Entradas**

| `a` y `b` | Cómo se comparan |
|---|---|
| Dos `.har` | Endpoint por endpoint (método + ruta + nombres de query, con los ids normalizados a `:id`) |
| Dos `.json` | Cada archivo es una respuesta |
| Dos carpetas | Con `.har`: se unen todos los de cada carpeta. Con `.json`: se emparejan por nombre de archivo (`dev/usuarios.json` ↔ `pp/usuarios.json`). Una carpeta no puede mezclar los dos tipos |

No se puede comparar un HAR con un JSON. Para obtener el HAR: DevTools → **Network** → recarga o usa la app → botón **Export HAR (with content)**. Sin el contenido, las respuestas salen vacías y el comparador lo avisa.

**Opciones**

| Opción | Qué hace | Ejemplo |
|---|---|---|
| `--names A,B` | Nombres de los ambientes en la consola, el reporte y el nombre del `.md`. Por defecto, el nombre de cada archivo o, si coinciden, el de su carpeta | `mfs har x.har y.har --names dev,pp` |
| `--out x.md` | Dónde guardar el reporte. Por defecto `har-<A>-vs-<B>.md` en la carpeta actual | `mfs har dev.har pp.har --out sprint-12.md` |
| `--strict` | Los puntos `△ revisar` (entero/decimal, subtipo, presencia, `null`, campos sin comparar) cuentan como cambio y cambian el código de salida | `mfs har dev.har pp.har --strict` |
| `--strip-prefix p1,p2` | Quita esos prefijos de ruta en los dos ambientes antes de emparejar endpoints. Úsalo cuando la ruta base cambia (`/dev-api/users` ↔ `/api/users`) | `mfs har dev.har pp.har --strip-prefix /dev-api,/api` |
| `--ignore archivo.json` | Lista JSON de rutas a ignorar, con `*` como comodín: `["*.updatedAt", "$.meta.requestId", "$.debug.*"]` | `mfs har dev.har pp.har --ignore ignore.json` |
| `--renames archivo.json` | Renombres que ya conoces, ruta de A → ruta de B: `{"$.firstName": "$.givenName"}`. Es opcional: los renombres se detectan solos; esto solo los confirma | `mfs har dev.har pp.har --renames renames.json` |
| `--all` | En la consola lista también los endpoints sin cambios (`✔`) | `mfs har dev.har pp.har --all` |
| `--help` | Ayuda con todas las opciones | `mfs har --help` |

Hay ejemplos de `--ignore` y `--renames` en la instalación: `~/manager_scripts/tools/har-compare/ignore.example.json` y `renames.example.json`.

**Leer el resultado**

La consola muestra un resumen por endpoint, y el `.md` el detalle completo. Las rutas de los campos usan `$` para la raíz y `[]` para los arrays (`$.data.items[].name`).

| Marca | Significado |
|---|---|
| `−` | Campo eliminado: solo está en A |
| `+` | Campo agregado: solo está en B |
| `~` | Mismo campo con otro tipo (`number → string`) |
| `⇄` | Renombrado (`userId` → `user_id`), confirmado por `--renames` o sugerido con una puntuación de confianza (0–100, orientativa) |
| `?` | Ambigüedad: varios candidatos; no se confirma el renombre |
| `△` | Revisar: depende de la muestra (entero/decimal, subtipo, presencia, `null`). Solo cuenta como cambio con `--strict` |
| `req` | Lo mismo, aplicado al cuerpo de la petición |
| `◌` | Endpoint que solo aparece en uno de los dos ambientes |

El reporte también señala cambios de parámetros de query y de `Content-Type`, y tiene una sección **No verificado** con lo que las capturas no permiten afirmar (una sola muestra, respuestas sin cuerpo, solo errores, arrays vacíos). Un "sin cambios" en esos endpoints es parcial: captura más tráfico para confirmarlo.

**Código de salida**

| Código | Significado |
|---|---|
| `0` | Sin cambios |
| `1` | Hay cambios (incluye petición, query, `Content-Type` y endpoints que solo están en un lado; los `△` solo con `--strict`) |
| `2` | Error: archivo que no existe, JSON no válido, HAR mezclado con JSON… |

En un script o en CI: `mfs har dev.har pp.har --strict || echo "el contrato cambió"`.

> [!CAUTION]
> Un HAR contiene cookies, cabeceras `Authorization` y tokens. No lo subas al repo ni lo compartas sin anonimizar. El reporte `.md` no incluye cuerpos, valores, tokens ni cookies: solo rutas, nombres de campos, tipos y estados HTTP.

**Límites**: no detecta cambios de valor (`"v1"` → `"v2"`, un enum `USER` → `ADMIN`). Los renombres sin parecido ni estructura común (`cd` → `code`) salen como eliminado + agregado. No valida la compatibilidad de negocio del contrato.

### Navegación entre carpetas (cdlist)

| Comando | Qué hace |
|---|---|
| `cdl` / `cdlist` | Lista las subcarpetas y entra en la elegida |
| `cdlist 2` | Entra en la subcarpeta número 2 |
| `cda` | Añade la carpeta actual a favoritas |
| `cdf` / `cdf 1` | Lista las favoritas / entra en la favorita 1 |
| `cdr` | Quita una favorita |

---

## ▧ Panel web local (`mfs ui`)

Interfaz local para hacer con el ratón lo mismo que con la terminal. Por cada repo lanza el mismo `manager_repo.sh` con `MFS_ONLY=<repo>`: cada repo es un proceso independiente con su propio log.

```bash
cd /ruta/donde/estan/los/repos     # la carpeta de la lista y de los clones
mfs ui                             # http://127.0.0.1:4777 o el siguiente puerto libre
mfs ui ../listas/otra.txt          # empieza con otra lista
mfs ui --port 5000 --no-open       # puerto fijo, sin abrir el navegador
```

- Requiere Node 18+ y git. Escucha solo en `127.0.0.1`.
- Sin `--port` toma el primer puerto libre desde 4777. Con `--port` o `MFS_UI_PORT` usa exactamente ese, o falla.
- Se pueden abrir varios paneles, uno por carpeta, cada uno con sus procesos y sus logs.
- **Con doble clic:** `mfs launcher`, desde cada carpeta de trabajo, la añade a **Launch Pad**. La primera vez crea un único icono «Launch Pad» (Escritorio y Menú Inicio).
  - El icono abre un selector con tus carpetas: abiertas (● y puerto), último uso, y ⚠ las que ya no existen.
  - **Abrir** arranca el panel de la carpeta o lleva al que ya está abierto. Si falla, el error sale en el selector.
  - El selector se cierra solo al abrir un panel o tras 10 min sin uso. Para abrir otra carpeta desde un panel: **Nuevo panel** (LAUNCH PAD → Preferencias o Info) o `g n`.
  - Cada ventana lleva su puerto en el título («Launch Pad · :4777»), así se distinguen varios paneles en la barra de tareas. LAUNCH PAD → Preferencias dice si la carpeta ya está en Launch Pad.
  - `mfs launcher --list` muestra las carpetas, `--forget` quita la actual y `--remove` quita el icono y la lista. `mfs update` los conserva.
- Si Node no encuentra bash (por ejemplo porque el del PATH es el de WSL): `export MFS_BASH="C:\Program Files\Git\bin\bash.exe"`

### Operaciones

**Por repo (tarjeta)**:
- Pull, Install, Run, Detener, Cambios, Commit y Push.
- VS Code, Carpeta y Terminal (VS Code necesita `code` en el PATH; Terminal abre Git Bash en la carpeta del repo). En Windows, las terminales que abre el panel, incluidas las de `#NEW`, llevan el icono de Launch Pad y se agrupan en la barra de tareas.
- Desbloquear, que solo aparece si hay `.git/index.lock`.

La tarjeta muestra:
- estado y rama;
- `● N cambios`, `↑N` (por subir) y `↓N` (por traer);
- si hay `node_modules`;
- puerto y tiempo;
- punto de health check, si la lista lo define.

**Git con un Run en marcha**: Pull, Cambios, Commit y Push se lanzan **en paralelo** sin detener el servidor.
- Pull en paralelo mantiene la rama actual: solo `git pull`, nunca `checkout`.
- Install, Updeps, Checkout y Nueva rama esperan a que se detenga el Run.
- Nunca hay dos git a la vez en un repo. La tarjeta muestra el chip `git: pull…`, y al pulsarlo se abre su log (pestaña **Git**).
- Si una acción no se puede lanzar, el aviso dice en qué repos y por qué.

**Globales (sobre los repos marcados)**

| Zona | Acciones |
|---|---|
| Barra superior | Run, Detener todo, Recargar estado, Cerrar panel |
| Lateral | Pull (con la rama del campo Rama), Install, Updeps |
| Git | Ver cambios, Commit…, Push, Checkout, Nueva rama… |
| Grupo (`## Nombre`) | Pull, Run y Detener para los repos marcados del grupo |

- **Recargar estado** (⟳) vuelve a leer la lista y el estado git local de cada repo: rama, cambios, `↑↓`, bloqueos. **No consulta el remoto**: para ver commits nuevos, haz Pull. El icono gira mientras carga y al terminar lo confirma.
- **Commit…** muestra antes los archivos y el `git diff --stat` de cada repo, y solo actúa sobre los repos con cambios.
- Push, Checkout y Nueva rama piden confirmación con la lista de repos.
- **Install con** y **Run con** equivalen a `-i` y `-r`. Run con se recuerda por lista en el navegador y no modifica el `.txt`.
- **⚙ en cada tarjeta** guarda en el `.txt` el run, el install y la rama de Pull de ese repo. Los botones de la tarjeta los usan siempre; los globales, solo si su campo está vacío.
- Al terminar una acción sobre varios repos aparece un resumen y un botón **Reintentar fallidos**.
- En Run, la tarjeta muestra *compilando…* hasta que el log indica que el servidor está listo (webpack, Angular, Vite, Next, Nest o `listening on 3000`). Si no hay empaquetador, lo da por listo cuando el puerto acepta conexiones.

### Logs

- Un log en vivo por repo, con un máximo de 2000 líneas.
  - Buscador (Ctrl+F con el foco en el log). Las flechas ↑ ↓ (o Shift+Enter / Enter) saltan entre coincidencias. Solo aparecen al buscar.
  - Errores en rojo y avisos en ámbar.
  - Botón Descargar.
- **Seguir** mantiene la vista en la última línea. Desmárcalo para leer sin que se mueva.
- El último log de cada repo se guarda en `~/.mfs_ui/logs/` y sigue visible al reabrir el panel.
- **Run | Git**: con una acción git en paralelo al Run, el log se divide en dos pestañas. Al terminar, un aviso resume el resultado (*pull: ya al día*, *pull: 3 archivos actualizados*…).

### Parada de procesos

| Acción | Alcance |
|---|---|
| Detener | El árbol de procesos de ese repo |
| Detener todo | Solo lo lanzado por este panel |
| Procesos Node | Lista todos los procesos node del equipo con su PID, a qué pertenecen, sus puertos y su memoria, y termina solo los marcados. Los paneles mfs están protegidos |
| Cerrar panel / Ctrl+C | Detiene lo lanzado por este panel y apaga el servidor (cuenta atrás de 10 s desde el botón; tras 30 s fuerza el cierre) |

En **Procesos Node**, la columna *Pertenece a* muestra `repo · acción` cuando:
- el proceso lo lanzó este panel (por su grupo de procesos);
- o escucha en el puerto detectado de uno de sus repos.

Los procesos iniciados fuera del panel (por ejemplo con `mfs run`) aparecen con `—`; reconócelos por su puerto (`:4200`). La confirmación lista lo mismo antes de matar.

### Listas y token

- **Lista** acepta cualquier `.txt` (relativo, `C:\...` o `/c/...`) y recuerda las últimas usadas.
- **Buscar…** navega carpetas y unidades y busca `.txt` por nombre:
  - **← → ↑** atrás, adelante y carpeta padre (`Alt+←` / `Alt+→` / `Retroceso`). **←** también vuelve de una búsqueda al listado.
  - Ruta clicable (`C: › Users › tools`): cada tramo abre esa carpeta.
  - El campo de nombre filtra al instante la carpeta actual, con contador. **Enter** busca en subcarpetas.
  - Teclado en la lista: `↑` / `↓` para moverse, `Enter` abre la carpeta o usa el archivo.
  - Recientes con carpeta y archivo (`manager_scripts/listRep.txt`), la actual marcada.
  - Recuerda la última carpeta usada.
- **Editar lista**:
  - editor integrado;
  - plantilla;
  - **Importar repos…** desde GitHub o Azure DevOps. *Añadir al final* no duplica repos y puede colocarlos bajo un `## Grupo`; *Reemplazar* pide confirmación.
- Las listas nuevas solo se crean dentro de la carpeta de trabajo. Las existentes se pueden editar estén donde estén.
- **Token**: campo de contraseña del lateral.
  - Se guarda solo en la memoria del panel mientras está abierto y llega a git como `MFS_GIT_TOKEN`.
  - Con token cargado, el campo queda bloqueado con *cargado en memoria ✓*. Para cambiarlo: **Quitar** y pegar el nuevo.
  - Si git necesita credenciales y no las tiene, la acción falla con un mensaje en lugar de quedarse esperando.

### Pausas activas

En LAUNCH PAD → pestaña **Bienestar** → **Pausas activas** (desactivadas por defecto):
- Recordatorio cada 30, 45, 60, 90 o 120 min **fijos**, toques o no el ratón. Opción "Solo durante la jornada".
- Aparece como un aviso lateral a la derecha, no modal: no oscurece, no bloquea clics y no quita el foco.
- Si hay un diálogo abierto o el aviso de inactividad, espera a que se cierre. Nunca salen dos avisos a la vez.
  - **Hecho** reinicia la cuenta.
  - **Posponer 10 min** la retrasa.
- Con **Avisos** activado y el panel en segundo plano, llega también una notificación del sistema.
  - Se queda en pantalla hasta atenderla y se repite como mucho cada 10 min si sigues fuera.
  - Funciona aunque el navegador frene la pestaña oculta: el servidor envía un latido cada 25 s.
  - Sin Avisos, la sección Bienestar lo recuerda.

### Notificaciones

Con LAUNCH PAD → **Avisos** activado y el panel en segundo plano:
- Los avisos que llegan juntos (unos 4 s) se **agrupan** en una sola notificación (*1 con error · 7 listos*). Un solo aviso sale con su nombre.
- Solo suenan si hay algún error, que va primero.
- Una acción sobre varios repos avisa una vez al final, con su resumen.
- Al pulsar, se abre el log del repo, o el filtro de errores si hay varios.
- La pausa activa va aparte.

### LAUNCH PAD

Se abre al pulsar la franja vertical del lateral. Arriba muestra siempre la versión y el reloj; debajo hay tres pestañas, y se recuerda la última abierta:
- **Preferencias**: tema, color de acento, "Sin transparencias" (fondos opacos sin desenfoque, más fluido con muchos repos), Launch Pad, avisos y decoración.
  - **Auto** sigue al sistema: Claro de día y Oscuro de noche.
  - **Claro** («papel»): blanco y grises, rótulos en mayúsculas espaciadas, botones de icono cuadrados, el puerto del panel girado en la franja LAUNCH PAD y un grafo de ramas git en el divisor, con las ramas en el color de acento. Acento por defecto: grafito.
  - **Noir**: el mismo papel en negro y grises. Acento por defecto: plata.
  - **Oscuro**: vidrio y neón, con el acento elegido.
  - **Póster**: papel, tinta y magenta fijo, esquinas rectas, títulos condensados y rótulos en monoespaciada, con un glitch breve al pasar por los botones (desactivado con «reducir movimiento»). Mientras está activo, el selector de acento se atenúa; tu acento vuelve al cambiar de tema.
  - **Tinta**: el Póster en oscuro. Admite el color de acento; por defecto, magenta.
  - La primera muestra del selector de acento es la del tema: violeta, grafito (Claro), plata (Noir) o magenta (Tinta).
  - **Launch Pad** dice si esta carpeta ya está en el icono Launch Pad. Si está, ofrece **Nuevo panel**; si no, el comando `mfs launcher` listo para copiar.
  - Al pasar el ratón, los botones toman el color de acento; en Claro y Noir, que son monocromos, la tinta.
- **Bienestar**: inactividad, jornada y pausas activas.
- **Info**: datos de la instalación y del panel, y comandos para copiar.

**Versión nueva.** Si hay publicada una versión mayor que la instalada (tags `vX.Y.Z` del repo de origen), LAUNCH PAD lo indica:
- una píldora junto a la versión;
- un punto en la franja;
- `mfs update` como primer comando de Info.

Se consulta una sola vez al arrancar, en segundo plano.

### Herramientas

El menú **Herramientas** está en la barra superior, a la izquierda de **Run**, y se abre como una tarjeta.

| Herramienta | Qué hace |
|---|---|
| Doctor | Lo mismo que `mfs doctor`: revisa el entorno y colorea cada comprobación (OK, AVISO, FALLO) |
| cURL | Ejecuta en esta máquina un `curl` pegado (bash, cmd, PowerShell o "Copiar como cURL"), sin shell. Muestra código, tiempo, cabeceras y cuerpo. Detalle debajo de la tabla |
| Base64 | Codifica, decodifica o formatea JSON, todo en el navegador |
| Procesos Node | Ver parada de procesos |
| Guía | Empezar, Diagramas y este README |

Al pulsar la píldora **N comandos en ejecución** de la barra superior se abre **Memoria por repo**: la memoria de los procesos `node` de cada repo, sumada por repo, con los procesos ajenos y los paneles mfs aparte. Se mide al abrirla y con ↻, nunca en segundo plano. El valor es aproximado: incluye memoria compartida y no cuenta binarios que no son node.

Detalle de **cURL**:
- No admite opciones que escriben archivos (`-o`, `-O`, `-D`, `-c`, `-K`, `--trace`…).
- Guarda los últimos 10 comandos en el navegador, **completos** por defecto (tokens incluidos). Tú decides con el selector del diálogo: *Guardar sin credenciales* (`Authorization`, cookies, `-u` → `***`) o *No guardar historial*.
- Permite exportar e importar el historial.

### Atajos

| Atajo | Acción |
|---|---|
| Ctrl+K | Paleta de comandos (Tab cambia de categoría, `@` busca repos) |
| `/` | Filtro de repos (Esc lo limpia) |
| `?` | Todos los atajos |
| `g` + letra | `l` lista · `i` importar · `b` buscar lista · `s` cambios · `p` procesos · `d` doctor · `c` cURL · `v` vista compacta · `h` guía |
| ↑/↓ o j/k · Enter · Espacio | Moverse · abrir log · marcar |
| r · p · i · d · o · t | Run · Pull · Install · Detener · VS Code · Terminal |

---

## ◇ Seguridad

| Dato | Dónde queda |
|---|---|
| `MFS_GIT_TOKEN` | Solo en la terminal. Git lo recibe por `GIT_ASKPASS` |
| Token del panel | Solo en memoria del servidor del panel, hasta cerrarlo. Nunca se devuelve al navegador |
| URL con `usuario:token@` | En claro en la lista y en `.git/config` |
| Token de `mfs list` | No se guarda. El de GitHub se ve al escribirlo. Ambos se pasan a `curl` como argumento |
| Historial de cURL | `localStorage` del navegador: completo por defecto (con tokens); sin credenciales o nada, si lo eliges en el selector |
| Logs del panel | En claro en `~/.mfs_ui/logs/` |

> [!WARNING]
> Por defecto el historial guarda los tokens tal cual en este navegador. En un equipo compartido, elige *Guardar sin credenciales* o *No guardar historial*. Los tokens que van en la URL (`?token=…`) no se ocultan ni sin credenciales ni al exportar *Ocultando credenciales*.

- Los comandos de la lista y los de `-i` y `-r` se ejecutan con `eval`. El panel restringe Install con (sin `;`, `&`, `<`, `>`, comillas invertidas ni `$`), pero Run con solo limita la longitud.
- El panel no tiene autenticación. Lo protegen la escucha en `127.0.0.1`, la comprobación de la cabecera `Host` y la cabecera `X-MFS` en las peticiones que modifican estado. Cualquier proceso local puede usar su API: no lo uses en equipos compartidos.
- El explorador de listas puede sobrescribir cualquier `.txt` existente.
- Prefiere **Procesos Node** a `mfs kill`, y revisa los cambios antes de `commit`.

---

## Solución de problemas

Si algo no funciona, empieza por `mfs doctor` (o Herramientas → Doctor en el panel): revisa el entorno e indica qué falta.

| Síntoma | Solución |
|---|---|
| `mfs: command not found` | `source ~/.bashrc` o una terminal nueva |
| Errores al instalar en Ubuntu/Debian | Ejecuta `./manager_install.sh` o `bash manager_install.sh`, no `sh` |
| `cannot execute: required file not found` o `$'\r': command not found` | Saltos de línea CRLF: `dos2unix *.sh ui/* VERSION readme.md && ./manager_install.sh --force` |
| `El archivo listRep.txt no existe` | Entra en la carpeta de la lista, pásala como argumento o créala con `mfs list` |
| Falta el último repo de la lista | Añade un salto de línea al final del archivo |
| `Another git process seems to be running` | `mfs unlock`, o Desbloquear en el panel |
| El clon falla en `mfs pull` | La rama de `-b` o de `#> branch:` no existe en el remoto |
| Push o pull privado falla en el panel | Introduce el token en Token o configura un gestor de credenciales |
| El panel no puede ejecutar bash | `export MFS_BASH="C:\Program Files\Git\bin\bash.exe"` |
| `El puerto N está en uso` | Otro `--port`, o arranca sin `--port` |
| El botón VS Code falla | En VS Code: Ctrl+Shift+P → Shell Command: Install 'code' command in PATH, y reinicia el panel |
| Un puerto sigue ocupado tras Detener | Procesos Node, o `npx kill-port <puerto>` |
| `mfs update` no encuentra el origen | Clona de nuevo y ejecuta `./manager_install.sh --force` |

Utilidades externas:
- `npx kill-port 4200` libera un puerto.
- `npx npkill` busca carpetas `node_modules`.
- `git clean -fn` simula la limpieza de archivos sin seguimiento.

---

## ∴ Arquitectura

| Pieza | Papel |
|---|---|
| `manager_repo.sh` | Lee la lista y ejecuta pull, deps, run y git por repo, en paralelo |
| `manager_logs.sh` | Mensajes y ayuda |
| `git-askpass.sh` | Entrega `MFS_GIT_TOKEN` a git |
| `url_extractor.sh` | `mfs list` |
| `manager_install.sh`, `manager_uninstall.sh`, `manager_rc.sh` | Instalación, desinstalación, función `mfs` y `cdlist` |
| `ui/server.js` | Panel: API local y eventos SSE, sin dependencias. Lanza `manager_repo.sh` por repo |

Los diagramas de arquitectura, procesos, estados y seguridad están en la pestaña **Diagramas** de esta guía y en https://github.com/noxopio/manager_scripts/tree/main/docs

---

MIT © 2025 David_Aguirre

```text
──────────────────────────────
Construir. Automatizar. Mejorar.
```
