#!/bin/bash
# Versión: ver el archivo VERSION (mfs version) - Ejecución de procesos en paralelo y gestión de procesos de Node en ejecución
set -e
## Notas de uso:
##Esta version requiere estar en el mismo directorio con el script manager_logs.sh, ya que este contiene las funciones de mensajes. 
# __| |_______________________________________| |__
# __   _______________________________________   __
#   | |                                       | |  
#   | |                                       | |  
#   | |  888b     d888 8888888888  .d8888b.   | |  
#   | |  8888b   d8888 888        d88P  Y88b  | |  
#   | |  88888b.d88888 888        Y88b.       | |  
#   | |  888Y88888P888 8888888     "Y888b.    | |  
#   | |  888 Y888P 888 888            "Y88b.  | |  
#   | |  888  Y8P  888 888              "888  | |  
#   | |  888   "   888 888        Y88b  d88P  | |  
#   | |  888       888 888         "08888P"   | |  
#   | |                                       | |  
# __| |_______________________________________| |__
# __   _______________________________________   __
#   | |                                       | |  

# Este script está diseñado para facilitar la gestión de múltiples repositorios. 
# El script debe ser ejecutado desde la línea de comandos ;
# bash manager_repo.sh
# El script requiere al menos un argumento:
# - El primer argumento debe ser el comando a ejecutar (`pull`, `run`, `install`, `updeps`,list).
# - El segundo argumento es opcional y corresponde al archivo que contiene las URLs de los repositorios.
# 
# bash manager_repo.sh pull listRep.txt

# Si no se proporciona el archivo, el script buscará uno llamado `listRep.txt` en el mismo directorio.
# Si no se encuentra el archivo, se mostrará un mensaje de error y la ejecución se detendrá.
# Si el archivo `listRep.txt` está en un directorio diferente o tiene otro nombre, 
# se debe especificar el nombre del archivo o la ruta completa en el segundo argumento.
# Ejemplo: ./manager_repo.sh pull /listas/urlsRepos.txt

# Uso del script:
# El script debe ser ejecutado  con uno de los siguientes comandos:
# 1. **Pull**: Para clonar o actualizar los repositorios.
#    ./manager_repo.sh pull listRep.txt
# 2. **Run**: Para ejecutar los microfrontends.
#    ./manager_repo.sh run
# 3. **Install**: Para instalar las dependencias en los repositorios.
#    ./manager_repo.sh install listRep.txt
# 4. **Updeps**: Para reinstalar las dependencias.
#    ./manager_repo.sh updeps listRep.txt
# 5. **Kill**: Para matar los procesos de Node en ejecución.
#    bash manager_repo.sh kill
# 6. **List**: Para crear un archivo listRep.txt con los repositorios desde un script externo.
#    bash manager_repo.sh list
# 7. **Ps**: Para mostrar los procesos de Node en ejecución.
#    bash manager_repo.sh ps
# 8. **Uninstall_manager**: Para desinstalar el script.
#    bash manager_repo.sh uninstall_manager
# 9. **Help**: Para mostrar el uso correcto del script.
#    bash manager_repo.sh help


# El archivo `listRep.txt` (nombre por defecto) debe contener las URLs de los repositorios, una por línea.
# Los comentarios (líneas que empiezan con `#`) y los repositorios marcados con `#EXCLUDE` serán ignorados.
# Ejemplo de archivo `listRep.txt`:
# https://github.com/usuario/repo1.git
# https://github.com/usuario/repo2.git
# https://github.com/usuario/repo3.git #EXCLUDE

## Uso de la rama personalizada:
# Puedes especificar una rama  para todas las operaciones mediante la opción -b. 
# Si no se especifica la rama, el script usará la rama predeterminada 'main'.
#
# Ejemplo de uso:
# ./manager_repo.sh -b fix/branch pull listRep.txt
# En este ejemplo, el script ejecutará el comando pull en todos los repositorios de la lista especificada en listRep.txt,
# utilizando la rama 'fix/branch' en lugar de la rama predeterminada 'main'.
#
# Si no se usa la opción -b, el script usará la rama 'main' por defecto para todas las operaciones de git clone, git pull.
#
## Comandos git (sobre todos los repos de la lista, o uno solo con MFS_ONLY=<repo>):
# ./manager_repo.sh status                      -> git status -sb de cada repo
# ./manager_repo.sh -m "fix: mensaje" commit    -> git add . + git commit en los repos con cambios
# ./manager_repo.sh push                        -> git push (sin --force; si no hay upstream usa -u origin HEAD)
# ./manager_repo.sh -b develop checkout         -> cambia de rama (también en clones --depth=1)
# ./manager_repo.sh -b feature/x newbranch      -> crea la rama y cambia a ella
# ./manager_repo.sh -b feature/x -B develop newbranch -> crea desde una rama base específica
#
## Repos privados sin escribir el token en la lista:
# En listRep.txt la URL lleva solo el usuario: https://usuario@dev.azure.com/org/proyecto/_git/repo
# (también vale https://usuario:@...). El token se da por variable de entorno:
#   read -s MFS_GIT_TOKEN; export MFS_GIT_TOKEN
# Las URLs que ya traen usuario:token siguen funcionando igual.
#
## Uso de un comando de instalación personalizado:
# Con la opción -i se cambia el comando que usan 'install' y 'updeps' (por defecto 'npm install').
# Con -r se sobrescribe el comando de 'run'; si se omite, se usa el comando de cada línea del .txt.
# Ejemplos:
# ./manager_repo.sh -i "npm i --legacy-peer-deps" install listRep.txt
# ./manager_repo.sh -i "npm ci" updeps
# ./manager_repo.sh -b develop -i "pnpm install" install   (se puede combinar con -b)
# Al ejecutar cualquiera de los comandos, el script mostrará el progreso y los resultados de cada operación en la terminal.
 

## Matar los procesos de Node
#  matar un puerto específico con:
# npx kill-port 4200
#
# Para facilitar la tarea de matar procesos de Node, puedes crear un alias:
# alias toolKill='ps aux | grep "[n]ode" | awk '\''{print $1}'\'' && kill $(ps aux | grep "[n]ode" | awk '\''{print $1}'\'')'
#source ~/.bashrc # Para recargar el archivo de configuración de bash y aplicar los cambios.
# Luego, puedes usar el alias `toolKill` para matar los procesos de Node en ejecución.

# Si tiene problemas con los permisos de ejecución, puede usar el siguiente comando
# chmod +x manager_repo.sh
source "$(dirname "$0")/manager_logs.sh"

FILE_NAME="$(basename "$0")"
COMMANDS=("pull" "run" "install" "updeps" "kill" "list" "ps" "uninstall_manager" "help" "ui" "status" "commit" "push" "checkout" "newbranch" "unlock" "version" "update" "doctor" "launcher" "hub" "har")
# Las lecturas de git (status) no toman el index.lock "opcional": si se cortan no dejan bloqueos.
export GIT_OPTIONAL_LOCKS=0
BRANCH="main"  # Rama por defecto (sin -b, pull usa la de cada repo: "#> branch:" o la rama por defecto del remoto)
BRANCH_SET=0
INSTALL_SET=0  # 1 si se pasó -i: entonces manda sobre el "#> install:" de cada repo
BASE_BRANCH=""  # Rama base opcional solo para newbranch; vacío = HEAD actual
INSTALL_CMD="npm install"  # Comando de instalación por defecto (install / updeps)
RUN_CMD=""  # Sobrescritura opcional del comando run (vacío = usar el comando de la lista)
COMMIT_MSG=""  # Mensaje para 'commit' (opción -m)

## Token git sin guardarlo en la lista: si MFS_GIT_TOKEN está definido, git lo pide vía GIT_ASKPASS
## solo cuando el remoto exige credenciales. Las URLs que ya traen usuario:token siguen funcionando igual.
if [ -n "$MFS_GIT_TOKEN" ]; then
    askpass="$(dirname "$0")/git-askpass.sh"
    command -v cygpath >/dev/null 2>&1 && askpass="$(cygpath -m "$askpass")"
    export GIT_ASKPASS="$askpass"
    # Desactiva el gestor de credenciales solo para estos comandos (no guarda el token en el almacén del sistema)
    export GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=credential.helper GIT_CONFIG_VALUE_0=
fi

## Espera a los procesos en segundo plano indicados y devuelve error si alguno falló
## (un "wait" sin argumentos siempre devuelve 0 y ocultaba los fallos).
JOB_FAILED=0
wait_pids() {
    local pid
    for pid in "$@"; do
        wait "$pid" || JOB_FAILED=1
    done
}

## Procesos de Node: una línea "PID<TAB>PID_WINDOWS<TAB>comando" por proceso cuyo ejecutable es node.
## - Linux/macOS: "ps -eo pid=,args=" (en "ps aux" la 1.ª columna es el usuario, no el PID).
## - Git Bash: su ps (MSYS) no admite -o; se usa "ps -W" (ver abajo) y las dos primeras columnas son el PID de Windows.
## Antes se tomaba cualquier línea que contuviera "node" (también rutas con node_modules, nodemon…).
node_procs() {
    if [ -n "$(ps -eo pid= 2>/dev/null | head -1)" ]; then
        ps -eo pid=,args= | awk '{ pid = $1; $1 = ""; sub(/^ +/, ""); if ($0 ~ /^([^ ]*\/)?node(\.exe)?( |$)/) print pid "\t" pid "\t" $0 }'
    else
        # Git Bash: "ps -W" incluye los procesos de Windows que no nacieron de bash (p. ej. el panel que abre el
        # selector Launch Pad, o un node lanzado desde VS Code); "ps aux" solo veía los de Git Bash.
        # Columnas: [estado] PID PPID PGID WINPID TTY UID STIME COMMAND. STIME es "09:05:28" o "Dec 11" (dos
        # palabras), así que el comando empieza en el campo 8 o en el 9. Se imprime el PID de Windows (el de
        # tasklist, el panel y el Administrador de tareas) y sin repetir: un node lanzado desde bash sale dos veces.
        ps -W | awk 'NR > 1 {
            o = ($1 ~ /^[0-9]+$/) ? 0 : 1
            win = $(4 + o); s = ($(7 + o) ~ /:/) ? 8 + o : 9 + o
            cmd = $s; for (i = s + 1; i <= NF; i++) cmd = cmd " " $i
            if (tolower(cmd) ~ /(^|[\\\/])node(\.exe)?$/ && !seen[win]++) print win "\t" win "\t" cmd
        }'
    fi
}
## Puertos TCP en escucha: una línea "PID<TAB>puertos" (PID de Windows en Git Bash; varios puertos separados por coma).
## - Windows: "netstat -ano -p TCP". Se reconoce la escucha por la dirección remota ":0" y no por la palabra
##   LISTENING, que cambia con el idioma del sistema (ESCUCHANDO en español). Igual que parseNetstat del panel.
## - Linux/macOS: "lsof -nP -iTCP -sTCP:LISTEN". Sin la herramienta no imprime nada (la columna queda en "-").
proc_ports() {
    if command -v tasklist >/dev/null 2>&1; then
        netstat -ano -p TCP 2>/dev/null | awk '$1 ~ /^TCP/ && $3 ~ /:0$/ { n = split($2, a, ":"); print $NF "\t" a[n] }'
    elif command -v lsof >/dev/null 2>&1; then
        lsof -nP -iTCP -sTCP:LISTEN 2>/dev/null | awk 'NR > 1 { n = split($9, a, ":"); print $2 "\t" a[n] }'
    # if/else y no "p[$1] = ($1 in p) ? …": mawk (Debian/Ubuntu) crea p[$1] antes de evaluar "in" y el primer
    # puerto salía como ",4200". Así funciona igual en gawk, mawk y el awk de macOS.
    fi | awk -F'\t' '!seen[$0]++ { if ($1 in p) p[$1] = p[$1] "," $2; else p[$1] = $2 } END { for (k in p) print k "\t" p[k] }'
}
## PIDs (de Windows en Git Bash) de los paneles "mfs ui" abiertos: los registra el panel en ~/.mfs_ui/panels/<pid>.json
panel_pids() {
    cat "$HOME"/.mfs_ui/panels/*.json 2>/dev/null | grep -o '"pid":[0-9]*' | cut -d: -f2
}
## PID del selector Launch Pad abierto (mfs hub), si lo hay: lo registra en ~/.mfs_ui/hub.json
hub_pid() {
    grep -o '"pid":[0-9]*' "$HOME/.mfs_ui/hub.json" 2>/dev/null | cut -d: -f2
}
## Pinta la lista de NODE_PROCS (PID, puerto en escucha, comando y si es un panel), sin mensajes.
## Quien la llama decide el mensaje de antes.
list_node_procs() {
    local panels hub pid winpid cmd tag ports
    local -A port_of=()
    panels=" $(panel_pids | tr '\n' ' ') "
    hub="$(hub_pid)"
    while IFS=$'\t' read -r pid ports; do [ -n "$pid" ] && port_of["$pid"]="$ports"; done <<< "$(proc_ports)"
    NODE_PANEL_COUNT=0
    printf '\t%-8s %-12s %s\n' "PID" "PUERTO" "COMANDO"
    while IFS=$'\t' read -r pid winpid cmd; do
        tag=""
        if [[ "$panels" == *" $winpid "* ]]; then tag="  ← panel mfs ui"; NODE_PANEL_COUNT=$((NODE_PANEL_COUNT + 1))
        elif [ -n "$hub" ] && [ "$winpid" = "$hub" ]; then tag="  ← selector Launch Pad"; NODE_PANEL_COUNT=$((NODE_PANEL_COUNT + 1)); fi
        printf '\t%-8s %-12s %s%s\n' "$pid" "${port_of[$winpid]:--}" "$cmd" "$tag"
    done <<< "$NODE_PROCS"
}

## mfs kill: muestra lo que va a terminar y pide confirmación (en una terminal). Sin terminal (scripts)
## solo continúa con MFS_YES=1. Opción de respetar los paneles mfs ui abiertos.
kill_node_processes() {
    local answer targets="" pid winpid cmd panels n
    NODE_PROCS="$(node_procs)"
    if [ -z "$NODE_PROCS" ]; then log_info "No hay procesos de Node en ejecución."; exit 0; fi
    log_warning "mfs kill termina TODOS los procesos de Node de este equipo que ve la terminal, no solo los de mfs:"
    list_node_procs
    if [ -t 0 ]; then
        log_info "¿Terminar estos procesos?"
        if [ "$NODE_PANEL_COUNT" -gt 0 ]; then
            printf "\t[s] todos  ·  [p] todos menos los paneles mfs ui y Launch Pad  ·  [n] cancelar (Enter = n): "
        else
            printf "\t[s] sí  ·  [n] cancelar (Enter = n): "
        fi
        read -r answer
    elif [ "$MFS_YES" = 1 ]; then
        answer="s"
    else
        log_error "Sin terminal interactiva no se pide confirmación: para usarlo en un script, MFS_YES=1 mfs kill"
        exit 1
    fi
    case "$answer" in
        [sS]|[pP]) ;;
        *) log_info "Cancelado: no se terminó ningún proceso. Para algo selectivo usa Procesos Node en el panel o npx kill-port <puerto>."; exit 0 ;;
    esac
    panels=" $(panel_pids | tr '\n' ' ') $(hub_pid) "   # [p] respeta los paneles y el selector Launch Pad
    n=0
    while IFS=$'\t' read -r pid winpid cmd; do
        if [[ "$answer" == [pP] && "$panels" == *" $winpid "* ]]; then continue; fi
        targets+="$pid "; n=$((n + 1))
    done <<< "$NODE_PROCS"
    if [ -z "$targets" ]; then log_info "No queda ningún proceso que terminar."; exit 0; fi
    if command -v taskkill >/dev/null 2>&1; then
        # Windows: son PIDs de Windows y "kill" de MSYS no alcanza a los procesos que no nacieron de Git Bash
        for pid in $targets; do taskkill //F //PID "$pid" >/dev/null 2>&1 || true; done
    else
        # shellcheck disable=SC2086
        kill $targets 2>/dev/null || true
    fi
    log_success "Procesos terminados: $n (${targets% })"
}
# mfs ps: procesos de Node en ejecución, con su comando y si son paneles mfs ui
ps_process() {
    NODE_PROCS="$(node_procs)"
    if [ -z "$NODE_PROCS" ]; then log_info "No hay procesos de Node en ejecución."; exit 0; fi
    log_info "Procesos de Node en ejecución:"
    list_node_procs
}
 
## Procesar las opciones de línea de comandos
while getopts ":b:B:i:r:m:" opt; do
    case "$opt" in
        b) BRANCH="$OPTARG"; BRANCH_SET=1 ;;  # Rama objetivo personalizada
        B) BASE_BRANCH="$OPTARG" ;;  # Rama base de newbranch
        i) INSTALL_CMD="$OPTARG"; INSTALL_SET=1 ;;  # Comando de instalación personalizado
        r) RUN_CMD="$OPTARG" ;;  # Comando run personalizado
        m) COMMIT_MSG="$OPTARG" ;;  # Mensaje de commit
        \?) echo "Opción no válida: -$OPTARG"; exit 1 ;;
    esac
done
shift $((OPTIND - 1))
## Verificar si se proporciona el primer argumento 
if [ $# -lt 1 ]; then
      
        log_error "Se requiere al menos un argumento y el archivo .txt."
        log_info 'Usa el comando "help" para ver el uso correcto del script.'
        log_warning "Por defecto el script buscara el .txt  llamado 'listRep.txt' en el directorio actual."
        log_description "Uso: ./$(basename "$0") [${COMMANDS[*]}] [archivo_lista]" "no-prefix"
        # show_usage
    exit 1
fi
if [ "$1" = "newbranch" ] && [ "$BRANCH_SET" -ne 1 ]; then
    log_error "Indica el nombre de la rama nueva: mfs -b feature/nombre newbranch [lista.txt]"
    exit 1
fi
## Diagnóstico del entorno (mfs doctor; también Herramientas → Doctor en el panel).
## Una línea por comprobación: [OK] / [AVISO] / [FALLO] / [INFO]. Devuelve 1 si hay algún FALLO.
## Va antes de cualquier "declare -A", así funciona incluso con un bash antiguo y puede avisar de ello.
doctor_check() {
    local fails=0 warns=0 v src crlf f n dir
    dir="$(cd "$(dirname "$0")" && pwd)"
    doc_ok()   { printf '[OK]    %s\n' "$1"; }
    doc_warn() { printf '[AVISO] %s\n' "$1"; warns=$((warns + 1)); }
    doc_fail() { printf '[FALLO] %s\n' "$1"; fails=$((fails + 1)); }
    doc_info() { printf '[INFO]  %s\n' "$1"; }

    printf 'mfs doctor · mfs %s · %s\n\n' "$(cat "$dir/VERSION" 2>/dev/null || echo '?')" "$dir"

    # Herramientas
    if [ "${BASH_VERSINFO[0]:-0}" -ge 4 ]; then doc_ok "bash $BASH_VERSION"
    else doc_fail "bash $BASH_VERSION: mfs necesita bash 4 o superior (en macOS: brew install bash)"; fi
    if command -v git >/dev/null 2>&1; then doc_ok "$(git --version)"
    else doc_fail "git no está instalado o no está en el PATH"; fi
    if command -v npm >/dev/null 2>&1; then doc_ok "npm $(npm --version 2>/dev/null)"
    else doc_warn "npm no está en el PATH: lo usan install, updeps y run por defecto"; fi
    if command -v node >/dev/null 2>&1; then
        v="$(node -p 'process.versions.node' 2>/dev/null)"
        if [ "${v%%.*}" -ge 18 ] 2>/dev/null; then doc_ok "node $v (panel mfs ui)"
        else doc_warn "node $v: el panel mfs ui necesita Node 18 o superior"; fi
    else
        doc_warn "node no está instalado: solo hace falta para el panel mfs ui"
    fi
    if command -v code >/dev/null 2>&1; then doc_ok "VS Code (code) en el PATH"
    else doc_warn "code no está en el PATH: el botón VS Code del panel no funcionará (VS Code → Shell Command: Install 'code' command in PATH)"; fi

    # Instalación
    if [ -d "$INSTALL_DIR" ]; then doc_ok "instalado en $INSTALL_DIR (versión $(cat "$INSTALL_DIR/VERSION" 2>/dev/null || echo '?'))"
    else doc_warn "no hay instalación en $INSTALL_DIR: instala con ./manager_install.sh"; fi
    if grep -q "# >>> Manager Scripts START" "$HOME/.bashrc" 2>/dev/null; then doc_ok "~/.bashrc carga mfs"
    else doc_warn "~/.bashrc no carga mfs: reinstala con ./manager_install.sh (con zsh: source ~/manager_scripts/manager_rc.sh en ~/.zshrc)"; fi
    crlf=""
    for f in "$dir"/*.sh; do
        grep -q $'\r' "$f" 2>/dev/null && crlf+="$(basename "$f") "
    done
    if [ -z "$crlf" ]; then doc_ok "scripts con saltos de línea LF"
    else doc_fail "scripts con saltos de línea de Windows (CRLF): ${crlf% }. Convierte con dos2unix y reinstala"; fi
    src="$(cat "$dir/.source" 2>/dev/null)"
    if [ -n "$src" ] && git -C "$src" rev-parse --is-inside-work-tree >/dev/null 2>&1; then doc_ok "mfs update: clon de origen en $src"
    elif [ -n "$src" ]; then doc_warn "mfs update no funcionará: $src ya no es un clon git. Clona de nuevo e instala con --force"
    else doc_info "sin .source (se ejecuta desde el repo, no desde la instalación): mfs update solo funciona instalado"; fi
    if [ -f "$dir/tools/har-compare/cli.js" ]; then doc_ok "mfs har: comparador HAR/JSON instalado"
    else doc_warn "falta tools/har-compare/cli.js: mfs har no funcionará (reinstala con ./manager_install.sh --force)"; fi
    if [ -n "$MFS_BASH" ]; then
        if [ -e "$MFS_BASH" ]; then doc_ok "MFS_BASH: $MFS_BASH"
        else doc_warn "MFS_BASH apunta a una ruta que no existe: $MFS_BASH"; fi
    fi

    # Contexto actual
    if [ -f listRep.txt ]; then
        n=$(grep -cvE '^[[:space:]]*(#|$)' listRep.txt 2>/dev/null || true)
        doc_info "listRep.txt en $(pwd): ${n:-0} línea(s) de repos"
    else
        doc_info "no hay listRep.txt en $(pwd) (créalo con mfs list o pasa otra lista)"
    fi
    if [ -n "$MFS_GIT_TOKEN" ]; then doc_info "MFS_GIT_TOKEN definido (para repos privados)"
    else doc_info "MFS_GIT_TOKEN no definido (solo hace falta para repos privados)"; fi

    printf '\n%s fallo(s) · %s aviso(s)\n' "$fails" "$warns"
    [ "$fails" -eq 0 ]
}

## mfs launcher: un único acceso directo «Launch Pad» (Escritorio y Menú Inicio) que abre el selector de carpetas
## (ui/hub.js, http://127.0.0.1:4776). "mfs launcher" añade la carpeta actual a su lista (~/.mfs_ui/folders.tsv,
## gestionada por ui/folders.js) y, la primera vez, crea el icono. Desde el selector se abre el panel de cualquier
## carpeta de la lista, o se reutiliza el que ya esté abierto.
## Windows: .lnk con la consola del selector minimizada. Linux: .desktop. macOS: .command.
## El icono se apunta en ~/.mfs_ui/launchers.txt (para --remove y la desinstalación).
LAUNCHERS_FILE="$HOME/.mfs_ui/launchers.txt"
LAUNCHER_NAME="Launch Pad"

launcher_remember() {
    mkdir -p "$(dirname "$LAUNCHERS_FILE")"
    { grep -vxF "$1" "$LAUNCHERS_FILE" 2>/dev/null || true; echo "$1"; } > "$LAUNCHERS_FILE.tmp" && mv "$LAUNCHERS_FILE.tmp" "$LAUNCHERS_FILE"
}
launcher_forget_file() {
    [ -f "$LAUNCHERS_FILE" ] || return 0
    { grep -vxF "$1" "$LAUNCHERS_FILE" || true; } > "$LAUNCHERS_FILE.tmp" && mv "$LAUNCHERS_FILE.tmp" "$LAUNCHERS_FILE"
}

# Ruta que entiende Node (en Git Bash, la de Windows)
native_path() { if command -v cygpath >/dev/null 2>&1; then cygpath -w "$1"; else printf '%s' "$1"; fi; }

# Copia de mfs que usará el icono: la instalada si ya trae el selector; si no (sin instalar o anterior a 8.30), la del repo
launcher_paths() {
    local here
    here="$(cd "$(dirname "$0")" && pwd)"
    if [ -f "$INSTALL_DIR/ui/hub.js" ]; then L_DIR="$INSTALL_DIR"; else L_DIR="$here"; fi
    L_SCRIPT="$L_DIR/manager_repo.sh"
    L_UI="$L_DIR/ui"
}
launcher_folders() { node "$(native_path "$L_UI/folders.js")" "$@"; }

# Crea (o reescribe, para que apunte a la copia actual) el icono único «Launch Pad»
launcher_icon() {
    local script="$L_SCRIPT" icon="$L_UI/launchpad" cmd fresh=1 f
    if [ -s "$LAUNCHERS_FILE" ]; then
        while IFS= read -r f; do [ -e "$f" ] && fresh=0; done < "$LAUNCHERS_FILE"
    fi
    command -v cygpath >/dev/null 2>&1 && script="$(cygpath -m "$script")"
    case "$script" in *"'"*) log_error "La ruta de mfs contiene comillas simples ('): no se puede crear el acceso directo."; return 1 ;; esac
    # Abre el selector; si falla, la consola espera Enter para que se pueda leer el error
    cmd="'$script' hub || { echo; read -rp 'Launch Pad terminó con un error. Pulsa Enter para cerrar...'; }"

    if command -v cygpath >/dev/null 2>&1 && command -v powershell.exe >/dev/null 2>&1; then
        # Windows (Git Bash): .lnk con WScript.Shell. Los valores van por variables de entorno: sin problemas de comillas
        local bash_exe out p
        bash_exe="$(cygpath -w /)bin\\bash.exe"
        [ -f "$(cygpath -u "$bash_exe")" ] || bash_exe="$(cygpath -w "$BASH")"
        out="$(MFS_LNK_NAME="$LAUNCHER_NAME" MFS_LNK_TARGET="$bash_exe" MFS_LNK_ARGS="-lc \"$cmd\"" \
            MFS_LNK_DIR="$(cygpath -w "$HOME")" MFS_LNK_ICON="$(cygpath -w "$icon.ico")" \
            powershell.exe -NoProfile -NonInteractive -Command '
                $ErrorActionPreference = "Stop"
                [Console]::OutputEncoding = [Text.Encoding]::UTF8   # rutas con tildes (p. ej. Escritorio en OneDrive)
                $sh = New-Object -ComObject WScript.Shell
                foreach ($folder in @([Environment]::GetFolderPath("Desktop"), [Environment]::GetFolderPath("Programs"))) {
                    $path = Join-Path $folder ($env:MFS_LNK_NAME + ".lnk")
                    $l = $sh.CreateShortcut($path)
                    $l.TargetPath = $env:MFS_LNK_TARGET
                    $l.Arguments = $env:MFS_LNK_ARGS
                    $l.WorkingDirectory = $env:MFS_LNK_DIR
                    $l.WindowStyle = 7
                    $l.IconLocation = $env:MFS_LNK_ICON + ",0"
                    $l.Description = "Launch Pad: elige una carpeta y abre su panel mfs"
                    $l.Save()
                    Write-Output $path
                }' | tr -d '\r')" || { log_error "No se pudo crear el acceso directo (PowerShell)."; return 1; }
        while IFS= read -r p; do
            [ -n "$p" ] || continue
            launcher_remember "$(cygpath -u "$p")"
            [ "$fresh" = 1 ] && log_info "Creado: $p"
        done <<< "$out"
    elif [ "$(uname)" = "Darwin" ]; then
        local file="$HOME/Desktop/$LAUNCHER_NAME.command"
        printf '#!/bin/bash\n%s\n' "$cmd" > "$file" && chmod +x "$file" || { log_error "No se pudo crear $file"; return 1; }
        launcher_remember "$file"; [ "$fresh" = 1 ] && log_info "Creado: $file"
    else
        local apps="${XDG_DATA_HOME:-$HOME/.local/share}/applications" desk file entry
        desk="$(command -v xdg-user-dir >/dev/null 2>&1 && xdg-user-dir DESKTOP || echo "$HOME/Desktop")"
        entry="[Desktop Entry]
Type=Application
Name=$LAUNCHER_NAME
Comment=Elige una carpeta y abre su panel mfs
Exec=bash -lc \"$cmd\"
Icon=$icon.png
Terminal=true
Categories=Development;"
        mkdir -p "$apps"
        for file in "$apps/mfs-launchpad.desktop" "$desk/mfs-launchpad.desktop"; do
            [ -d "$(dirname "$file")" ] || continue
            printf '%s\n' "$entry" > "$file" && chmod +x "$file" || continue
            command -v gio >/dev/null 2>&1 && gio set "$file" metadata::trusted true 2>/dev/null
            launcher_remember "$file"; [ "$fresh" = 1 ] && log_info "Creado: $file"
        done
    fi
    return 0
}

# Accesos de 8.29 (uno por carpeta, «Launch Pad - x»): su carpeta pasa a la lista y el icono se borra
launcher_migrate() {
    [ -s "$LAUNCHERS_FILE" ] || return 0
    local f base dir label n=0 args
    while IFS= read -r f; do
        base="$(basename "$f")"
        case "$base" in "Launch Pad - "*.lnk|"Launch Pad - "*.command|mfs-launchpad-*.desktop) ;; *) continue ;; esac
        if [ -e "$f" ]; then
            if [[ "$base" == *.lnk ]] && command -v powershell.exe >/dev/null 2>&1; then
                args="$(MFS_LNK="$(cygpath -w "$f")" powershell.exe -NoProfile -NonInteractive -Command \
                    '[Console]::OutputEncoding = [Text.Encoding]::UTF8; (New-Object -ComObject WScript.Shell).CreateShortcut($env:MFS_LNK).Arguments' | tr -d '\r')"
            else
                args="$(cat "$f")"
            fi
            dir="$(printf '%s' "$args" | sed -n "s/.*cd '\([^']*\)'.*/\1/p" | head -1)"
            label="${base#Launch Pad - }"; label="${label#mfs-launchpad-}"; label="${label%.*}"
            if [ -n "$dir" ]; then launcher_folders add "$(native_path "$dir")" "$label" >/dev/null && n=$((n + 1)); fi
            rm -f "$f"
        fi
        launcher_forget_file "$f"
    done < <(cat "$LAUNCHERS_FILE")
    [ "$n" -gt 0 ] && log_info "$n acceso(s) por carpeta de la versión anterior pasan a la lista de Launch Pad (y se quitan sus iconos)."
    return 0
}

launcher_add() {
    command -v node >/dev/null 2>&1 || { log_error "No se encuentra Node.js (lo necesita el panel). Instala Node 18 o superior."; return 1; }
    launcher_paths
    launcher_migrate
    local res here
    here="$(native_path "$(pwd)")"
    res="$(launcher_folders add "$here" ${1:+"$1"})" || { log_error "No se pudo guardar la carpeta en la lista."; return 1; }
    launcher_icon || return 1
    if [ "${res%%$'\n'*}" = "añadida" ]; then log_success "Carpeta añadida a Launch Pad: $here"
    else log_success "La carpeta ya estaba en Launch Pad${1:+ (nombre: $1)}: $here"; fi
    # Otra carpeta con el mismo nombre: se añade igual, pero se avisa (en el selector se distinguen por la carpeta padre)
    local _tag other_name other_dir
    if IFS=$'\t' read -r _tag other_name other_dir < <(printf '%s\n' "$res" | grep '^mismo-nombre'); then
        log_warning "Ya hay otra carpeta llamada «$other_name» en Launch Pad: $other_dir"
        log_info "Para distinguirlas, ponle otro nombre: mfs launcher ${other_name}-$(basename "$(dirname "$(pwd)")")"
    fi
    log_info "Ábrela con el icono «$LAUNCHER_NAME» del Escritorio o del Menú Inicio.  ·  mfs launcher --list para ver todas"
}

launcher_list() {
    command -v node >/dev/null 2>&1 || { log_error "No se encuentra Node.js."; return 1; }
    launcher_paths
    local out dir name used state
    out="$(launcher_folders list)"
    if [ -z "$out" ]; then log_info "Launch Pad no tiene carpetas. Añade una con: mfs launcher (desde la carpeta)"; return 0; fi
    printf "\n  %-24s %-20s %s\n" "NOMBRE" "ÚLTIMO USO (UTC)" "CARPETA"
    while IFS=$'\t' read -r dir name used state; do
        if [ "$state" = "falta" ]; then name="⚠ $name"; used="no existe"
        elif [ "$used" = "-" ]; then used="sin usar"
        else used="${used:0:10} ${used:11:5}"; fi   # 2026-12-11T19:17:21Z → 2026-12-11 19:17 (UTC)
        printf "  %-24s %-20s %s\n" "$name" "$used" "$dir"
    done <<< "$out"
    echo
}

launcher_forget() {
    command -v node >/dev/null 2>&1 || { log_error "No se encuentra Node.js."; return 1; }
    launcher_paths
    if [ "$(launcher_folders forget "$(native_path "$(pwd)")")" = "quitada" ]; then log_success "Carpeta quitada de Launch Pad: $(pwd)"
    else log_info "Esta carpeta no estaba en Launch Pad."; fi
}

launcher_remove() {
    local f n=0
    if [ -s "$LAUNCHERS_FILE" ]; then
        while IFS= read -r f; do
            [ -n "$f" ] || continue
            if [ -e "$f" ]; then rm -f "$f" && log_info "Eliminado: $f" && n=$((n + 1)); fi
        done < "$LAUNCHERS_FILE"
    fi
    rm -f "$LAUNCHERS_FILE" "$HOME/.mfs_ui/folders.tsv" "$HOME/.mfs_ui/hub.json"
    log_success "Launch Pad quitado: $n acceso(s) directo(s) y la lista de carpetas."
}

launcher_command() {
    case "$1" in
        --remove) launcher_remove ;;
        --list) launcher_list ;;
        --forget) launcher_forget ;;
        --help|-h)
            log_info "Uso: mfs launcher [nombre]   (añade la carpeta actual a Launch Pad; la primera vez crea el icono)" "no-prefix"
            log_info "     mfs launcher --list     (carpetas de Launch Pad; ⚠ las que ya no existen)" "no-prefix"
            log_info "     mfs launcher --forget   (quita la carpeta actual de la lista)" "no-prefix"
            log_info "     mfs launcher --remove   (quita el icono y la lista)" "no-prefix"
            ;;
        -*) log_error "Opción desconocida: $1 (usa mfs launcher --help)"; return 1 ;;
        *) launcher_add "$1" ;;
    esac
}

handle_non_list_command() {
     local cmd="$1"
     case "$cmd" in
     launcher)
     launcher_command "${2:-}" || exit 1
     ;;
     hub)
     # Selector «Launch Pad» (lo abre el icono de mfs launcher). Uso: mfs hub [--no-open] [--chrome|--edge|--tab|--browser <valor>]
     if ! command -v node >/dev/null 2>&1; then
         log_error "No se encuentra Node.js. Instala Node 18 o superior: https://nodejs.org"
         exit 1
     fi
     # Los paneles que abre el selector necesitan saber dónde está bash (igual que mfs ui)
     if [ -z "$MFS_BASH" ]; then
         if command -v cygpath >/dev/null 2>&1; then export MFS_BASH="$(cygpath -w "$BASH")"; else export MFS_BASH="$BASH"; fi
     fi
     node "$(dirname "$0")/ui/hub.js" "${@:2}"
     ;;
     doctor)
     doctor_check || exit 1
     ;;
     har)
     # Compara la estructura de dos HAR / JSON / carpetas. Uso: mfs har <a> <b> [opciones de cli.js]
     # Resumen en consola y detalle en har-<A>-vs-<B>.md (o --out). Código: 0 sin cambios, 1 cambios, 2 error.
     if ! command -v node >/dev/null 2>&1; then
         log_error "No se encuentra Node.js (lo necesita mfs har). Instala Node 16 o superior: https://nodejs.org"
         exit 2
     fi
     MFS_HAR=1 node "$(dirname "$0")/tools/har-compare/cli.js" "${@:2}" --auto-out
     exit $?
     ;;
     list)
     log_info "Ejecutando comando list..."
    "$HOME/manager_scripts/url_extractor.sh"
     ;;
     kill)
     log_info "Ejecutando comando kill..."
     kill_node_processes
     ;;
     ps)
     log_info "Ejecutando comando ps..."
     ps_process
     ;;
     uninstall_manager)
     log_info "Ejecutando comando uninstall_manager..."
     "$HOME/manager_scripts/manager_uninstall.sh"
     ;;
     help)
     help
     ;;

     border)
     border_show
     ;;
     version)
     echo "mfs $(cat "$(dirname "$0")/VERSION" 2>/dev/null || echo "desconocida")"
     ;;

     update)
     # Actualiza desde el repo de origen (guardado por el instalador en .source) y reinstala
     src="$(cat "$(dirname "$0")/.source" 2>/dev/null)"
     if [ -z "$src" ] || [ ! -f "$src/manager_install.sh" ]; then
         log_error "No se encuentra el repo de origen de la instalación. Reinstala con: ./manager_install.sh --force"
         exit 1
     fi
     log_info "Actualizando desde $src ..."
     git -C "$src" pull --ff-only || { log_error "git pull falló en $src (¿cambios locales?)"; exit 1; }
     # exec: este script se borra durante la reinstalación, así que se reemplaza el proceso
     MFS_UPDATE=1 exec bash "$src/manager_install.sh" --force
     ;;

     ui)
     # Uso: mfs ui [lista.txt] [--port N] [--no-open] [--reuse] [--chrome|--edge|--tab|--browser <valor>]
     # --reuse: si ya hay un panel abierto en esta carpeta, abre ese en el navegador en vez de arrancar otro
     if ! command -v node >/dev/null 2>&1; then
         log_error "No se encuentra Node.js. Instala Node 18 o superior: https://nodejs.org"
         exit 1
     fi
     node_major="$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null)"
     if [ -z "$node_major" ] || [ "$node_major" -lt 18 ]; then
         log_error "El panel necesita Node 18 o superior (tienes $(node --version 2>/dev/null))."
         exit 1
     fi
     if ! command -v git >/dev/null 2>&1; then
         log_error "No se encuentra git. Instala Git (en Windows, Git for Windows incluye Git Bash)."
         exit 1
     fi
     log_info "Iniciando panel web de mfs..."
     # Pasar al panel la ruta del bash actual (en Git Bash se convierte a ruta Windows para Node)
     if [ -z "$MFS_BASH" ]; then
         if command -v cygpath >/dev/null 2>&1; then
             export MFS_BASH="$(cygpath -w "$BASH")"
         else
             export MFS_BASH="$BASH"
         fi
     fi
     node "$(dirname "$0")/ui/server.js" "${@:2}"
     ;;
     *)
     log_error "Comando '$cmd' no reconocido para manejo sin archivo."
     exit 1
     ;;
     esac
     exit 0
    }

non_list_commands=("list" "kill" "ps" "uninstall_manager" "help" "border" "ui" "version" "update" "doctor" "launcher" "hub" "har")
    if [[ " ${non_list_commands[*]} " == *" $1 "* ]]; then
    handle_non_list_command "$@"
    fi
# # si el primer argumento es 'kill' llamar a la función kill_node_processes
# if [ "$1" == "kill" ]; then
#     kill_node_processes 
#     exit 0  
# fi

## Verificar si se proporciona un archivo como argumento (segundo parámetro)
file_name_list="${2:-listRep.txt}"

## Verificar si el archivo de repositorios existe
if [ ! -f "$file_name_list" ]; then
   log_error "El archivo $file_name_list no existe. Por favor,crea este archivo con las URLs de los repositorios."
    exit 1
fi
# source_repos=()
declare -A source_repos        # Almacenar URL → comando
declare -A external_repos      # Almacenar URL → flag de ventana externa
declare -A repo_install        # URL → "#> install: ..." (comando de install propio del repo)
declare -A repo_branch         # URL → "#> branch: ..." (rama propia del repo para pull)

## Separa una línea de la lista en URL, comando y marca #NEW sin modificar el comando: conserva las comillas
## y los espacios internos (antes "xargs" quitaba las comillas y "awk" juntaba los espacios, y fallaban
## comandos como: node -e "console.log('a  b')"). Deja el resultado en repo_url, repo_command y repo_flag.
parse_repo_line() {
    local rest last
    rest="${1#"${1%%[![:space:]]*}"}"            # sin espacios al inicio
    rest="${rest%"${rest##*[![:space:]]}"}"      # ni al final
    repo_url="${rest%%[[:space:]]*}"             # primera palabra
    rest="${rest:${#repo_url}}"
    rest="${rest#"${rest%%[![:space:]]*}"}"
    repo_flag=""
    if [[ -n "$rest" ]]; then
        last="${rest##*[[:space:]]}"             # última palabra: "#NEW" (o "" vacío) no forma parte del comando
        if [[ "$last" == *"#NEW"* || "$last" == '""' ]]; then
            [[ "$last" == *"#NEW"* ]] && repo_flag="#NEW"
            rest="${rest%"$last"}"
            rest="${rest%"${rest##*[![:space:]]}"}"
        fi
    fi
    repo_command="${rest:-npm run start}"        # sin comando: "npm run start"
}

# Leer el archivo y procesar las líneas
last_repo_url=""  # repo de la última línea leída: las directivas "#>" de debajo son suyas
directive_re='^[[:space:]]*#>[[:space:]]*(install|branch)[[:space:]]*:[[:space:]]*(.*[^[:space:]])[[:space:]]*$'
while IFS= read -r line; do
    line="${line%$'\r'}"   # Soportar archivos con saltos de línea Windows (CRLF)
    # Directivas por repo bajo su línea: "#> install: pnpm i" y "#> branch: develop"
    if [[ "$line" =~ $directive_re ]]; then
        if [[ -n "$last_repo_url" ]]; then
            case "${BASH_REMATCH[1]}" in
                install) repo_install["$last_repo_url"]="${BASH_REMATCH[2]}" ;;
                branch) repo_branch["$last_repo_url"]="${BASH_REMATCH[2]}" ;;
            esac
        fi
        continue
    fi
    # Ignorar líneas vacías, comentarios (empiezan con "#", aunque tengan espacios delante) o que contengan "#EXCLUDE"
    if [[ -z "$line" || "$line" == *"#EXCLUDE"* || "$line" =~ ^[[:space:]]*# ]]; then
        continue
    fi

    # Extraer URL, comando y flag opcional
    parse_repo_line "$line"
    # "https://usuario:@host/..." (token vacío) equivale a "https://usuario@host/...": el token llega por MFS_GIT_TOKEN
    repo_url="${repo_url/:@/@}"

    # Filtro opcional (usado por el panel 'mfs ui'): procesar solo el repo indicado en MFS_ONLY
    last_repo_url=""
    if [[ -n "$MFS_ONLY" && "$(basename "$repo_url" .git)" != "$MFS_ONLY" ]]; then
        continue
    fi

    # Guardar en array asociativo
    source_repos["$repo_url"]="$repo_command"
    last_repo_url="$repo_url"

    # Si el flag es "#NEW", marcarlo
    [[ "$repo_flag" == *"#NEW"* ]] && external_repos["$repo_url"]=true
done < "$file_name_list"

# Función para obtener URLs de repositorios
get_repo_urls() {
    echo "${!source_repos[@]}"
}
## Leer repositorios desde el archivo proporcionado en una sola línea
# mapfile -t source_repos < <(grep -v '^#' "$file_name_list" | grep -v '^$' | grep -v '#EXCLUDE')
## Cambia a la rama indicada. Funciona también en clones superficiales de una sola rama
## (git clone --depth=1 -b X), donde un "git checkout otra" simple falla porque no conoce origin/otra.
checkout_branch() {
    local branch="$1"
    if git show-ref --verify --quiet "refs/heads/$branch"; then
        git checkout "$branch"
    elif git ls-remote --exit-code --heads origin "$branch" >/dev/null 2>&1; then
        log_info "Trayendo la rama remota $branch..."
        # En un clon de una sola rama, origin solo "conoce" la rama clonada: se registra la nueva
        # (si no, git rechaza --track con "starting point is not a branch").
        git remote set-branches --add origin "$branch"
        git fetch --depth=1 origin "$branch"
        git checkout -b "$branch" --track "origin/$branch"
    else
        log_error "La rama '$branch' no existe en $(basename "$PWD") (ni local ni remota). Usa 'newbranch' para crearla."
        return 1
    fi
}

## ── Bloqueos de git abandonados (.git/index.lock) ────────────────────────────
## Git crea index.lock mientras escribe y lo borra al terminar. Si un git se corta a mitad
## (cerrar la terminal o el panel, Detener, mfs kill…) el archivo queda y git rechaza commit/pull/checkout
## con "Another git process seems to be running in this repository".
repo_locked() { [ -f "$1/.git/index.lock" ]; }

warn_locked() {
    log_warning "$1 está bloqueado (.git/index.lock) y se omite. Si no hay ningún git trabajando ahí, quítalo con: mfs unlock"
    JOB_FAILED=1
}

git_is_running() {
    if command -v tasklist >/dev/null 2>&1; then
        tasklist //FI "IMAGENAME eq git.exe" //NH 2>/dev/null | grep -qi "git.exe"
    else
        pgrep -x git >/dev/null 2>&1
    fi
}

unlock_repos() {
    local locked=() name age
    for repo_url in "${!source_repos[@]}"; do
        name=$(basename "$repo_url" .git)
        repo_locked "$name" && locked+=("$name")
    done
    if [ ${#locked[@]} -eq 0 ]; then
        log_success "Ningún repositorio está bloqueado."
        return 0
    fi
    for name in "${locked[@]}"; do
        age=$(( $(date +%s) - $(date -r "$name/.git/index.lock" +%s) ))
        log_warning "Bloqueado: $name (index.lock de hace $((age / 60)) min)"
    done
    if git_is_running; then
        log_warning "Hay un proceso git en ejecución. Si trabaja en alguno de estos repos (p. ej. un commit abierto en VS Code), termínalo antes."
    fi
    log_info "¿Quitar los bloqueos de estos ${#locked[@]} repos?"
    printf "\t[s/n]: "
    read -r answer
    case "$answer" in
        [sS])
            for name in "${locked[@]}"; do
                rm -f "$name/.git/index.lock" && log_success "Bloqueo quitado en $name"
            done
            ;;
        *) log_info "No se quitó ningún bloqueo." ;;
    esac
}

## "mfs pull" sin -b cambiaba en silencio a main todos los repos ya clonados. Ahora, si alguno está en otra rama,
## se avisa y (en una terminal) se elige: mantener la rama de cada repo (solo git pull), cambiar a main o cancelar.
## Sin terminal (panel, scripts) se mantiene el comportamiento anterior; MFS_KEEP_BRANCH=1 fuerza mantener la rama.
KEEP_BRANCH="${MFS_KEEP_BRANCH:-0}"

## Rama por defecto del remoto de un repo clonado: refs/remotes/origin/HEAD (local) o, si el clon no la
## guarda, la que anuncia el remoto (git ls-remote). Si no se puede saber: main.
default_branch() {
    local dir="$1" ref
    ref=$(git -C "$dir" symbolic-ref --quiet --short refs/remotes/origin/HEAD 2>/dev/null) && { echo "${ref#origin/}"; return; }
    ref=$(git -C "$dir" ls-remote --symref origin HEAD 2>/dev/null | sed -n 's|^ref: refs/heads/\(.*\)[[:space:]]HEAD$|\1|p')
    echo "${ref:-main}"
}

## Rama objetivo de pull para un repo: -b → "#> branch:" del repo → rama por defecto del remoto.
## Vacío (repo sin clonar y sin -b ni "#> branch:") = clonar la rama por defecto del remoto.
target_branch() {
    local url="$1" dir="$2"
    if [ "$BRANCH_SET" -eq 1 ]; then echo "$BRANCH"
    elif [ -n "${repo_branch[$url]}" ]; then echo "${repo_branch[$url]}"
    elif [ -d "$dir/.git" ]; then default_branch "$dir"
    fi
    return 0  # con "set -e", un estado distinto de 0 en target=$(target_branch …) cortaría el script
}

confirm_pull_default_branch() {
    local changes=() name cur target answer
    for repo_url in "${!source_repos[@]}"; do
        name=$(basename "$repo_url" .git)
        [ -d "$name/.git" ] || continue
        cur=$(git -C "$name" rev-parse --abbrev-ref HEAD 2>/dev/null) || continue
        target=$(target_branch "$repo_url" "$name")
        if [ "$cur" != "$target" ]; then changes+=("$name ($cur → $target)"); fi
    done
    [ ${#changes[@]} -eq 0 ] && return 0
    log_warning "Sin -b, pull usa la rama de cada repo (#> branch: o la rama por defecto del remoto). Estos repos están en otra:"
    printf '\t%s\n' "${changes[@]}"
    [ -t 0 ] || return 0
    log_info "¿Qué hago con ellos?"
    printf "\t[m] mantener su rama (solo git pull)  ·  [c] cambiar a la indicada  ·  [n] cancelar (Enter = m): "
    read -r answer
    case "$answer" in
        [cC]) ;;
        [nN]) log_info "Cancelado. Para otra rama: mfs -b <rama> pull"; exit 0 ;;
        *) KEEP_BRANCH=1; log_info "Se mantiene la rama actual de cada repo." ;;
    esac
}

pull_repos() {
    local pids=() target
    for repo_url in "${!source_repos[@]}"; do
        repo_name=$(basename "$repo_url" .git)  # git clone crea la carpeta sin ".git"
        log_info "Procesando $repo_name"
        if [ ! -d "$repo_name" ]; then
            target=$(target_branch "$repo_url" "$repo_name")
            # Clon parcial de los repositorios,usar git pull fetch --unshallow para obtener el historial completo.
            # Sin rama indicada, git clona la rama por defecto del remoto (main, master, develop…).
            if [ -n "$target" ]; then
                git clone -q -b "$target" "$repo_url" --depth=1 &
            else
                log_info "Clonando $repo_name en la rama por defecto del remoto"
                git clone -q "$repo_url" --depth=1 &
            fi
        elif repo_locked "$repo_name"; then
            warn_locked "$repo_name"
            continue
        else
            (
                cd "$repo_name" || exit
                if [ "$KEEP_BRANCH" != 1 ]; then
                    target=$(target_branch "$repo_url" .)
                    log_info "Pull en $repo_name -> $target"
                    checkout_branch "$target" || exit 1
                fi
                git pull
            ) &
        fi
        pids+=($!)
    done
    wait_pids "${pids[@]}"
}

## ── Comandos git ─────────────────────────────────────────────────────────────
## Ejecuta una función en cada repo clonado (en paralelo) y espera a todos.
for_each_repo() {
    local fn="$1" pids=()
    for repo_url in "${!source_repos[@]}"; do
        repo_name=$(basename "$repo_url" .git)
        if [ ! -d "$repo_name" ]; then
            log_error "El repositorio $repo_name no existe. Clona primero usando 'pull'"
            continue
        fi
        if repo_locked "$repo_name"; then
            warn_locked "$repo_name"
            continue
        fi
        ( cd "$repo_name" && "$fn" "$repo_name" ) &
        pids+=($!)
    done
    wait_pids "${pids[@]}"
}

git_status_repos() {
    # En secuencia para que la salida de cada repo no se mezcle en la terminal
    for repo_url in "${!source_repos[@]}"; do
        repo_name=$(basename "$repo_url" .git)
        if [ ! -d "$repo_name" ]; then
            log_error "El repositorio $repo_name no existe. Clona primero usando 'pull'"
            continue
        fi
        log_info "$repo_name"
        repo_locked "$repo_name" && log_warning "$repo_name está bloqueado (.git/index.lock): commit/pull/checkout fallarán. Usa: mfs unlock"
        git -C "$repo_name" -c color.status=false status -sb || JOB_FAILED=1
    done
}

git_commit_one() {
    if [ -z "$(git status --porcelain)" ]; then
        log_warning "Sin cambios en $1 (se omite)"
        return 0
    fi
    log_info "Commit en $1 ($(git rev-parse --abbrev-ref HEAD)): $COMMIT_MSG"
    git add . && git commit -q -m "$COMMIT_MSG" && git log -1 --oneline
}

git_push_one() {
    local branch
    branch=$(git rev-parse --abbrev-ref HEAD)
    if ! git rev-parse --abbrev-ref --symbolic-full-name '@{u}' >/dev/null 2>&1; then
        log_info "Push en $1: la rama $branch no tiene upstream, se publica con -u"
        git push -u origin HEAD
    elif [ "$(git rev-list --count '@{u}..HEAD')" -eq 0 ]; then
        log_warning "Nada que subir en $1 ($branch)"
    else
        log_info "Push en $1 ($branch)"
        git push   # nunca se usa --force
    fi
}

git_checkout_one() {
    log_info "Checkout en $1 -> $BRANCH"
    checkout_branch "$BRANCH"
}

git_newbranch_one() {
    if git show-ref --verify --quiet "refs/heads/$BRANCH"; then
        log_warning "La rama $BRANCH ya existe en $1; usa 'checkout' para cambiar a ella"
        return 0
    fi
    if [ -z "$BASE_BRANCH" ]; then
        log_info "Creando la rama $BRANCH en $1 desde la rama actual"
        git checkout -b "$BRANCH"
    elif git show-ref --verify --quiet "refs/heads/$BASE_BRANCH"; then
        log_info "Creando la rama $BRANCH en $1 desde $BASE_BRANCH local"
        git checkout -b "$BRANCH" "$BASE_BRANCH"
    elif git ls-remote --exit-code --heads origin "$BASE_BRANCH" >/dev/null 2>&1; then
        log_info "Trayendo la rama base remota $BASE_BRANCH en $1..."
        git remote set-branches --add origin "$BASE_BRANCH" &&
          git fetch --depth=1 origin "$BASE_BRANCH" &&
          git checkout -b "$BRANCH" "origin/$BASE_BRANCH"
    else
        log_error "La rama base '$BASE_BRANCH' no existe en $1 (ni local ni remota)"
        return 1
    fi
}
# manejar dependencias 
manage_deps() {
    local action=$1 pids=()
    for repo_url in "${!source_repos[@]}"; do
        repo_name=$(basename "$repo_url" .git)  # git clone crea la carpeta sin ".git"
        log_info "Procesando $repo_name"
        if [ -d "$repo_name" ]; then
            # -i manda; si no se pasó, el "#> install:" del repo; si tampoco hay, el de por defecto
            local cmd="$INSTALL_CMD"
            if [ "$INSTALL_SET" -eq 0 ] && [ -n "${repo_install[$repo_url]}" ]; then cmd="${repo_install[$repo_url]}"; fi
            (
                cd "$repo_name" || exit
                if [ "$action" == "install" ]; then
                    if [ ! -d "node_modules" ]; then
                        log_info "Instalando dependencias en $repo_name con: $cmd"
                        eval "$cmd"
                    else
                        log_warning "Dependencias ya instaladas en $repo_name"
                    fi
                else
                    log_info "Instalando dependencias en $repo_name con: $cmd"
                    eval "$cmd"
                fi
            ) &
            pids+=($!)
        else
            log_error "El repositorio $repo_name no existe. Clona primero usando 'pull'"
        fi
    done
    wait_pids "${pids[@]}"
}
## Abre el comando de un repo (#NEW) en una ventana de terminal nueva, según el sistema.
## Uso: open_external_terminal <carpeta> <comando>
open_external_terminal() {
    local dir="$1" cmd="$2" inner esc
    printf -v inner 'cd %q && %s' "$dir" "$cmd"
    case "$OSTYPE" in
        msys*|cygwin*)  # Windows (Git Bash)
            # mintty con el icono de Launch Pad, título "<repo> · run" y agrupada con las demás ventanas del panel;
            # se cierra al terminar el comando, como antes. Sin mintty: consola clásica.
            local ico
            ico="$(cd "$(dirname "$0")" && pwd)/ui/launchpad.ico"
            if command -v mintty >/dev/null 2>&1 && [ -f "$ico" ]; then
                mintty -i "$(cygpath -w "$ico")" -t "$dir · run" -o AppID=mfs.LaunchPad -o "AppName=Launch Pad" \
                    /usr/bin/bash -c "$inner" >/dev/null 2>&1 &   # sin -l, como antes: hereda PATH y carpeta actual
            else
                start bash -c "$inner" &
            fi
            return
            ;;
        darwin*)        # macOS: Terminal.app (necesita la ruta absoluta)
            printf -v inner 'cd %q && %s' "$PWD/$dir" "$cmd"
            esc="${inner//\\/\\\\}"; esc="${esc//\"/\\\"}"
            osascript -e "tell application \"Terminal\" to do script \"$esc\"" >/dev/null &
            return
            ;;
    esac
    # Linux: primer emulador de terminal disponible (solo si hay entorno gráfico)
    if [ -n "$DISPLAY" ] || [ -n "$WAYLAND_DISPLAY" ]; then
        if [ -n "$TERMINAL" ] && command -v "$TERMINAL" >/dev/null 2>&1; then
            "$TERMINAL" -e bash -c "$inner" & return
        fi
        if command -v x-terminal-emulator >/dev/null 2>&1; then x-terminal-emulator -e bash -c "$inner" & return; fi
        if command -v gnome-terminal >/dev/null 2>&1; then gnome-terminal -- bash -c "$inner" & return; fi
        if command -v konsole >/dev/null 2>&1; then konsole -e bash -c "$inner" & return; fi
        if command -v xfce4-terminal >/dev/null 2>&1; then xfce4-terminal -x bash -c "$inner" & return; fi
        if command -v xterm >/dev/null 2>&1; then xterm -e bash -c "$inner" & return; fi
    fi
    if [ -n "$TMUX" ]; then
        tmux new-window -n "$dir" "$inner"
        return
    fi
    # Sin entorno gráfico ni tmux: en segundo plano con el log en un archivo
    log_warning "No hay terminal gráfica: $dir se ejecuta en segundo plano. Log: $dir/mfs-run.log"
    nohup bash -c "$inner" > "$dir/mfs-run.log" 2>&1 &
}

##Función para ejecutar los repositorios.
run_repos() {
    for repo_url in "${!source_repos[@]}"; do
        repo_name=$(basename "$repo_url" .git)  # git clone crea la carpeta sin ".git"
        run_command="${source_repos[$repo_url]}"
        [[ -n "$RUN_CMD" ]] && run_command="$RUN_CMD"
        is_external="${external_repos[$repo_url]}"

        log_info "Procesando $repo_name"
        if [ ! -d "$repo_name" ]; then
            log_error "El repositorio $repo_name no existe. Clona primero usando 'pull'."
            continue
        fi
        log_info "Ejecutando: $run_command"

        if [[ "$is_external" == "true" ]]; then
            log_info "Abriendo en ventana externa..."
            open_external_terminal "$repo_name" "$run_command"
        else
            (
                cd "$repo_name" || exit
                eval "$run_command"
            ) &
        fi
    done
    wait
}
# start_time , end_time y duration son variables para medir el tiempo de ejecución
start_time=$(date +%s)

    case "$1" in
    pull)
      log_info "Iniciando  pull ..."
      [ "$BRANCH_SET" -eq 1 ] || [ "$KEEP_BRANCH" = 1 ] || confirm_pull_default_branch
      pull_repos
      log_info "Pull terminado."
      ;;
    run)
    log_info "Iniciando microfrontends en paralelo..."
    run_repos
    log_info "Microfrontends Detenidos."
     ;;
    
    install)
      log_info               "Instalando dependencias..."
      manage_deps "install"
      log_success "Dependencias instaladas."
     ;;
    
    updeps)
     log_info "Actualizando dependencias"
     manage_deps "reinstall"
     log_success "Dependencias actualizadas."
     ;;

    status)
     git_status_repos
     ;;

    commit)
     if [ -z "$COMMIT_MSG" ]; then
         log_error "Falta el mensaje de commit. Uso: mfs -m \"mensaje\" commit [lista.txt]"
         exit 1
     fi
     log_info "git add . + commit en los repos con cambios..."
     for_each_repo git_commit_one
     ;;

    push)
     log_info "Push de los repos (sin --force)..."
     for_each_repo git_push_one
     ;;

    checkout)
     log_info "Cambiando a la rama $BRANCH..."
     for_each_repo git_checkout_one
     ;;

    newbranch)
     log_info "Creando la rama $BRANCH..."
     for_each_repo git_newbranch_one
     ;;

    unlock)
     log_info "Buscando bloqueos de git (.git/index.lock)..."
     unlock_repos
     ;;

*)
    log_error "Comando inválido. Por favor, verifica la sintaxis."
    show_usage
    exit 1
    ;;
esac

end_time=$(date +%s)
duration=$((end_time - start_time))
# Mensaje de resumen de repositorios procesados
  
log_info "Repositorios procesados: ${#source_repos[@]}" "no-prefix"
# Mensaje de tiempo de ejecución
log_description  "Tiempo de ejecución:$duration segundos" "no-prefix"
if [ "$JOB_FAILED" -ne 0 ]; then
    log_error "Ejecución terminada con errores en uno o más repositorios (revisa la salida)."
    exit 1
fi
log_success "Ejecución Terminada."

