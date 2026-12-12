[← Volver al README](../README.md)

# ◇ Seguridad

mfs está pensado para el equipo del propio desarrollador. No cifra nada: esta página explica qué se guarda, dónde y qué puede ejecutar.

---

## Credenciales

| Dónde | Cómo se maneja | ¿Se guarda? |
|---|---|---|
| `MFS_GIT_TOKEN` (terminal) | Variable de entorno. Git la obtiene vía `GIT_ASKPASS` (`git-askpass.sh`) solo cuando el remoto pide credenciales. Se desactiva el gestor de credenciales para esos comandos | No. Dura lo que la terminal |
| Token del panel | Se envía a `POST /api/token` y queda en una variable del servidor. Pasa a los procesos hijos como `MFS_GIT_TOKEN` | No. Solo en memoria hasta cerrar el panel; nunca se devuelve al navegador |
| URL con `usuario:token@` | Git la usa tal cual | **Sí**: en claro en la lista y en el `origin` de `.git/config` |
| Token de `mfs list` (GitHub) | Se lee **sin ocultarlo** en pantalla y se pasa a `curl` como argumento (`-H "Authorization: …"`) | No se escribe en disco |
| PAT de `mfs list` (Azure DevOps) | Se lee oculto y se pasa a `curl` como argumento (`-u`) | No se escribe en disco |
| Token de **Importar repos…** (panel) | Se envía al servidor solo para esa consulta | No. Las preferencias guardadas excluyen el token |

> [!NOTE]
> Mientras se ejecuta un `curl` con el token en sus argumentos, otros usuarios del mismo equipo pueden verlo en la lista de procesos.

---

## Datos del navegador

El panel usa únicamente `localStorage`, en texto plano: no usa cookies, `sessionStorage` ni IndexedDB.

| Clave | Contenido | Sensible |
|---|---|---|
| `mfs.curlHistory` | Últimos 10 comandos de cURL, **completos** por defecto | **Sí**, salvo que elijas *Guardar sin credenciales* (`Authorization`, cookies, `-u`, api keys → `***`) o *No guardar historial* |
| `mfs.curlHistoryMode` | Qué guarda el historial, según lo que elija el usuario: `full` (por defecto), `redacted` u `off` | No |
| `mfs.ghImport` | Organización o URL (sin la contraseña) y filtros de importación | No |
| `mfs.runCmd.<lista>` | Último "Run con" de cada lista | Solo si escribes secretos en el comando |
| `mfs.commitMsg`, `mfs.branch`, `mfs.installCmd` | Últimos valores de esos campos | No |
| `mfs.list`, `mfs.recentLists`, `mfs.filter.*`, `mfs.collapsed.*` | Listas y vista | No |
| `mfs.fsDir` | Última carpeta abierta en **Buscar…** (explorador de listas) | No |
| `mfs.accent`, `mfs.compact`, `mfs.notify`, `mfs.idleMinutes`, `mfs.workStart`, `mfs.workHours`… | Preferencias de interfaz | No |
| `mfs.breakMinutes`, `mfs.breakWorkdayOnly`, `mfs.breakLast` | Pausas activas: intervalo, solo en jornada y hora de la última pausa | No |

> [!WARNING]
> El historial de cURL se guarda **completo** por defecto, tokens incluidos, en el navegador de cada usuario: es útil en una herramienta local y personal. El selector del diálogo permite *Guardar sin credenciales* o *No guardar historial*. Los tokens que van **en la URL** (`?token=…`) solo se evitan con *No guardar*.
>
> **Exportar → Ocultando credenciales** enmascara `Authorization`, `Cookie`, las cabeceras de API key, `-u`, `-b` y `--oauth2-bearer`. Los tokens que van **en la URL** no se ocultan.

---

## Comandos que se ejecutan

| Origen | Ejecución |
|---|---|
| Comando de cada línea de la lista | `eval` en bash. Cualquier lista es ejecutable: usa solo listas de confianza |
| `-i` / **Install con** | `eval`. El panel rechaza `; & \| < > ` `` ` `` y `$`, y limita a 200 caracteres |
| `-r` / **Run con** | `eval`. El panel solo limita la longitud (500) y prohíbe saltos de línea |
| cURL del panel | `execFile('curl', args)`: sin shell. Bloquea las opciones que escriben archivos |
| Nombres de rama del panel | Solo letras, números, `_ . / -` (máx. 200). En `newbranch` además se valida con `git check-ref-format` |

---

## Límites del panel

- Escucha solo en `127.0.0.1`.
- Rechaza peticiones con una cabecera `Host` distinta de `127.0.0.1:<puerto>` o `localhost:<puerto>`, lo que frena el *DNS rebinding*.
- Las peticiones que modifican estado necesitan la cabecera `X-MFS: 1`. Una web externa no puede enviarla sin una comprobación CORS que el panel no concede.
- Solo sirve sus propios `/css/*.css` y `/js/*.js`.
- **No hay autenticación.** Cualquier proceso del mismo equipo que conozca el puerto puede usar la API. No lo uses en equipos compartidos.
- El explorador de listas puede recorrer cualquier carpeta accesible y **sobrescribir cualquier `.txt` existente**. Las listas nuevas solo se crean dentro de la carpeta de trabajo.
- Los logs se guardan en claro en `~/.mfs_ui/logs/`. Si una aplicación imprime secretos, quedan ahí.

---

## Paradas de procesos

| Acción | Puede afectar a procesos ajenos |
|---|---|
| Detener / Detener todo / Cerrar panel | No. Solo procesos lanzados por ese panel |
| Procesos Node → Matar seleccionados | Solo los PID marcados. Los paneles mfs están protegidos |
| `mfs kill` | **Sí**: cualquier proceso Node que vea la terminal. Antes lista los procesos y pide confirmación, con opción de respetar los paneles; sin terminal exige `MFS_YES=1`. Ver [alcance](cli.md#alcance-de-ps-y-kill) |

---

## Recomendaciones

- Usa `https://usuario@host/...` en la lista y el token en `MFS_GIT_TOKEN` o en el campo **Token** del panel.
- Limpia los `origin` antiguos que tengan el token incrustado (`git remote set-url`).
- Revisa con `mfs status` o **Ver cambios** antes de `commit` (`git add .` lo incluye todo).
- En un equipo compartido, o si compartes la pantalla a menudo, cambia el historial de cURL a *Guardar sin credenciales* o *No guardar historial*.
- Prefiere **Procesos Node** a `mfs kill`.
