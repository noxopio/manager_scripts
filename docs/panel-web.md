[← Volver al README](../README.md)

# ▧ Panel web

Interfaz local para hacer con el ratón lo mismo que con la CLI. No reimplementa nada: por cada repo lanza el mismo `manager_repo.sh` con `MFS_ONLY=<repo>`, así que cada repo es un proceso independiente con su propio log.

---

## Capturas

**Vista principal.** Muestra:
- repos agrupados (`## Grupo`);
- tarjetas con rama, dependencias y resultado de la última acción;
- contadores que filtran (`con error`, `sin clonar`);
- el log del repo seleccionado. En la captura, un `pull` falla porque la rama `master` no existe en el remoto.

![Vista principal del panel](img/panel.png)

**Sin repos que mostrar.** Lista vacía o filtro sin resultados. El log del último repo sigue disponible.

![Panel sin repos activos](img/panel-vacio.png)

**Importar repos.** Carga una organización o usuario de GitHub, o un proyecto de Azure DevOps, y filtra por nombre antes de añadir a la lista.

![Importar repos](img/importar-repos.png)

**Paleta de comandos** (`Ctrl+K`). Acciones, git, lista, herramientas, vista y repos.

![Paleta de comandos](img/paleta-comandos.png)

**Guía → Diagramas.** Equivalencias entre la terminal y el panel.

![Guía del panel: terminal y panel](img/guia-diagramas.png)

**Aviso de inactividad.** Aparece tras los minutos configurados en LAUNCH PAD; se cierra con Esc o con un clic fuera.

![Aviso de inactividad](img/inactividad.png)

**LAUNCH PAD.** Se abre al pulsar la franja vertical del lateral. Arriba muestra siempre la versión y el reloj; debajo hay tres pestañas, y se recuerda la última abierta:
- **Preferencias**: tema, color de acento, "Sin transparencias", Launch Pad, avisos y decoración;
  - **Auto** sigue al sistema: Claro de día y Oscuro de noche;
  - **Claro** («papel»): blanco y grises, rótulos en mayúsculas espaciadas, botones de icono cuadrados, el puerto del panel girado en la franja LAUNCH PAD y un grafo de ramas git en el divisor, con las ramas en el color de acento. Acento por defecto: grafito;
  - **Noir**: el mismo papel en negro y grises. Acento por defecto: plata;
  - **Oscuro**: vidrio y neón, con el acento elegido;
  - **Póster**: papel, tinta y magenta fijo, esquinas rectas, títulos condensados y rótulos en monoespaciada, con un glitch breve al pasar por los botones (desactivado con «reducir movimiento»). Mientras está activo, el selector de acento se atenúa; tu acento vuelve al cambiar de tema;
  - **Tinta**: el Póster en oscuro. Admite el color de acento; por defecto, magenta;
  - La primera muestra del selector de acento es la del tema: violeta, grafito (Claro), plata (Noir) o magenta (Tinta);
  - **Launch Pad** dice si esta carpeta ya está en el icono Launch Pad (lo comprueba en `~/.mfs_ui/folders.tsv`): si está, ofrece **Nuevo panel**; si no, `cd <carpeta> && mfs launcher` listo para copiar;
- **Bienestar**: inactividad, jornada y pausas activas;
- **Info**: datos de la instalación y del panel, y comandos para copiar.

**Aviso de versión nueva.** Al arrancar, el panel consulta en segundo plano los tags `vX.Y.Z` publicados en el repo de origen. Es una sola consulta de red y no bloquea nada. Si hay una versión mayor que la instalada:
- aparece una píldora "*8.25.0* disponible" junto a la versión;
- aparece un punto en la franja LAUNCH PAD;
- `mfs update` pasa a ser el primer comando de la pestaña Info.

Solo avisa de versiones publicadas con tag, no de cualquier cambio en `main`. Sin red, no muestra nada.

![LAUNCH PAD](img/launch-pad.png)

**Cerrar panel.** Cuenta atrás mientras se detienen los procesos lanzados y se apaga el servidor.

![Apagando el servidor](img/cerrar-panel.png)

---

## Arranque

```bash
cd /ruta/donde/estan/los/repos     # la carpeta de la lista y de los clones
mfs ui                             # http://127.0.0.1:4777 o el siguiente puerto libre
mfs ui ../listas/otra.txt          # empieza con otra lista
mfs ui --port 5000 --no-open       # puerto fijo, sin abrir el navegador
mfs ui --reuse                     # si ya hay un panel en esta carpeta, abre ese en vez de otro
mfs ui --chrome                    # con Chrome aunque tu navegador por defecto sea otro
```

| Requisito / opción | Detalle |
|---|---|
| Node.js | 18 o superior. Sin `npm install`: solo módulos nativos |
| git | Obligatorio (`mfs ui` lo comprueba al arrancar) |
| Dirección | Escucha solo en `127.0.0.1` |
| Puerto | Sin `--port`: el primero libre desde 4777 (hasta 20 intentos). Con `--port` o `MFS_UI_PORT`: exactamente ese, o falla |
| Carpeta de trabajo | La carpeta desde la que se lanza. Ahí busca los repos y crea las listas nuevas |
| `--reuse` | Si ya hay un panel abierto en esta carpeta, abre ese en el navegador y no arranca otro. Si no hay ninguno, arranca normal. Lo usa el selector [Launch Pad](#abrir-el-panel-con-doble-clic) |
| Navegador | El predeterminado del sistema. Ver [Navegador](#navegador) |

### Navegador

El panel y el selector Launch Pad se abren con **tu navegador por defecto**:
- si es Chrome, Edge, Brave, Vivaldi, Opera u otro basado en Chromium, en una **ventana tipo app** (sin pestañas ni barra de direcciones). Se usa tu perfil normal: se aprovecha el navegador que ya tengas abierto, se conservan las preferencias del panel y los enlaces externos se abren en tus pestañas de siempre;
- si es Firefox u otro sin modo app, en una pestaña normal;
- si no se puede averiguar cuál es (o en macOS), Chrome o, si no está, Edge. Sin ninguno de los dos, una pestaña normal.

Desde la terminal se puede elegir otro, en `mfs ui` y en `mfs hub`:

| Opción | Efecto |
|---|---|
| `--chrome` | Chrome, en ventana tipo app |
| `--edge` | Edge, en ventana tipo app |
| `--tab` | Pestaña normal del navegador por defecto |
| `--browser <valor>` | `default`, `chrome`, `edge`, `tab` o la ruta a otro navegador basado en Chromium |
| `MFS_BROWSER=<valor>` | Lo mismo, para no repetirlo. Si también hay bandera, gana la bandera |

Si el navegador elegido no está instalado, se avisa en la consola y se usa el predeterminado. Los paneles que abres desde el selector se cargan en su misma ventana: `mfs hub --chrome` los abre también en Chrome.

Se pueden abrir varios paneles, uno por carpeta. Cada uno tiene sus procesos, sus logs y su **Detener todo**.

### Abrir el panel con doble clic

Un **único icono «Launch Pad»** abre un selector con tus carpetas de trabajo. No se crea un icono por carpeta.

```bash
cd /ruta/donde/estan/los/repos
mfs launcher                 # añade esta carpeta a Launch Pad (la primera vez crea el icono)
mfs launcher clientes        # con otro nombre en el selector
mfs launcher --list          # carpetas de Launch Pad (⚠ las que ya no existen)
mfs launcher --forget        # quita esta carpeta de la lista
mfs launcher --remove        # quita el icono y la lista
```

**El icono** está en el Escritorio y en el Menú Inicio (Windows), en el menú de aplicaciones (Linux, `.desktop`) o en el Escritorio (macOS, `.command`). Al abrirlo:
- se abre el **selector** en el navegador (`http://127.0.0.1:4776`), con la consola de Git Bash minimizada en Windows;
- cada carpeta muestra su nombre, su ruta y su estado: **● abierto :4777**, la última vez que se usó, o **⚠ la carpeta ya no existe**. Se ordenan por último uso;
- **Abrir** (o `Enter`) arranca el panel de esa carpeta y te lleva a él cuando está listo. Si ya estaba abierto, te lleva al que existe: un clic de más no duplica paneles;
- **◐ Póster** (en la cabecera) activa un modo visual opcional de póster editorial, en blanco, negro y magenta, con código de barras de la versión y datos técnicos en los márgenes. Se recuerda en este navegador y se desactiva con el mismo botón.
- **Renombrar** cambia el nombre que se ve en el selector. **Quitar** (o `Supr`) la saca de la lista sin borrar nada del disco;
- si un panel no arranca, el error aparece en el propio selector. El log completo queda en `~/.mfs_ui/logs/panel-<nombre>.log`;
- el selector **se cierra solo** poco después de abrir un panel o tras 10 min sin uso, así que no se queda ocupando memoria. Si ya estaba abierto, el icono lo reutiliza;
- para abrir otra carpeta desde un panel: **Nuevo panel** (LAUNCH PAD → Preferencias o Info) o el atajo `g n`. Abre el selector, o el que ya esté abierto, con el mismo navegador que el panel;
- cada panel lleva su puerto en el título de la ventana («Launch Pad · :4777»): con varios abiertos, se distinguen en la barra de tareas.

Otros detalles:
- El selector y el panel se abren con **tu navegador por defecto**, en ventana tipo app si es Chromium (Chrome, Edge, Brave, Vivaldi, Opera…) y en pestaña normal si es Firefox. Desde la terminal, `mfs hub --chrome`, `--edge`, `--tab` o `--browser <ruta>` eligen otro. Ver [Navegador](#navegador).
- Los paneles abiertos desde el selector **no tienen consola**: se cierran con ⏻ **Cerrar panel**.
- Una carpeta movida o renombrada sale con ⚠: quítala y vuelve a ejecutar `mfs launcher` desde la nueva ruta.
- `mfs update` conserva el icono y la lista. Desinstalar los quita.
- Se guarda en `~/.mfs_ui/`: `folders.tsv` (la lista), `launchers.txt` (el icono) y `hub.json` (el selector abierto).
- Si vienes de la 8.29 (un acceso por carpeta, «Launch Pad - x»), el primer `mfs launcher` pasa esas carpetas a la lista y borra los iconos antiguos.
- Por qué un acceso directo y no un `.exe`: un ejecutable tendría que empaquetar Node (unos 80 MB), seguiría necesitando Git Bash, los antivirus suelen bloquear los `.exe` sin firmar y habría que recompilarlo en cada versión. El acceso directo usa lo que ya está instalado.

---

## Operaciones

### Por repo (tarjeta)

- **Pull**, **Install**, **Run** y **Detener**.
- **Cambios**, **Commit** y **Push**.
- **VS Code**, **Carpeta** y **Terminal**: abren el repo. VS Code necesita el comando `code` en el PATH.
  - **Terminal** abre Git Bash en la carpeta del repo en Windows (o `cmd` si no hay Git Bash), Terminal en macOS, y `$TERMINAL` o el primer emulador disponible en Linux.
  - En Windows, esa terminal y las ventanas de los repos `#NEW` usan el **icono de Launch Pad** y se agrupan juntas en la barra de tareas, separadas de tus Git Bash normales. Las de `#NEW` llevan el título `<repo> · run`.
- **Desbloquear**: solo aparece si existe `.git/index.lock`. Lo borra si no hay ningún git en ejecución o si el bloqueo tiene más de 2 minutos.

La tarjeta muestra:
- estado y rama;
- `● N cambios`, `↑N` (por subir) y `↓N` (por traer);
- si hay `node_modules`;
- puerto detectado y tiempo transcurrido;
- punto de health check, si la lista lo define.

### Git con un Run en marcha

Con el Run de un repo en marcha, sus acciones git cortas se lanzan **en paralelo**, sin detener el servidor:

| Con Run en marcha | Acciones |
|---|---|
| Se pueden lanzar | **Pull**, **Cambios**, **Commit** y **Push** |
| Esperan a que se detenga el Run | **Install**, **Updeps**, **Checkout** y **Nueva rama**: tocan `node_modules` o cambian de rama bajo el servidor |

- **Pull** en paralelo siempre **mantiene la rama actual** (solo `git pull`, nunca `checkout`). El servidor recoge los cambios con su recarga en caliente.
- Nunca hay dos git a la vez en el mismo repo: así no quedan bloqueos `.git/index.lock`.
- Mientras corre, la tarjeta muestra el chip `git: pull…`. Si falla, el chip queda en rojo hasta la siguiente acción.
- Al pulsar el chip se abre su log: ver [pestañas Run | Git](#logs).
- La misma regla vale para los botones de la tarjeta, la barra global, la de grupo y los atajos de teclado.
- Si una acción no se puede lanzar en un repo, el aviso dice en cuál y por qué (`sin lanzar en api-pagos (ya en ejecución)`).

### Globales (sobre los repos marcados)

| Zona | Acciones |
|---|---|
| Barra superior | Run, Detener todo, Recargar estado, Cerrar panel |
| Lateral | Pull (con la rama del campo **Rama**), Install, Updeps |
| Git | Ver cambios, Commit…, Push, Checkout, Nueva rama… |
| Grupo (`## Nombre`) | Pull, Run y Detener solo para los repos marcados de ese grupo |

- **Recargar estado** (⟳) vuelve a leer la lista y el estado git **local** de cada repo: rama, cambios, `↑↓`, `node_modules` y bloqueos.
  - **No consulta el remoto** (no hace `git fetch`): para ver commits nuevos, haz Pull.
  - El icono gira mientras carga y al terminar avisa *Estado actualizado · N repos*.
  - El panel ya recarga solo al terminar una acción y al volver a la pestaña. El botón sirve para lo que cambiaste fuera del panel (un commit en VS Code, un repo añadido a mano…).
- **Pull** usa la rama del campo **Rama**. Si el campo está vacío, usa `main`; si algún repo marcado está en otra rama, pregunta antes: **Mantener su rama** hace solo `git pull`. Para pasarlos a `main`, escribe `main` en Rama.
- **Commit…** muestra antes los archivos y el `git diff --stat` de cada repo, y solo actúa sobre los repos con cambios.
- **Push**, **Checkout** y **Nueva rama** piden confirmación con la lista de repos afectados.
- Al terminar una acción sobre varios repos aparece un resumen con los que acabaron bien y los que fallaron, y un botón **Reintentar fallidos**.
  - Los repos detenidos a mano no cuentan como fallo.
  - `run` no genera resumen, porque sus procesos siguen vivos.

### Run: compilando y listo

Mientras compila, la tarjeta muestra *compilando…*. Pasa a **listo** cuando el log muestra un mensaje de webpack, Angular, Vite, Next o Nest, o algo como `listening on 3000`.

Si el log no menciona ningún empaquetador (un Express o un mock con `node server.js`), el panel lo da por listo cuando el puerto acepta conexiones. Lo comprueba cada 1,5 s durante un máximo de 3 minutos.

---

## Logs

- Un log en vivo por repo, con un máximo de 2000 líneas en memoria.
  - Buscador con contador (Ctrl+F con el foco en el log).
    - Las flechas **↑ ↓** saltan a la coincidencia anterior o siguiente (también Shift+Enter / Enter).
    - Solo aparecen al escribir en el buscador. Con una coincidencia o ninguna se ven atenuadas, y el tooltip lo indica.
  - Líneas de error en rojo y de aviso en ámbar.
  - Botón **Descargar** para guardarlo como `.txt`.
- **Seguir** desplaza el log hasta la última línea. Desmárcalo para leer sin que la vista se mueva.
- Al terminar cada proceso, su log se guarda en `~/.mfs_ui/logs/<repo>.log`. Así sigue visible si cierras y reabres el panel.
- **Pestañas Run | Git.** Aparecen solo cuando el repo tiene una [acción git en paralelo a su Run](#git-con-un-run-en-marcha).
  - Cada pestaña tiene su log, para que el resultado del pull no quede enterrado entre las líneas del servidor.
  - Al lanzar la acción desde la tarjeta se abre sola la pestaña **Git**.
  - Al terminar, un aviso resume el resultado: *pull: ya al día*, *pull: 3 archivos actualizados*, *push ok* o *con error · ver el log Git*.

---

## Parada de procesos

| Acción | Alcance |
|---|---|
| **Detener** (tarjeta) | El árbol de procesos de ese repo. Windows: `taskkill /T /F` sobre el grupo del proceso. Unix: `SIGTERM` al grupo |
| **Detener todo** | Solo los procesos lanzados por **este** panel |
| **Procesos Node** (Herramientas) | Lista todos los procesos `node` del equipo y termina solo los que marques. Los paneles mfs abiertos aparecen señalados y no se pueden marcar. Detalle debajo de la tabla |
| **Cerrar panel** / `Ctrl+C` | Detiene los procesos de este panel y apaga el servidor. Desde el botón hay una cuenta atrás de 10 s. Si algún proceso no se cierra en 30 s, se fuerza y se avisa |

Una tarjeta pasa a *detenido* cuando el proceso terminó y, si tenía puerto, ese puerto quedó libre (espera hasta 20 s).

### Procesos Node: a qué pertenece cada proceso

Cada fila muestra PID, **Pertenece a**, puertos en escucha, memoria y, en Linux/macOS, el comando.

| Pertenece a | Cómo se deduce |
|---|---|
| `repo · acción` | El proceso es del grupo de procesos de un job de este panel. También aparece así si escucha en el puerto detectado del repo (por ejemplo el `ng serve` de un Run) |
| `este panel` / `panel mfs :4778` | Paneles mfs. Protegidos, no se pueden marcar |
| `—` | Iniciado fuera de este panel (`mfs run` en la terminal, otro proyecto…). Reconócelo por su puerto |

- La confirmación de **Matar seleccionados** repite esos datos por cada PID y avisa de cuántos no tienen dueño conocido.
- Los datos salen de `tasklist` + `netstat` en Windows y de `ps` + `lsof` en Linux/macOS. Se consultan en paralelo solo al abrir el diálogo o pulsar ↻, y tardan lo mismo que la lista anterior.

### Memoria por repo

Al pulsar la píldora **N comandos en ejecución** de la barra superior se abre **Memoria por repo**. Usa los mismos datos que Procesos Node, sumados por repo:

- Una barra por repo con sus MB, el % del total, la acción, los procesos, los puertos y el tiempo en marcha.
- Arriba, `repos: X` (suma de los repos) y `total node: Y` (todo `node` del equipo). Los procesos sin dueño y los paneles mfs van aparte.
- **Ver procesos** abre Procesos Node para el detalle o para matar.
- Se mide al abrir y con ↻, nunca en segundo plano.
- Es aproximado: es el *working set* (Windows) o el RSS (Linux/macOS), incluye memoria compartida y no cuenta binarios que no son `node`. En Windows, un subproceso que `node` lanza por su cuenta y no escucha en el puerto del repo puede salir en *Sin dueño*.

---

## Listas

- **Lista**: acepta cualquier `.txt` (relativo, `C:\...` o `/c/...`) y recuerda las últimas usadas.
- **Buscar…**: explorador para navegar carpetas y unidades y buscar `.txt` por nombre en subcarpetas.
  - Ignora `node_modules`, `.git` y las carpetas ocultas.
  - **← → ↑**: atrás, adelante y carpeta padre, como en un navegador. Una búsqueda en subcarpetas también cuenta como paso: **←** vuelve al listado de la carpeta.
  - **Ruta clicable** sobre la lista (`C: › Users › tools`): cada tramo abre esa carpeta. Con rutas largas, los tramos del medio se agrupan en `…`. El campo de ruta sigue sirviendo para escribir o pegar.
  - **Filtro en vivo**: escribir en el campo de nombre filtra al instante la carpeta actual, sin tildes ni mayúsculas, con contador (*3 de 24*). **Enter** busca en subcarpetas.
  - **Recientes** con carpeta y archivo (`manager_scripts/listRep.txt`), para distinguir listas con el mismo nombre. La lista actual sale marcada.
  - Al reabrirlo vuelve a la **última carpeta** usada, también tras cerrar el panel. Si ya no existe, abre la carpeta de trabajo.

  | Tecla (explorador) | Acción |
  |---|---|
  | `↑` / `↓`, `Inicio` / `Fin` | Moverse por la lista (`↓` desde el filtro entra en ella) |
  | `Enter` | Abrir la carpeta o usar el archivo |
  | `Retroceso` | Carpeta padre (fuera de un campo de texto) |
  | `Alt+←` / `Alt+→` | Atrás / adelante |
- **Editar lista**:
  - editor integrado;
  - plantilla de ejemplo;
  - **Importar repos…** desde GitHub o Azure DevOps (equivale a `mfs list`).
    - *Añadir al final* no duplica repos y puede colocarlos bajo un `## Grupo`.
    - *Reemplazar* pide confirmación.
- Las listas **nuevas** solo se pueden crear dentro de la carpeta de trabajo. Las que ya existen se pueden editar estén donde estén.

## Token git

Campo de contraseña en la sección **Token** del lateral:

- **Aplicar** lo envía al servidor, que lo guarda **solo en memoria** mientras el panel está abierto. Después se borra del campo.
- Con un token cargado, el campo queda bloqueado y muestra *cargado en memoria ✓*; **Aplicar** se desactiva. Para cambiarlo, pulsa **Quitar** y pega el nuevo.
- Llega a cada proceso como `MFS_GIT_TOKEN` y git lo pide a través de `git-askpass.sh` (ver [configuración](configuracion.md#repositorios-privados)).
- **Importar repos…** también lo usa si su propio campo de token está vacío.
- Los procesos del panel se lanzan con `GIT_TERMINAL_PROMPT=0`: si git necesita credenciales y no las tiene, falla con un mensaje en lugar de quedarse esperando.

---

## Herramientas

| Herramienta | Qué hace |
|---|---|
| **cURL** | Ejecuta en el servidor un `curl` pegado (bash, cmd, PowerShell o "Copiar como cURL"), sin shell. Muestra código, tiempo, cabeceras y cuerpo (JSON como árbol). Más detalle debajo de la tabla |
| **Base64** | Codifica, decodifica o formatea JSON. Todo ocurre en el navegador |
| **Procesos Node** | Ver la tabla de parada |
| **Doctor** | Revisa el entorno: bash, git, npm, node, VS Code, instalación, CRLF y `mfs update`. Es lo mismo que `mfs doctor`, con cada línea coloreada por nivel |
| **Guía** | Pestañas *Empezar*, *Diagramas* y *README* (el manual instalado) |

El menú **Herramientas** está en la barra superior, a la izquierda de **Run**. Se abre como una tarjeta con sus botones.

Detalle de **cURL**:
- No admite opciones que escriben archivos (`-o`, `-O`, `-D`, `-c`, `-K`, `--trace`…).
- Tiempo máximo: 60 s, o `--max-time` hasta 600 s.
- Respuesta máxima: 10 MB.
- Guarda los últimos 10 comandos en este navegador. Qué se guarda lo decides tú con el selector del diálogo (ver [seguridad](seguridad.md#datos-del-navegador)):
  - **Guardar completo** (por defecto): tal cual, tokens incluidos, listos para volver a ejecutar.
  - **Guardar sin credenciales**: `Authorization`, cookies, `-u` y las API keys se guardan como `***`. Pregunta si ocultar también las credenciales de los comandos ya guardados. Al recuperar uno así, avisa de que hay que volver a pegar el token.
  - **No guardar historial**: no guarda nada y ofrece borrar lo ya guardado.
- Nada cambia el historial sin que lo elijas.

## Navegación y vista

| Atajo | Acción |
|---|---|
| `Ctrl+K` | Paleta de comandos (`Tab` cambia de categoría, `@` busca repos) |
| `/` | Filtro de repos por nombre, rama, grupo, estado o comando |
| `?` | Tabla de atajos |
| `g` + letra | `l` lista · `i` importar · `b` buscar lista · `s` cambios · `p` procesos · `d` doctor · `c` cURL · `v` vista compacta · `h` guía |
| `↑/↓` o `j/k` | Moverse entre tarjetas |
| `Enter` / `Espacio` | Abrir log / marcar |
| `r` `p` `i` `d` `o` `t` | Run, Pull, Install, Detener, VS Code, Terminal |

Además:
- Barra de resumen con contadores que filtran al pulsarlos.
- Vista compacta.
- Divisor redimensionable entre lista y log.
- Grupos plegables.
- Tema (Auto, Claro, Noir, Oscuro, Póster o Tinta; ver LAUNCH PAD en [Capturas](#capturas)), color de acento y modo sin transparencias.
  - Al pasar el ratón, los botones toman el **color de acento** elegido; en Claro y Noir, que son monocromos, la tinta.
  - En los temas planos (Claro, Noir, Póster y Tinta), el relleno de tinta queda para los estados **activos** (menú abierto, pestaña seleccionada, botón pulsado).
- Notificaciones del sistema cuando un repo termina, falla o queda listo con la pestaña en segundo plano (ver [Notificaciones](#notificaciones)).
- Aviso de inactividad, pausas activas y barra de jornada.

Estas preferencias se guardan en el `localStorage` del navegador.

## Notificaciones

Se activan en LAUNCH PAD → Preferencias → **Avisos**. Solo llegan con el panel en segundo plano: otra pestaña, otra ventana o el navegador minimizado.

- **Se agrupan** para no hacer ruido. Los avisos que llegan juntos (en unos 4 s) salen en **una** notificación, por ejemplo *1 con error · 7 listos*, con los nombres en el cuerpo (*a, b, c, d y 3 más*).
  - Un solo aviso se muestra con su nombre y su texto concreto.
- **Suenan solo si hay algún error**, que además va primero. Las de *terminado* y *listo* son silenciosas.
- **Lotes**: una acción sobre varios repos (Pull, Install…) avisa **una vez** al final, con su resumen (*pull: 9 ok · 1 con error*).
- **Al pulsar**: vuelve al panel y abre el log del repo. Con varios errores, filtra la lista por *error*.
- Mientras estás fuera, el título de la pestaña cuenta las notificaciones `(n)` y el favicon muestra un punto rojo.
- Las acciones git en paralelo a un Run también avisan al terminar.
- La pausa activa va aparte y nunca se agrupa con los repos.

## Pausas activas

En LAUNCH PAD → pestaña **Bienestar** → **Pausas activas** (desactivadas por defecto):

| Opción | Efecto |
|---|---|
| Cada 30 / 45 / 60 / 90 / 120 min | Recordatorio a intervalo **fijo**, toques o no el ratón (por ejemplo, durante una llamada) |
| Solo durante la jornada | Fuera del horario de LAUNCH PAD → Jornada no avisa. Con la jornada desactivada, avisa siempre |

- Aparece como un **aviso lateral a la derecha**, no modal:
  - no oscurece la pantalla ni bloquea clics;
  - no quita el foco: puedes seguir trabajando con él a la vista.
- **No interrumpe un flujo en curso.** Si hay un diálogo abierto (commit, confirmación, paleta, cURL…) o el aviso de inactividad, espera a que se cierre y aparece justo después. Nunca salen dos avisos a la vez.
- Propone un ejercicio breve (vista 20-20-20, cuello, caminar, agua, muñecas, respiración) y cuánto llevas sin pausa.
  - **Hecho** cuenta la pausa como hecha y reinicia la cuenta.
  - **Posponer 10 min** la retrasa.
- Con **Avisos** activado y el panel en segundo plano, llega además una notificación del sistema.
  - Se **queda en pantalla** hasta que la atiendes, y vuelve a aparecer en cada pausa aunque la anterior siga en el centro de notificaciones.
  - Si la pausa sigue sin atender y sigues fuera del panel, se repite como mucho **cada 10 min**.
  - Con Avisos desactivado, la sección muestra un recordatorio: sin Avisos, la pausa no llega con el panel en segundo plano.
- Los navegadores frenan los temporizadores de las pestañas ocultas. Por eso el servidor envía un latido por el canal de eventos que ya usa el panel (cada 25 s), y la pausa se comprueba también ahí. No añade procesos ni sondeos.
