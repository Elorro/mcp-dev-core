# Contributing

Gracias por considerar una contribucion a `mcp-dev-core`.

## Requisitos

- Node.js 20.11 o superior
- npm 10 o superior
- Git instalado localmente

## Instalacion

```bash
npm install
cp .env.example .env
```

Configura `MCP_WORKSPACE_ROOT` antes de ejecutar el servidor.

## Desarrollo

```bash
npm run dev
```

## Validacion local

Antes de abrir un pull request, ejecuta:

```bash
npm run typecheck
npm run lint
npm run test
npm run build
```

## Convenciones de contribucion

- Mantener tools especificas y controladas. No introducir herramientas universales peligrosas.
- Mantener la logica de seguridad en capas compartidas, no dentro de handlers aislados.
- Validar inputs y outputs con Zod.
- Cubrir cambios relevantes con tests.
- Preferir servicios reutilizables antes que logica pesada en tools.
- Mantener comentarios minimos y utiles.

## Estilo general

- TypeScript estricto.
- ESM con imports `.js` en codigo fuente compilado.
- Arquitectura modular por dominios: `tools`, `services`, `security`, `context`.
- Mensajes de commit claros y orientados a cambio tecnico.
