# mcp-dev-core

`mcp-dev-core` es un servidor MCP local para productividad de desarrollo. La base actual incluye transporte `stdio`, configuración validada con Zod, contrato formal de tools, seguridad de workspace y una capa central de políticas de ejecución.

## Propósito

- Exponer capacidades MCP útiles para agentes de desarrollo con una base mantenible.
- Mantener el control de seguridad fuera de los handlers individuales.
- Preparar el sistema para crecer hacia tools más sensibles sin romper la arquitectura.

## Stack

- Node.js
- TypeScript
- SDK oficial `@modelcontextprotocol/sdk`
- Zod para config, inputs, outputs y policies
- Vitest para tests
- ESLint para linting

## Estructura

```text
mcp-dev-core/
├── src/
│   ├── context/    # Store explícito de artifacts de sesión
│   ├── schemas/    # Esquemas Zod de config, inputs y outputs
│   ├── security/   # Gate central, policies y auditoría
│   ├── server/     # Arranque, config, logger y composición
│   ├── services/   # Filesystem seguro y servicios de infraestructura
│   ├── tools/      # Contrato, pipeline y tools MCP
│   ├── types/      # Tipos compartidos
│   └── utils/      # Errores y utilidades pequeñas
├── tests/
├── .env.example
├── eslint.config.js
├── package.json
├── tsconfig.json
└── vitest.config.ts
```

## Configuración

Variables soportadas:

- `MCP_SERVER_NAME`: nombre lógico del servidor.
- `MCP_SERVER_VERSION`: versión reportada por el servidor.
- `LOG_LEVEL`: `debug`, `info`, `warn` o `error`.
- `MCP_EXECUTION_MODE`: `safe`, `normal` o `trusted`.
- `MCP_WORKSPACE_ROOT`: raíz permitida para lecturas del filesystem.
- `MCP_MAX_READ_FILE_BYTES`: tamaño máximo de archivo legible por `read_file`.
- `MCP_MAX_READ_MULTIPLE_FILES`: máximo de archivos por request en `read_multiple_files`.
- `MCP_MAX_READ_MULTIPLE_FILES_TOTAL_BYTES`: tamaño agregado máximo para `read_multiple_files`.
- `MCP_PROCESS_TIMEOUT_MS`: timeout para `run_tests` y `run_linter`.
- `MCP_PROCESS_MAX_STDOUT_BYTES`: límite de salida estándar capturada.
- `MCP_PROCESS_MAX_STDERR_BYTES`: límite de error estándar capturado.
- `MCP_PROPOSAL_TTL_MS`: tiempo de vida de proposals sensibles en memoria.
- `MCP_SEARCH_MAX_RESULTS`: máximo de coincidencias devueltas por `search_codebase`.
- `MCP_SEARCH_MAX_FILE_BYTES`: tamaño máximo de archivo inspeccionado por `search_codebase`.
- `MCP_OVERVIEW_MAX_ENTRIES`: máximo de entradas de primer nivel reportadas por `read_project_overview`.
- `MCP_LIST_DIRECTORY_MAX_ENTRIES`: máximo de entradas listadas por `list_directory`.

Ejemplo:

```bash
cp .env.example .env
```

```env
MCP_EXECUTION_MODE=safe
MCP_WORKSPACE_ROOT=/home/tu-usuario/proyecto
MCP_MAX_READ_FILE_BYTES=262144
MCP_MAX_READ_MULTIPLE_FILES=10
MCP_MAX_READ_MULTIPLE_FILES_TOTAL_BYTES=524288
MCP_PROCESS_TIMEOUT_MS=60000
MCP_PROCESS_MAX_STDOUT_BYTES=65536
MCP_PROCESS_MAX_STDERR_BYTES=65536
MCP_PROPOSAL_TTL_MS=900000
MCP_SEARCH_MAX_RESULTS=100
```

## Execution Modes

- `safe`: solo permite tools explícitamente autorizadas para este modo.
- `normal`: pensado para ampliar capacidades sin llegar al nivel más sensible.
- `trusted`: reservado para tools más delicadas cuando la policy lo permita.

Si una tool no está permitida para el modo actual, el pipeline la bloquea antes de ejecutar el handler.

## Seguridad

- Toda lectura se resuelve respecto a `MCP_WORKSPACE_ROOT`.
- Se bloquea `path traversal` fuera del workspace.
- No se leen archivos binarios básicos detectados por bytes nulos.
- `search_codebase` ignora por defecto `node_modules`, `.git`, `dist`, `build` y `coverage`.
- `list_directory` lista solo una capa, sin recursión pesada.
- `git_status` y `git_diff_summary` son estrictamente read-only.
- No existe `run_command`, ni texto libre de shell, ni pipes, ni redirects.
- `run_tests` y `run_linter` solo ejecutan comandos resueltos por código a partir de scripts del proyecto.
- No existe `write_file` libre ni overwrite completo arbitrario.
- `write_file_patch` solo opera sobre coincidencias exactas y ahora usa proposals explícitas en memoria.
- Los artifacts de sesión usan un store explícito en memoria; no son memoria implícita ni persistente.
- Las sesiones de trabajo también viven en memoria y agrupan contexto operativo de forma explícita.
- Cada tool declara metadata de seguridad propia.
- Un `SecurityGate` central evalúa la policy antes de ejecutar la tool.
- Cada invocación genera auditoría estructurada en logs.
- Esta fase no implementa aprobación humana interactiva, sandbox de procesos ni auth externa.

## Contrato de Tools

Cada tool vive como definición declarativa:

- `name`
- `description`
- `security`
- `inputSchema`
- `outputSchema`
- `execute(input, dependencies)`

La metadata de seguridad actual incluye:

- `riskLevel`: `low`, `medium`, `high`
- `capabilities`: `read_files`, `search_code`, `context_read`, `context_write`, `git_read`, `process_run`, `write_files`
- `requiresApproval`: preparado para futuras tools sensibles
- `allowedExecutionModes`: `safe`, `normal`, `trusted`

Ejemplo:

```ts
export const readFileTool = defineTool({
  name: "read_file",
  description: "Lee un archivo de texto dentro del workspace configurado.",
  security: {
    riskLevel: "low",
    capabilities: ["read_files"],
    requiresApproval: false,
    allowedExecutionModes: ["safe", "normal", "trusted"]
  },
  inputSchema: readFileInputSchema,
  outputSchema: createToolResultSchema(readFileDataSchema),
  async execute(input, dependencies) {
    // ...
  }
});
```

## Resultados y Errores

Resultado exitoso:

```json
{
  "ok": true,
  "data": {},
  "meta": {}
}
```

Error estructurado:

```json
{
  "ok": false,
  "error": {
    "code": "SECURITY_POLICY_BLOCKED",
    "message": "Tool is not allowed in execution mode \"safe\"."
  }
}
```

El `CallToolResult` también marca `isError: true` cuando corresponde.

## Security Gate y Auditoría

El pipeline común sigue este orden:

1. Validación de input por el SDK MCP y Zod.
2. Evaluación de seguridad por `src/security/security-gate.ts`.
3. Ejecución del handler solo si la decisión es permitida.
4. Construcción del resultado estructurado.
5. Auditoría mínima por invocación.

La auditoría registra:

- `toolName`
- `startedAt`
- `finishedAt`
- `durationMs`
- `executionMode`
- `securityDecision`
- `outcome`
- metadata útil mínima

La auditoría se emite por logging estructurado; todavía no hay persistencia externa.

## Tools disponibles

### Artifacts de sesión

Los artifacts son contexto estructurado guardado explícitamente durante la sesión actual del servidor. Sirven para conservar notas, resúmenes o resultados intermedios de forma trazable.

Limitaciones actuales:

- El store es solo en memoria.
- Los artifacts se pierden si reinicia el proceso.
- No hay búsqueda semántica, embeddings ni persistencia externa.
- Un artifact puede asociarse opcionalmente a una `sessionId`.
- Las proposals sensibles también pueden asociarse opcionalmente a una `sessionId`.

Tools disponibles:

- `save_artifact`: crea o actualiza un artifact. Permitida en `normal` y `trusted`.
- `list_artifacts`: lista artifacts con filtros simples por `kind` o `tag`. Permitida en `safe`, `normal` y `trusted`.
- `read_artifact`: devuelve un artifact completo por `artifactId`. Permitida en `safe`, `normal` y `trusted`.

Ejemplo de `save_artifact`:

```json
{
  "kind": "note",
  "title": "Current plan",
  "content": "Implement artifact store and tools",
  "tags": ["phase-7", "planning"],
  "sourceTool": "read_project_overview",
  "metadata": {
    "workspace": "mcp-dev-core"
  }
}
```

Respuesta:

```json
{
  "ok": true,
  "data": {
    "artifact": {
      "artifactId": "6d84c4d0-89c8-455f-b2d7-51d7e85e58d6",
      "kind": "note",
      "title": "Current plan",
      "content": "Implement artifact store and tools",
      "createdAt": "2026-03-25T15:10:00.000Z",
      "updatedAt": "2026-03-25T15:10:00.000Z",
      "tags": ["phase-7", "planning"],
      "sourceTool": "read_project_overview",
      "metadata": {
        "workspace": "mcp-dev-core"
      }
    },
    "action": "created"
  }
}
```

Ejemplo de `list_artifacts`:

```json
{
  "tag": "phase-7",
  "limit": 10
}
```

Ejemplo de `read_artifact`:

```json
{
  "artifactId": "6d84c4d0-89c8-455f-b2d7-51d7e85e58d6"
}
```

### Sesiones de trabajo

Las sesiones permiten agrupar una tarea activa o flujo operativo dentro del proceso actual. El diseño es explícito: una sesión tiene `title`, `goal`, `status`, `tags`, `workspaceRoot` y metadata opcional.

Reglas actuales:

- Solo puede haber una sesión `active` por proceso.
- Al activar una nueva sesión, la sesión activa previa pasa a `paused`.
- Todo sigue en memoria; si reinicia el proceso, las sesiones se pierden.

Tools disponibles:

- `create_session`: crea una sesión nueva y opcionalmente la deja activa. Permitida en `normal` y `trusted`.
- `list_sessions`: lista sesiones con filtros simples por `status` o `tag`. Permitida en `safe`, `normal` y `trusted`.
- `read_session`: devuelve una sesión completa por `sessionId`. Permitida en `safe`, `normal` y `trusted`.
- `set_active_session`: marca una sesión como activa y pausa la anterior. Permitida en `normal` y `trusted`.

Ejemplo de `create_session`:

```json
{
  "title": "Refactor auth flow",
  "goal": "Separar handlers y servicios",
  "tags": ["auth", "phase-8"],
  "setActive": true
}
```

Respuesta:

```json
{
  "ok": true,
  "data": {
    "sessionId": "1c4bd2d4-5f6b-4d64-91b4-86a3f94bf6cc",
    "title": "Refactor auth flow",
    "goal": "Separar handlers y servicios",
    "status": "active",
    "createdAt": "2026-03-25T16:20:00.000Z",
    "updatedAt": "2026-03-25T16:20:00.000Z",
    "tags": ["auth", "phase-8"],
    "workspaceRoot": "/home/tu-usuario/proyecto"
  }
}
```

Ejemplo de `set_active_session`:

```json
{
  "sessionId": "1c4bd2d4-5f6b-4d64-91b4-86a3f94bf6cc"
}
```

### `read_project_overview`

Inspecciona el workspace y devuelve una vista breve del proyecto.

Metadata actual:

- `riskLevel: low`
- `capabilities: ["read_files"]`
- `allowedExecutionModes: ["safe", "normal", "trusted"]`

Ejemplo de input:

```json
{}
```

Ejemplo de output:

```json
{
  "ok": true,
  "data": {
    "projectName": "mcp-dev-core",
    "projectType": "mcp-node",
    "packageManager": "npm",
    "hasPackageJson": true,
    "hasTsconfig": true,
    "hasReadme": true,
    "hasGit": true,
    "scripts": [
      { "name": "dev", "command": "tsx watch src/server/index.ts" }
    ],
    "topLevelEntries": ["src/", "tests/", "package.json"],
    "summary": ["project=mcp-dev-core", "type=mcp-node"]
  },
  "meta": {
    "workspaceRoot": "/home/tu-usuario/proyecto",
    "resultCount": 3
  }
}
```

### `read_file`

Lee un archivo de texto dentro del workspace.

Metadata actual:

- `riskLevel: low`
- `capabilities: ["read_files"]`
- `allowedExecutionModes: ["safe", "normal", "trusted"]`

Ejemplo de input:

```json
{
  "path": "src/server/index.ts"
}
```

Ejemplo de output:

```json
{
  "ok": true,
  "data": {
    "path": "src/server/index.ts",
    "extension": ".ts",
    "sizeBytes": 732,
    "content": "import ..."
  },
  "meta": {
    "workspaceRoot": "/home/tu-usuario/proyecto",
    "sizeBytes": 732
  }
}
```

### `search_codebase`

Busca texto simple dentro del workspace.

Metadata actual:

- `riskLevel: low`
- `capabilities: ["search_code", "read_files"]`
- `allowedExecutionModes: ["safe", "normal", "trusted"]`

Ejemplo de input:

```json
{
  "query": "createServer",
  "maxResults": 20
}
```

### `list_directory`

Lista una sola capa del directorio solicitado dentro del workspace.

Metadata actual:

- `riskLevel: low`
- `capabilities: ["read_files"]`
- `allowedExecutionModes: ["safe", "normal", "trusted"]`

Ejemplo de input:

```json
{
  "path": "src"
}
```

Ejemplo de output:

```json
{
  "ok": true,
  "data": {
    "path": "src",
    "entries": [
      {
        "name": "server",
        "relativePath": "src/server",
        "kind": "directory"
      },
      {
        "name": "index.ts",
        "relativePath": "src/index.ts",
        "kind": "file"
      }
    ]
  },
  "meta": {
    "workspaceRoot": "/home/tu-usuario/proyecto",
    "resultCount": 2
  }
}
```

### `read_multiple_files`

Lee varios archivos de texto del workspace en una sola invocación.

Metadata actual:

- `riskLevel: low`
- `capabilities: ["read_files"]`
- `allowedExecutionModes: ["safe", "normal", "trusted"]`

Límites:

- máximo de archivos por request configurable
- tamaño agregado máximo configurable
- errores por archivo sin romper toda la operación

Ejemplo de input:

```json
{
  "paths": ["src/server/index.ts", "README.md", "missing.ts"]
}
```

Ejemplo de output:

```json
{
  "ok": true,
  "data": {
    "files": [
      {
        "path": "src/server/index.ts",
        "extension": ".ts",
        "sizeBytes": 732,
        "content": "import ..."
      }
    ],
    "errors": [
      {
        "path": "missing.ts",
        "code": "FILE_ACCESS_ERROR",
        "message": "The requested path is not a regular file."
      }
    ]
  },
  "meta": {
    "workspaceRoot": "/home/tu-usuario/proyecto",
    "resultCount": 1,
    "sizeBytes": 732
  }
}
```

### `git_status`

Devuelve un resumen read-only del estado Git del workspace.

Metadata actual:

- `riskLevel: low`
- `capabilities: ["git_read"]`
- `allowedExecutionModes: ["safe", "normal", "trusted"]`

Ejemplo de output:

```json
{
  "ok": true,
  "data": {
    "isGitRepository": true,
    "currentBranch": "main",
    "ahead": 0,
    "behind": 0,
    "stagedFiles": ["src/file.ts"],
    "modifiedFiles": ["README.md"],
    "untrackedFiles": ["notes.txt"]
  }
}
```

### `git_diff_summary`

Resume cambios Git del workspace sin devolver diffs completos.

Metadata actual:

- `riskLevel: low`
- `capabilities: ["git_read"]`
- `allowedExecutionModes: ["safe", "normal", "trusted"]`

Ejemplo de output:

```json
{
  "ok": true,
  "data": {
    "isGitRepository": true,
    "changedFiles": [
      {
        "path": "README.md",
        "changeType": "modified",
        "additions": 4,
        "deletions": 1
      }
    ],
    "totals": {
      "files": 1,
      "additions": 4,
      "deletions": 1
    },
    "summary": "1 changed files, 4 additions, 1 deletions."
  }
}
```

### `run_tests`

Ejecuta el script `test` del proyecto de forma controlada.

Metadata actual:

- `riskLevel: medium`
- `capabilities: ["process_run"]`
- `allowedExecutionModes: ["normal", "trusted"]`

Restricciones:

- bloqueada en `safe`
- no acepta comandos libres
- usa `package.json` y package manager detectado
- respeta timeout y límites de stdout/stderr

Ejemplo de output:

```json
{
  "ok": true,
  "data": {
    "command": ["npm", "run", "test"],
    "exitCode": 0,
    "stdout": "tests passed",
    "stderr": "",
    "timedOut": false,
    "truncated": false
  }
}
```

### `run_linter`

Ejecuta el script `lint` del proyecto de forma controlada.

Metadata actual:

- `riskLevel: medium`
- `capabilities: ["process_run"]`
- `allowedExecutionModes: ["normal", "trusted"]`

Ejemplo de output:

```json
{
  "ok": true,
  "data": {
    "command": ["npm", "run", "lint"],
    "exitCode": 1,
    "stdout": "",
    "stderr": "lint errors",
    "timedOut": false,
    "truncated": false
  }
}
```

### `write_file_patch`

Propone y aplica un patch textual controlado sobre un archivo existente dentro del workspace.

Metadata base:

- `riskLevel: high`
- `capabilities: ["write_files"]`
- `requiresApproval: true`
- `allowedExecutionModes: ["trusted"]`

Comportamiento actual:

- `dryRun: true` genera preview segura, crea una `proposalId` y no escribe.
- `approve_proposal` aprueba explícitamente la proposal en el store local en memoria.
- `dryRun: false` requiere `proposalId` aprobada, vigente y consistente con la operación.
- no existe `write_file` genérico ni overwrite arbitrario.

Ejemplo de input:

```json
{
  "path": "src/index.ts",
  "findText": "hello world",
  "replaceWith": "goodbye world",
  "expectedOccurrences": 1,
  "dryRun": true
}
```

Ejemplo de output:

```json
{
  "ok": true,
  "data": {
    "path": "src/index.ts",
    "proposalId": "2e0dc6c0-4b9d-4d76-99f2-2a7b516ec8ab",
    "proposalStatus": "pending",
    "expiresAt": "2026-03-25T08:30:00.000Z",
    "occurrencesFound": 1,
    "occurrencesChanged": 1,
    "applied": false,
    "dryRun": true,
    "beforePreview": "export const greeting = 'hello world';",
    "afterPreview": "export const greeting = 'goodbye world';"
  }
}
```

### `approve_proposal`

Aprueba una proposal sensible previamente creada.

Metadata actual:

- `riskLevel: medium`
- `capabilities: ["proposal_approve"]`
- `allowedExecutionModes: ["trusted"]`

Ejemplo de output:

```json
{
  "ok": true,
  "data": {
    "proposalId": "2e0dc6c0-4b9d-4d76-99f2-2a7b516ec8ab",
    "toolName": "write_file_patch",
    "status": "approved",
    "expiresAt": "2026-03-25T08:30:00.000Z"
  }
}
```

## Flujo de aprobación

1. Ejecuta `write_file_patch` con `dryRun: true`.
2. Revisa la preview y conserva el `proposalId`.
3. Ejecuta `approve_proposal` con ese `proposalId` en modo `trusted`.
4. Ejecuta `write_file_patch` otra vez con `dryRun: false` y el mismo `proposalId`.

La aplicación valida que la operación coincida exactamente con la proposal aprobada.

## Limitaciones actuales

- `requiresApproval` existe como metadata, pero todavía no hay aprobación interactiva.
- No hay sandbox de procesos ni contención a nivel OS.
- No hay auth externa.
- No existe shell genérico.
- No existe edición libre ni overwrite arbitrario de archivos.
- Las tools Git dependen de que `git` esté disponible localmente.
- La ejecución de procesos está limitada a `run_tests` y `run_linter`; no hay shell arbitrario.
- El proposal store es solo en memoria y se pierde si el proceso del servidor reinicia.
- No hay identidad de usuario ni auth real en las aprobaciones.

## Scripts

- `npm run dev`: arranca el servidor en desarrollo con recarga.
- `npm run build`: compila TypeScript a `dist/`.
- `npm run start`: ejecuta la versión compilada.
- `npm run lint`: ejecuta ESLint.
- `npm run test`: ejecuta tests.
- `npm run typecheck`: valida tipos sin compilar.

## Desarrollo

```bash
npm install
cp .env.example .env
npm run dev
```

## Compilación

```bash
npm run build
npm run start
```

## Cómo agregar una nueva tool

1. Define esquemas reutilizables en `src/schemas/` si aplica.
2. Crea la tool con `defineTool(...)`.
3. Declara `security` explícitamente.
4. Implementa la lógica de dominio en `src/services/` o `src/utils/`, no en el handler.
5. Añade la tool al registro central en `src/tools/index.ts`.
6. Agrega tests.

Si una futura tool usa `process_run` o `write_files`, no debería incluir `safe` en `allowedExecutionModes` por defecto.
La regla arquitectónica se mantiene: evitar herramientas genéricas peligrosas cuando pueden modelarse como capacidades específicas y controladas.

## Estado actual

- Servidor MCP funcional por `stdio`.
- Contrato de tools formalizado con metadata de seguridad.
- Security Gate central para bloqueo por modo de ejecución.
- Auditoría mínima por invocación.
- Lectura y búsqueda seguras dentro del workspace.
- Ejecución controlada solo para casos específicos.
- Primera capacidad de escritura limitada mediante patch textual con preview trazable.
