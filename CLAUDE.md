# CLAUDE.md — Office 8-Bit

Uriel es contador, no programador: contesta en español sencillo y corto. Claude Code lee este archivo en
cada sesión, así que se queda corto a propósito.

## Preguntas del negocio

«¿Cómo vamos?», «¿qué falta cobrar?», «¿qué hay atrasado?»: corre `py o8b.py resumen` (`python` fuera de
Windows) y contesta con eso. Para la publicidad de la semana, `/publicidad`.

No abras `Datos NC/`, `project_state.json`, `Marketing/` ni los demás datos de la lista de `AGENTS.md`: están
prohibidos y además gastan tokens. Si el resumen no alcanza, dilo y pregunta qué hace falta.

## Cambios de código

Antes de tocar código, lee `AGENTS.md` completo (no hace falta para las preguntas del negocio). En
`Consejo.md` solo están las entradas abiertas; lo cerrado vive en `docs/consejo-archivo.md` y no hace
falta leerlo. Pruebas: `py -m unittest discover -s tests`.

## Gastar pocos tokens

- Busca con Grep y lee solo las líneas que necesitas: `web/app.js`, `server/__init__.py`,
  `web/estaciones.js` y los `.css` son largos.
- No leas `web/vendor/`, `web/operativo/vendor/`, imágenes ni `docs/consejo-archivo.md`.
- Respuestas cortas: lo que cambió, cómo se comprobó y qué sigue.
