[← Volver al README](../README.md)

# ∴ Arquitectura

Tres piezas:

| Pieza | Archivos | Papel |
|---|---|---|
| CLI | `manager_repo.sh`, `manager_logs.sh`, `git-askpass.sh`, `url_extractor.sh` | Lee la lista y ejecuta pull, deps, run y git por repo, en paralelo |
| Instalación | `manager_install.sh`, `manager_uninstall.sh`, `manager_rc.sh` | Copia a `~/manager_scripts` y define `mfs` y `cdlist` en `~/.bashrc` |
| Panel | `ui/server.js` (Node sin dependencias) y `ui/index.html`, `ui/js`, `ui/css` | API local + SSE. Lanza `manager_repo.sh` con `MFS_ONLY=<repo>` por cada repo |

Los diagramas se generan con `node docs/build-diagrams.js`. No edites los `.svg` a mano. Para verlos juntos, abre [`diagramas.html`](diagramas.html) en el navegador.

---

## Visión general

Tanto la terminal como el panel acaban en `manager_repo.sh`. Debajo están los remotos git, los repos clonados, la lista y los procesos del sistema.

![Arquitectura de mfs](arquitectura.svg)

## Flujo de una acción

Recorrido de un comando, desde la terminal o el panel, hasta la salida en la terminal o en el log del panel (SSE).

![Flujo de una acción](flujo-accion.svg)

## Instalación y actualización

`manager_install.sh`, `--force` y `mfs update`.

![Instalación y actualización](instalacion.svg)

## Estados de un job del panel

`running` → `ok` / `error`, o `stopping` → `stopped`. En `run` hay además subestados de compilación y health check.

![Estados de un job](estados-job.svg)

## Árbol de procesos y parada

Cómo detiene el panel un repo. Windows: grupo de procesos MSYS y `taskkill /T`. Unix: `SIGTERM` al grupo.

![Árbol de procesos y parada](procesos-parada.svg)

## Límites de seguridad del panel

`127.0.0.1`, comprobación de `Host` y `X-MFS`, validación de acciones, rutas y token en memoria. Más en [seguridad](seguridad.md).

![Límites de seguridad](seguridad.svg)

## Secuencia de un run desde el panel

![Secuencia de un run](secuencia-panel.svg)
