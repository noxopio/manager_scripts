```text
⌘ MFS / 01
──────────────────────────────
Orquestador multirepositorio

Un flujo de trabajo.
Varios repositorios.
──────────────────────────────
```

# MFS — Manager Scripts

CLI en Bash para clonar, actualizar, instalar, ejecutar y versionar varios repositorios git o microfrontends desde una sola lista. Incluye un panel web local opcional.

`Bash` · `Node 18+ (solo panel)` · `MIT`

---

## Visión general

Un frontend dividido en microfrontends, o un producto repartido en varios repositorios, obliga a repetir lo mismo en cada carpeta: `git pull`, `npm install`, `npm run start`, cambiar de rama, hacer commit…

mfs centraliza ese trabajo:
- Describes los repos una vez en un `.txt` y operas sobre todos a la vez desde la terminal (`mfs pull`, `mfs run`, `mfs push`…).
- O usas el panel `mfs ui`, con un log por repo.

Está pensado para desarrolladores que trabajan a diario con varios repositorios en Windows (Git Bash), Linux, WSL o macOS.

---

## ⟡ Funcionalidades

| Área | Qué ofrece |
|---|---|
| Orquestación | Clonar o actualizar (`pull`), instalar dependencias (`install`, `updeps`) y ejecutar el comando de cada repo (`run`), en paralelo. Exclusiones con `#EXCLUDE` y ventana propia con `#NEW` |
| Git | `status`, `commit` (con `git add .`), `push` (nunca `--force`), `checkout`, `newbranch` y `unlock` de bloqueos `index.lock` |
| Procesos | `ps` y `kill` de procesos Node desde la terminal; parada selectiva y por repo desde el panel |
|  Automatización | Un proceso por repo, fallos aislados con código de salida `1` al final, comando de instalación (`-i`) y de ejecución (`-r`) configurables, repos privados con `MFS_GIT_TOKEN` |
| ▧ Panel web | Tarjeta por repo con rama, cambios, puerto y estado de compilación. Acciones individuales y globales, log en vivo por repo, editor e importador de listas (GitHub / Azure DevOps), cURL, Base64 y paleta `Ctrl+K` |

---

## ▧ Vista previa

![Panel mfs ui: repos agrupados, estado git por tarjeta, resumen de un pull y log del repo seleccionado](docs/img/panel.png)

| Importar repos (GitHub / Azure DevOps) | Paleta de comandos `Ctrl+K` |
|---|---|
| ![Importar repos](docs/img/importar-repos.png) | ![Paleta de comandos](docs/img/paleta-comandos.png) |

↗ [Más capturas en la guía del panel web](docs/panel-web.md#capturas)

---

## ⌘ Inicio rápido

**Requisitos**

| Herramienta | Uso |
|---|---|
| Bash | Git Bash en Windows; bash en Linux, WSL o macOS |
| git | Todas las operaciones de repositorio |
| npm (u otro gestor) | Comandos por defecto de `install` y `run` |
| Node.js 18+ | Solo para `mfs ui` |

**Instalar**

```bash
git clone https://github.com/noxopio/manager_scripts.git
cd manager_scripts/Manager_install
chmod +x *.sh
./manager_install.sh          # no uses "sh": en Ubuntu/Debian es dash
source ~/.bashrc              # o abre una terminal nueva
mfs version
```

Conserva la carpeta clonada: `mfs update` hace `git pull` en ella y reinstala. Funciona desde cualquier carpeta, porque siempre actualiza desde el clon con el que instalaste.

**Configurar**: en la carpeta donde quieres los repos, crea `listRep.txt`, a mano o con `mfs list`:

```text
https://github.com/org/shell.git npm run dev #NEW
https://github.com/org/catalog.git
https://github.com/org/legacy.git #EXCLUDE
```

**Usar**

```bash
mfs pull          # clona (--depth=1) o actualiza en main; otra rama: mfs -b develop pull
mfs install       # instala dependencias donde falte node_modules
mfs run           # ejecuta cada repo; Ctrl+C para detener
mfs ui            # panel web en http://127.0.0.1:4777
```

---

## ◌ Configuración

| Elemento de la línea | Significado |
|---|---|
| Primera palabra | URL del repositorio (la carpeta será su nombre sin `.git`) |
| Resto de la línea | Comando de `run` (por defecto `npm run start`) |
| `#NEW` al final | `run` lo abre en otra ventana de terminal |
| `#EXCLUDE` | Excluye la línea |
| `# …` | Comentario |
| `## Grupo` · `#> health: /ruta` | Solo panel: grupos y health check |

Repos privados: `https://usuario@host/...` en la lista y `read -s MFS_GIT_TOKEN; export MFS_GIT_TOKEN` en la terminal. El token no se escribe en la lista ni en `.git/config`.

↗ [Configuración completa](docs/configuracion.md): reglas, `mfs list`, variables de entorno y archivos que crea mfs.

---

## ⌘ Referencia CLI

```text
mfs [-b rama] [-B base] [-i "cmd"] [-r "cmd"] [-m "msg"] <comando> [lista.txt]
```

| Comando | Descripción |
|---|---|
| `pull` | Clona los repos que faltan o cambia a la rama y hace `git pull` |
| `install` / `updeps` | Ejecuta el comando de instalación donde falte `node_modules` / en todos |
| `run` | Ejecuta el comando de cada repo en paralelo |
| `status` | `git status -sb` de cada repo |
| `-m "msg" commit` | `git add .` + `git commit` en los repos con cambios |
| `push` | `git push` (sin upstream: `-u origin HEAD`) |
| `-b rama checkout` | Cambia todos los repos a esa rama (local o remota) |
| `-b rama [-B base] newbranch` | Crea la rama y cambia a ella |
| `unlock` | Quita bloqueos `.git/index.lock` abandonados, con confirmación |
| `ui [lista] [--port N] [--no-open] [--chrome\|--edge\|--tab]` | Panel web local, con tu navegador por defecto (ventana tipo app si es Chromium). `--chrome`, `--edge`, `--tab` o `--browser <ruta>` eligen otro |
| `launcher [nombre]` | Añade la carpeta actual a **Launch Pad**: un único icono que abre el panel de la carpeta que elijas |
| `list` | Genera `listRep.txt` (plantilla o importación GitHub / Azure DevOps) |
| `ps` / `kill` | Lista procesos Node (con su comando y los paneles marcados) / los termina tras confirmar |
| `doctor` | Revisa el entorno (bash, git, npm, node, instalación, CRLF…) y dice qué falta |
| `har a b` | Compara la estructura (campos y tipos, nunca valores) de dos HAR, dos JSON o dos carpetas; detalle en `har-<A>-vs-<B>.md` |
| `help` · `version` · `update` · `border` · `uninstall_manager` | Ayuda, versión, actualización, bordes de mensajes y desinstalación |

> [!WARNING]
> - `mfs pull` sin `-b` usa `main`: si algún repo está en otra rama, avisa y pregunta (Enter mantiene su rama).
> - `commit` incluye los archivos sin seguimiento.
> - `push` actúa sobre toda la lista.
> - `mfs kill` puede terminar **cualquier** proceso Node del equipo: muestra la lista y pide confirmación, con opción de respetar los paneles.

↗ [Referencia completa](docs/cli.md): comportamiento por comando, códigos de salida, alcance de `kill` y navegación `cdlist`.

---

## ▧ Panel web

```bash
cd /ruta/de/los/repos && mfs ui
```

- Escucha solo en `127.0.0.1`, en el 4777 o el siguiente puerto libre.
- Por cada repo lanza el mismo `manager_repo.sh`, así que el resultado es idéntico al de la CLI.
- **Detener todo** solo afecta a lo que lanzó ese panel.
- El token git vive en memoria mientras el panel está abierto.

↗ [Panel web](docs/panel-web.md): operaciones, logs, parada de procesos, herramientas y atajos.

---

## ◇ Seguridad

- Los comandos de la lista y los de `-i` / `-r` se ejecutan con `eval`: usa solo listas de confianza.
- El panel no tiene autenticación: cualquier proceso local puede usar su API. Lo protegen la escucha en `127.0.0.1`, la comprobación de `Host` y la cabecera `X-MFS`.
- El historial de cURL del panel se guarda en el `localStorage` de cada navegador, **completo** por defecto (tokens incluidos). El usuario puede guardarlo sin credenciales (`***`) o no guardarlo.
- Las URLs `usuario:token@` dejan el token en la lista y en `.git/config`. Prefiere `MFS_GIT_TOKEN`.

↗ [Seguridad](docs/seguridad.md): qué se guarda y dónde, y alcance de cada parada.

---

## Solución de problemas

Empieza por `mfs doctor` (o Herramientas → **Doctor** en el panel): revisa el entorno y dice qué falta.

| Síntoma | Solución |
|---|---|
| `mfs: command not found` | `source ~/.bashrc` o una terminal nueva |
| `$'\r': command not found` | Saltos de línea CRLF: `dos2unix *.sh ui/* VERSION readme.md` y reinstalar |
| `Another git process seems to be running` | `mfs unlock` |
| El panel no encuentra bash | `export MFS_BASH="C:\Program Files\Git\bin\bash.exe"` |

↗ [Más problemas y soluciones](docs/solucion-problemas.md)

---

## ∴ Arquitectura

![Arquitectura de mfs](docs/arquitectura.svg)

↗ [Arquitectura y diagramas](docs/arquitectura.md)

---

## Documentación

| Documento | Contenido |
|---|---|
| [docs/configuracion.md](docs/configuracion.md) | Lista, repos privados, `mfs list`, variables de entorno |
| [docs/cli.md](docs/cli.md) | Comandos, opciones, comportamiento y códigos de salida |
| [docs/panel-web.md](docs/panel-web.md) | Panel `mfs ui` |
| [docs/seguridad.md](docs/seguridad.md) | Credenciales, almacenamiento y límites |
| [docs/solucion-problemas.md](docs/solucion-problemas.md) | Errores frecuentes, WSL, CRLF |
| [docs/arquitectura.md](docs/arquitectura.md) | Diagramas del sistema |

Dentro del panel, **Guía → README** muestra el manual instalado ([`Manager_install/readme.md`](Manager_install/readme.md)).

Versión solo terminal, sin panel: `git clone -b v8.0.2 https://github.com/noxopio/manager_scripts.git`

---

## Contribuir

1. Abre un *issue* con el problema o la propuesta: sistema operativo, shell, comando y salida.
2. Para cambios, crea una rama desde `main` y abre un *pull request*.
3. Antes de enviarlo:

   ```bash
   node --test                    # tests del panel (desde la raíz)
   node docs/build-diagrams.js    # si cambias un diagrama; no edites los .svg a mano
   ```

4. Si cambias el comportamiento, actualiza `docs/` y `Manager_install/readme.md`. Este último debe conservar sus títulos de sección, porque la guía del panel enlaza a ellos (el test lo comprueba).

---

## Licencia

[MIT](LICENSE) © 2025 David_Aguirre

```text
──────────────────────────────
Construir. Automatizar. Mejorar.
```
