[← Volver al README](../README.md)

# Solución de problemas

**Primero, `mfs doctor`** (o Herramientas → **Doctor** en el panel). Revisa bash 4+, git, npm, node, VS Code, la instalación, el bloque de `~/.bashrc`, los saltos de línea y el clon de `mfs update`, y explica qué falta en cada caso.

| Síntoma | Causa | Solución |
|---|---|---|
| `mfs: command not found` tras instalar | La terminal no ha recargado `~/.bashrc` | Abre una terminal nueva o ejecuta `source ~/.bashrc` |
| `mfs` no existe en zsh | El instalador solo escribe en `~/.bashrc` | Añade a `~/.zshrc`: `source ~/manager_scripts/manager_rc.sh` |
| Errores de sintaxis al instalar en Ubuntu/Debian | Se lanzó con `sh`, que ahí es `dash` | `./manager_install.sh` o `bash manager_install.sh` |
| `cannot execute: required file not found` o `$'\r': command not found` | Scripts con saltos de línea de Windows (CRLF) | Ver [CRLF](#scripts-con-crlf) |
| `El archivo listRep.txt no existe` | No hay lista en el directorio actual | Entra en la carpeta de la lista, pásala como argumento o créala con `mfs list` |
| Falta el último repo de la lista | El archivo no termina en salto de línea | Añade una línea vacía al final |
| `Another git process seems to be running in this repository` | Quedó un `.git/index.lock` de un git interrumpido | Ver [bloqueos](#bloqueos-de-git) |
| `La rama 'x' no existe … (ni local ni remota)` | La rama no está en ese repo | Créala con `mfs -b x newbranch` |
| El clon falla en `mfs pull` | La rama de `-b` (por defecto `main`) no existe en el remoto | `mfs -b <rama-correcta> pull` |
| Push o pull de un repo privado falla en el panel sin pedir nada | El panel no puede preguntar credenciales (`GIT_TERMINAL_PROMPT=0`) | Introduce el token en **Token**, o configura un gestor de credenciales |
| `No se encuentra Node.js` / `necesita Node 18` | `mfs ui` requiere Node 18+ | Instala o actualiza Node |
| El panel no puede ejecutar bash (`Define MFS_BASH…`) | El `bash` del PATH no es el de Git Bash (p. ej. el de WSL) | `export MFS_BASH="C:\Program Files\Git\bin\bash.exe"` |
| `El puerto N está en uso` | `--port` o `MFS_UI_PORT` apuntan a un puerto ocupado | Usa otro puerto, o arranca sin `--port` |
| El botón VS Code falla | `code` no está en el PATH | En VS Code: `Ctrl+Shift+P` → *Shell Command: Install 'code' command in PATH*, y reinicia el panel |
| Una tarjeta avisa de que el puerto sigue ocupado | Algún proceso hijo sobrevivió a la parada | **Procesos Node** en el panel, o `npx kill-port <puerto>` |
| `mfs update` no encuentra el repo de origen | Se borró o movió el clon desde el que se instaló | Clona de nuevo y ejecuta `./manager_install.sh --force` |
| `mfs kill` dice "Sin terminal interactiva…" | Se lanzó desde un script, sin terminal donde confirmar | `MFS_YES=1 mfs kill`, o **Procesos Node** en el panel |
| `mfs pull` pregunta por la rama | Sin `-b` usa `main`, y algún repo está en otra rama | Enter mantiene la rama de cada repo; o usa `mfs -b <rama> pull` |

---

## Scripts con CRLF

El repositorio fuerza LF con `.gitattributes`. Si copiaste los archivos desde Windows, conviértelos y reinstala:

```bash
sudo apt install -y dos2unix
cd manager_scripts/Manager_install
dos2unix *.sh ui/* VERSION readme.md && ./manager_install.sh --force
```

## Bloqueos de git

Git crea `.git/index.lock` mientras escribe y lo borra al terminar. Si un proceso git se interrumpe a mitad (al cerrar la terminal o el panel, con **Detener** o con `mfs kill` durante un pull o un commit), el archivo queda y git rechaza nuevas operaciones.

```bash
mfs unlock      # lista los repos bloqueados y, tras confirmar, borra los bloqueos
```

En el panel, la tarjeta muestra el aviso de bloqueo y un botón **Desbloquear**.

## WSL

- WSL tiene su propio `home` y su propio `~/.bashrc`: instala mfs también dentro de WSL y clona en `~`, no en `/mnt/c/...`.
- Instala Node dentro de Linux. El de Windows no sirve:

  ```bash
  curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.1/install.sh | bash
  source ~/.bashrc && nvm install --lts
  which node      # /home/<usuario>/.nvm/...
  ```

- Panel: `mfs ui --no-open` y abre en el navegador de Windows la URL que muestra.

## Utilidades externas útiles

| Comando | Para qué |
|---|---|
| `npx kill-port 4200` | Liberar un puerto concreto |
| `npx npkill` | Buscar y borrar carpetas `node_modules` |
| `git clean -fn` | Ver qué archivos sin seguimiento borraría `git clean` (simulación) |
