#!/bin/bash
# https://github.com/Streamings-Team2

# Documentación del Script
# ==========================
# Script para Extraer URLs de Repositorios de GitHub
# Versión: ver el archivo VERSION (mfs version)

# Fecha: [27/02/2025]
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
#   | |  888       888 888         "Y8888P"   | |  
#   | |                                       | |  
# __| |_______________________________________| |__
# __   _______________________________________   __
#   | |                                       | |  


#
# Descripción:
# Este script se encarga de extraer las URLs de los repositorios de una organización
# de GitHub, ya sea pública o privada, y guardarlas en un archivo llamado listRep.txt.
# Si se proporciona un token de acceso, el script puede acceder a repositorios privados.
#
# Funcionalidades:
# - Extrae las URLs de los repositorios de la organización especificada.
# - Maneja la paginación de la API de GitHub para obtener todos los repositorios.
# - Elimina URLs duplicadas antes de guardarlas en el archivo.
# - Imprime el total de URLs extraídas al final de la ejecución.
#
# Uso:
# 1. Proporciona el nombre de la organización  cuando se solicite en la terminal este campo es obligatorio.
# 2. Si deseas acceder a repositorios privados, ingresa tu token de acceso  cuando se solicite.
# 3. Ejecuta el script con el siguiente comando:
#    ./url_repos.sh o usa  mfs list  desde la terminal.
# 4. El script generará un archivo llamado listRep.txt en el directorio actual con las URLs de los repositorios.
# 5. Genera un archivo vacío listRep.txt para configurar manualmente.  
#
# Requisitos:
# - Asegúrate de tener 'curl' instalado en tu sistema.
# - Si no tienes 'curl', puedes instalarlo con el siguiente comando:
#
# Notas:
# - Este script modifica el archivo listRep.txt en el directorio actual.
# - Asegúrate de que el token de acceso tenga los permisos necesarios para acceder
#   a los repositorios privados, si es aplicable.
# - Si no se proporciona un token de acceso, el script solo podrá acceder a repositorios públicos.
# - Si no se encuentran repositorios para la organización especificada, se mostrará un mensaje de advertencia.
# - Si deseas obtener más información sobre la API de GitHub, consulta la documentación oficial en https://docs.github.com/en/rest.
# - Para obtener ayuda, ejecuta el script con la opción --help.
#

initialize_script() {
    source "$(dirname "$0")/manager_logs.sh"
   
}


show_help() {
    log_info "Uso: $0" "no-prefix"
    log_info "Este script extrae las URLs de los repositorios de una organización de GitHub" "no-prefix"
    log_info "o de un proyecto de Azure DevOps (pegando la URL: https://dev.azure.com/org/proyecto)." "no-prefix"
    exit 0
}

if [ "$1" = "--help" ] || [ "$1" = "-h" ]; then
    show_help
fi


# Función para solicitar el nombre de la organización
get_org_name() {
    while true; do
        log_info "Ingrese la organización o usuario de GitHub (ej: octocat)" "no-prefix"
        log_info "o la URL de Azure DevOps (ej: https://usuario@dev.azure.com/org/proyecto/_git/repo): " "no-prefix"
        printf "\t[ORG_NAME]: "
        read ORG_NAME
        if [[ -n "$ORG_NAME" ]]; then
            parse_azure "$ORG_NAME"
            break
        else
            log_warning "El nombre de la organización no puede estar vacío. Inténtalo de nuevo."
        fi
    done
}

# Azure DevOps: de la URL se toman organización, proyecto y usuario. El repo y el token de la URL se ignoran
# (el token se pide aparte y nunca se escribe en listRep.txt).
#   https://[usuario[:token]@]dev.azure.com/{org}[/{proyecto}[/_git/{repo}]]
#   https://{org}.visualstudio.com[/DefaultCollection][/{proyecto}…]
#   azure:{org}[/{proyecto}]
PROVIDER=github
parse_azure() {
    local in="$1" userinfo=""
    AZ_ORG="" AZ_PROJECT="" AZ_USER=""
    if [[ "$in" =~ ^https?://(([^@/]+)@)?dev\.azure\.com/([^/?#]+)(/([^/?#]+))? ]]; then
        userinfo="${BASH_REMATCH[2]}"; AZ_ORG="${BASH_REMATCH[3]}"; AZ_PROJECT="${BASH_REMATCH[5]}"
    elif [[ "$in" =~ ^https?://(([^@/]+)@)?([^./]+)\.visualstudio\.com(/DefaultCollection)?(/([^/?#]+))? ]]; then
        userinfo="${BASH_REMATCH[2]}"; AZ_ORG="${BASH_REMATCH[3]}"; AZ_PROJECT="${BASH_REMATCH[6]}"
    elif [[ "$in" =~ ^azure:([^/]+)(/([^/]+))? ]]; then
        AZ_ORG="${BASH_REMATCH[1]}"; AZ_PROJECT="${BASH_REMATCH[3]}"
    else
        return 0
    fi
    [ "$AZ_PROJECT" = "_git" ] && AZ_PROJECT=""
    AZ_USER="${userinfo%%:*}"
    [[ "$AZ_USER" =~ ^[A-Za-z0-9._%+-]+$ ]] || AZ_USER="" # va dentro de un sed y de la URL: solo caracteres seguros
    [[ "$userinfo" == *:* ]] && log_warning "La URL traía un token: se ignora (no se guarda en la lista). Escríbelo cuando se pida."
    PROVIDER=azure
    ORG_NAME="$AZ_ORG${AZ_PROJECT:+/$AZ_PROJECT}"
    ORG_NAME="${ORG_NAME//%20/ }"
}

get_token() {
    if [ "$PROVIDER" = "azure" ]; then
        log_info "Azure DevOps necesita un token (PAT con permiso Code: Read). Vacío = usar MFS_GIT_TOKEN."
        printf "\t [TOKEN]: "
        read -s TOKEN; echo
        [ -z "$TOKEN" ] && TOKEN="$MFS_GIT_TOKEN"
        if [ -z "$TOKEN" ]; then
            log_warning "Sin token no se pueden listar los repos de Azure DevOps."
            exit 1
        fi
        return
    fi
    log_info "Ingrese el token de acceso (deje vacío para acceso público): "
    printf "\t [TOKEN]: "
    read TOKEN
}

generate_empty_file() {
cat <<EOL > listRep.txt
# EXCLUDE ## Este es un archivo de ejemplo para listar repositorios.
# EXCLUDE # Cada línea debe contener la URL de un repositorio.
# EXCLUDE # Para excluir repositorios específicos, agrega '#EXCLUDE'.
# EXCLUDE # Utiliza '#NEW' para abrir el repositorio en una nueva ventana de terminal.
# EXCLUDE #Se puede indicar el comando a ejecutar al final de la URL.
# EXCLUDE # '## Nombre' agrupa en el panel web los repos de debajo (la terminal lo ignora).
## Grupo A
https://github.com/usuario/repo1.git #NEW
https://github.com/usuario/repo2.git
## Grupo B
https://github.com/usuario/repo3.git #EXCLUDE
https://github.com/usuario/repo4.git npm run dev #NEW
https://github.com/usuario/repo5.git npm run dev
# EXCLUDE Borrar todo lo anterior y agregar nuevas URLs aquí.
EOL
    log_success "El archivo listRep.txt se ha generado con ejemplos. Puede configurarlo manualmente."
    log_info "Abra el directorio actual para editar el archivo listRep.txt."
    message_open_directory
}

message_empty_file(){
log_info "¿Desea generar un archivo listRep.txt  para configurar manualmente?:  "
log_warning "Si listRep.txt ya existe, se sobrescribirá."
printf "\t[s/n]: "
read generate_empty
case "$generate_empty" in
    [sS])
        generate_empty_file
        exit 0 # sin esto seguía con la descarga y vaciaba la plantilla recién creada
        ;;
    *)
        get_org_name
        ;;
esac
}


# Organización o usuario (como el panel): si /orgs/<nombre> no existe, se usan los repos del usuario.
# Va después de get_token: con token, también se ven las organizaciones privadas.
show_org(){
    log_info "La organización es: $ORG_NAME"
    [ "$PROVIDER" = "azure" ] && return 0
    local headers=() code
    [ -n "$TOKEN" ] && headers=(-H "Authorization: token $TOKEN")
    code=$(curl "${headers[@]}" -s -o /dev/null -w '%{http_code}' "https://api.github.com/orgs/$ORG_NAME")
    if [ "$code" = "404" ]; then
        log_info "'$ORG_NAME' no es una organización: se usan los repos del usuario."
        BASE_URL="https://api.github.com/users/$ORG_NAME/repos?per_page=100"
    else
        BASE_URL="https://api.github.com/orgs/$ORG_NAME/repos?per_page=100"
    fi
    URL="$BASE_URL"
}

# Filtro opcional por nombre del repo (igual que en el panel: "Importar de GitHub").
# Palabras separadas por comas o espacios; "*" es comodín (api-* = empieza por "api-").
get_filters() {
    log_info "Filtro opcional por nombre (palabras separadas por comas; * = comodín, ej: api-*)." "no-prefix"
    printf "\t[Contiene, vacío = todos]: "
    read INCLUDE_TERMS
    printf "\t[No contiene, vacío = ninguno]: "
    read EXCLUDE_TERMS
}

# 0 si el nombre coincide con algún término de la lista ($2). Sin "*": "contiene"; con "*": patrón completo.
name_matches() {
    local name="$1" term terms
    # read -a no expande "*" contra los archivos de la carpeta (un for sobre $(...) sí lo haría)
    read -r -a terms <<< "$(echo "$2" | tr ',;' '  ' | tr '[:upper:]' '[:lower:]')"
    for term in "${terms[@]}"; do
        if [[ "$term" == *"*"* ]]; then
            [[ "$name" == $term ]] && return 0
        else
            [[ "$name" == *"$term"* ]] && return 0
        fi
    done
    return 1
}

filter_urls() {
    [ -z "$INCLUDE_TERMS$EXCLUDE_TERMS" ] && return
    local before url name kept=()
    before=$(wc -l < listRep.txt)
    while IFS= read -r url; do
        [ -z "$url" ] && continue
        name=$(echo "${url##*/}" | tr '[:upper:]' '[:lower:]')
        if [ -n "$INCLUDE_TERMS" ] && ! name_matches "$name" "$INCLUDE_TERMS"; then continue; fi
        if [ -n "$EXCLUDE_TERMS" ] && name_matches "$name" "$EXCLUDE_TERMS"; then continue; fi
        kept+=("$url")
    done < listRep.txt
    if [ ${#kept[@]} -gt 0 ]; then printf '%s\n' "${kept[@]}" > listRep.txt; else > listRep.txt; fi
    log_info "Filtro aplicado: ${#kept[@]} de $before repos."
}

extract_urls() {
    # Solo URLs de repo (github.com/dueño/repo): la respuesta también trae el html_url del dueño
    echo "$1" | grep -o '"html_url": "[^"]*' | sed 's/"html_url": "//' | grep -E '^https://github\.com/[^/]+/[^/]+$' | sort | uniq
}
# Azure DevOps: un solo GET (este endpoint no pagina). Se guarda la remoteUrl con el usuario de la URL
# pegada (o sin usuario), nunca con el token.
fetch_azure_repositories() {
    local org="${AZ_ORG// /%20}" project="${AZ_PROJECT// /%20}" out code body
    local api="https://dev.azure.com/$org${project:+/$project}/_apis/git/repositories?api-version=7.1"
    out=$(curl -s -u ":$TOKEN" -w $'\n%{http_code}' "$api")
    code="${out##*$'\n'}"; body="${out%$'\n'*}"
    > listRep.txt
    case "$code" in
        200) ;;
        401|203|302) log_warning "Azure DevOps rechazó el token (caducado o sin permiso Code: Read)."; return ;;
        404) log_warning "No se encontró '$ORG_NAME' en Azure DevOps (o el token no tiene acceso)."; return ;;
        *) log_warning "Azure DevOps respondió $code."; return ;;
    esac
    echo "$body" | grep -o '"remoteUrl" *: *"[^"]*"' | sed -e 's/^"remoteUrl" *: *"//' -e 's/"$//' \
        | sed -E 's#^(https?://)[^@/]*@#\1#' \
        | if [ -n "$AZ_USER" ]; then sed -E "s#^(https?://)#\1$AZ_USER@#"; else cat; fi \
        | sort -u >> listRep.txt
}

fetch_repositories() {
    [ "$PROVIDER" = "azure" ] && { fetch_azure_repositories; return; }
    local headers=()
    [ -n "$TOKEN" ] && headers=(-H "Authorization: token $TOKEN")
    > listRep.txt # una sola vez: antes se vaciaba en cada página y solo quedaba la última
    while true; do
        response=$(curl "${headers[@]}" -s -I "$URL")
        body=$(curl "${headers[@]}" -s "$URL")

        extract_urls "$body" >> listRep.txt

        next_page=$(echo "$response" | grep -i "Link: " | grep -o '<[^>]*>; rel="next"' | sed -e 's/<\(.*\)>; rel="next"/\1/')
        if [ -z "$next_page" ]; then
            break
        fi
        URL="$next_page"
    done
}


end_process() {
    sort -u listRep.txt -o listRep.txt
    local counter=$(wc -l < listRep.txt)

    if [ "$counter" -eq 0 ] && [ -n "$INCLUDE_TERMS$EXCLUDE_TERMS" ] && [ -n "$FETCHED_COUNT" ] && [ "$FETCHED_COUNT" -gt 0 ]; then
        log_warning "Ningún repo de '$ORG_NAME' coincide con el filtro (se descargaron $FETCHED_COUNT)."
        exit 1
    elif [ "$counter" -eq 0 ]; then
        log_warning "No se encontraron repositorios para la organización '$ORG_NAME'."
        log_info "Posibles causas:"
        log_info "1. La organización no existe" "no-prefix"
        log_info "2. El token no tiene permisos" "no-prefix"
        log_info "3. No hay repositorios disponibles" "no-prefix"
        exit 1
    else
        log_success "Se han extraído $counter URLs de repositorios de '$ORG_NAME'."
        message_open_directory
    fi
}

main() {
    initialize_script
    message_empty_file
    get_token          # antes de descargar: antes se pedía después y el token nunca se usaba
    show_org           # organización o usuario (necesita el token para orgs privadas)
    get_filters
    fetch_repositories
    sort -u listRep.txt -o listRep.txt
    FETCHED_COUNT=$(wc -l < listRep.txt)
    filter_urls
    end_process
}
main