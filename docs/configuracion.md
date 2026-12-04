[← Volver al README](../README.md)

# ◌ Configuración

## Archivo de lista

La lista es un `.txt` con un repositorio por línea. Por defecto se llama `listRep.txt` y se lee del directorio actual, que es donde se clonan los repos.

```text
# Comentario: la línea se ignora
## Front
https://github.com/org/shell.git npm run dev #NEW
https://github.com/org/catalog.git
## Servicios
https://github.com/org/api-mock.git node server.js
#> health: /health
https://github.com/org/legacy.git #EXCLUDE
https://usuario@dev.azure.com/org/proyecto/_git/pagos
```

### Reglas de cada línea

| Elemento | Regla |
|---|---|
| URL | Primera palabra de la línea. La carpeta del repo es el último tramo de la URL sin `.git` |
| Comando | El resto de la línea, tal cual: se respetan comillas y espacios (`node -e "console.log('hola')"`). Lo usa `run`. Si no hay ninguno, se usa `npm run start` |
| `#NEW` | Si es la **última** palabra, `run` abre ese repo en una ventana de terminal aparte |
| `#EXCLUDE` | En **cualquier** parte de la línea, la excluye de todas las operaciones |
| `# …` | Una línea que empieza por `#` (aunque tenga espacios delante) es un comentario |
| Líneas vacías | Se ignoran |
| `## Nombre` | Solo panel: agrupa los repos de debajo hasta la siguiente cabecera. La terminal lo trata como comentario |
| `#> health: /ruta` | Solo panel: bajo un repo, consulta esa ruta (o una URL completa) cada 15 s mientras corre |

- Se admiten archivos con saltos de línea de Windows (CRLF).
- Termina el archivo con un salto de línea: sin él, la terminal ignora la última línea. El editor del panel lo añade al guardar.

> [!WARNING]
> El comando de cada línea se ejecuta con `eval` en un shell. Una lista es, en la práctica, un script: usa solo listas de confianza.

### ¿Dónde se ejecuta `#NEW`?

| Sistema | Ventana |
|---|---|
| Windows (Git Bash) | `start bash` |
| macOS | Terminal.app |
| Linux con entorno gráfico | `$TERMINAL`, o el primero disponible de `x-terminal-emulator`, `gnome-terminal`, `konsole`, `xfce4-terminal` y `xterm` |
| Dentro de `tmux` | Una ventana nueva de tmux |
| Sin entorno gráfico | En segundo plano, con la salida en `<repo>/mfs-run.log` |

En el panel, la salida de un repo `#NEW` no aparece en su log: va a esa ventana externa.

---

## Comandos personalizados

| Qué | CLI | Panel |
|---|---|---|
| Comando de `run` de un repo | Resto de la línea en la lista | Igual |
| `run` igual para todos | `-r "npm run dev"` | Campo **Run con** |
| Instalación | `-i "npm ci"` (por defecto `npm install`) | Campo **Install con** |

```bash
mfs -i "npm i --legacy-peer-deps" install
mfs -b develop -i "pnpm install" install
mfs -r "npm run dev" run
```

---

## Repositorios privados

Pon en la URL solo el usuario y da el token por variable de entorno:

```text
https://usuario@dev.azure.com/org/proyecto/_git/repo
```

```bash
read -s MFS_GIT_TOKEN; export MFS_GIT_TOKEN   # pide el token sin mostrarlo
mfs pull
```

- Con `MFS_GIT_TOKEN` definido, git obtiene el token a través de `git-askpass.sh` solo cuando el remoto pide credenciales.
  - El token no se escribe en la lista ni en `.git/config`.
  - Para estos comandos se desactiva el gestor de credenciales del sistema, de modo que tampoco queda guardado ahí.
- `https://usuario:@host/...` (token vacío) equivale a `https://usuario@host/...`.
- Si la URL no tiene usuario, se responde con `MFS_GIT_USER` (por defecto `mfs`).
- Las URLs que ya incluyen `usuario:token@` siguen funcionando, pero dejan el token en la lista y en el `origin` del clon. Para limpiar un clon antiguo:

  ```bash
  git remote set-url origin https://usuario@dev.azure.com/org/proyecto/_git/repo
  ```

- La variable dura lo que dure la terminal. En el panel, el token se introduce en la sección **Token** (ver [panel web](panel-web.md#token-git)).

---

## Generar la lista con `mfs list`

`mfs list` es interactivo y escribe `listRep.txt` en el directorio actual.

> [!WARNING]
> Si `listRep.txt` ya existe, se **sobrescribe**.

1. **Plantilla**: si respondes `s` a la primera pregunta, genera una lista de ejemplo comentada.
2. **GitHub**: escribe una organización o un usuario (si no existe como organización, usa los repos del usuario).
   - El token es opcional y permite ver repos privados.
3. **Azure DevOps**: pega la URL del proyecto o de un repo del proyecto. Formatos aceptados:
   - `https://usuario@dev.azure.com/org/proyecto/_git/repo`
   - `https://org.visualstudio.com/proyecto`
   - `azure:org/proyecto`

   Con solo la organización, lista los repos de todos sus proyectos.
   - Necesita un PAT con permiso *Code: Read*. Si se deja vacío, usa `MFS_GIT_TOKEN`.
   - El token de la URL se ignora: en la lista queda `https://usuario@…`.
4. **Filtro opcional** por nombre:
   - *Contiene*: basta una de las palabras.
   - *No contiene*: se descarta si tiene cualquiera.
   - Las palabras se separan con comas y `*` es comodín (`api-*` = empieza por `api-`).

> [!NOTE]
> En la terminal, el token de **GitHub** se muestra en pantalla mientras se escribe. El de Azure DevOps no se muestra. El panel ofrece la misma importación con un campo de contraseña (**Editar lista → Importar repos…**).

---

## Variables de entorno

| Variable | Uso |
|---|---|
| `MFS_GIT_TOKEN` | Token para repos privados (ver arriba) |
| `MFS_GIT_USER` | Usuario que se entrega a git cuando la URL no trae uno (por defecto `mfs`) |
| `MFS_ONLY` | Procesa solo el repo con ese nombre de carpeta |
| `MFS_BASH` | Ruta a `bash` que usa el panel para lanzar los scripts (Windows: `C:\Program Files\Git\bin\bash.exe`) |
| `MFS_UI_PORT` | Puerto fijo del panel, igual que `--port` |
| `MFS_KEEP_BRANCH` | `1`: `pull` sin `-b` mantiene la rama de cada repo (solo `git pull`) sin preguntar |
| `MFS_YES` | `1`: `mfs kill` sin terminal interactiva (scripts) termina sin pedir confirmación |
| `TERMINAL` | Linux: emulador preferido para los repos `#NEW` |

---

## Archivos que crea mfs

| Ruta | Contenido |
|---|---|
| `~/manager_scripts/` | Instalación (copia de `Manager_install/`) |
| `~/.bashrc` | Bloque entre `# >>> Manager Scripts START` y `# <<< Manager Scripts END` |
| `~/manager_scripts/.source` | Ruta del clon desde el que se instaló (lo usa `mfs update`) |
| `~/manager_scripts/show_border_state` | Preferencia de `mfs border` |
| `~/.cdlist_favorites` | Carpetas favoritas de `cdlist` |
| `~/.mfs_ui/logs/<repo>.log` | Último log de cada repo lanzado desde el panel |
| `~/.mfs_ui/panels/<pid>.json` | Registro de los paneles abiertos |
| `<repo>/mfs-run.log` | Salida de un repo `#NEW` sin entorno gráfico |
