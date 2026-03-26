import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

import { StatePersistenceError } from "../utils/errors.js";

export interface StateStorage<TSnapshot> {
  load(): TSnapshot;
  save(snapshot: TSnapshot): void;
}

export interface JsonFileStateStorageOptions<TSnapshot> {
  enabled: boolean;
  stateDir: string;
  fileName: string;
  createEmpty: () => TSnapshot;
  parseSnapshot: (value: unknown) => TSnapshot;
}

export class JsonFileStateStorage<TSnapshot> implements StateStorage<TSnapshot> {
  private readonly enabled: boolean;
  private readonly stateDir: string;
  private readonly filePath: string;
  private readonly createEmpty: () => TSnapshot;
  private readonly parseSnapshot: (value: unknown) => TSnapshot;

  constructor(options: JsonFileStateStorageOptions<TSnapshot>) {
    this.enabled = options.enabled;
    this.stateDir = resolve(options.stateDir);
    this.filePath = this.resolveInsideStateDir(options.fileName);
    this.createEmpty = options.createEmpty;
    this.parseSnapshot = options.parseSnapshot;
  }

  load(): TSnapshot {
    if (!this.enabled) {
      return this.createEmpty();
    }

    if (!existsSync(this.filePath)) {
      return this.createEmpty();
    }

    const raw = readFileSync(this.filePath, "utf8").trim();

    if (raw.length === 0) {
      return this.createEmpty();
    }

    try {
      return this.parseSnapshot(JSON.parse(raw));
    } catch (error) {
      const message = error instanceof Error ? error.message : "Invalid persisted state.";
      throw new StatePersistenceError(
        "STATE_READ_ERROR",
        `Failed to read persisted state file "${this.filePath}".`,
        {
          filePath: this.filePath,
          message,
        },
      );
    }
  }

  save(snapshot: TSnapshot): void {
    if (!this.enabled) {
      return;
    }

    try {
      mkdirSync(dirname(this.filePath), {
        recursive: true,
      });
      writeFileSync(this.filePath, `${JSON.stringify(snapshot, null, 2)}\n`, "utf8");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to persist state.";
      throw new StatePersistenceError(
        "STATE_WRITE_ERROR",
        `Failed to write persisted state file "${this.filePath}".`,
        {
          filePath: this.filePath,
          message,
        },
      );
    }
  }

  private resolveInsideStateDir(fileName: string): string {
    const resolvedPath = resolve(this.stateDir, fileName);

    if (resolvedPath !== this.stateDir && !resolvedPath.startsWith(`${this.stateDir}/`)) {
      throw new StatePersistenceError(
        "STATE_PATH_ERROR",
        "State file path must remain inside the configured state directory.",
        {
          stateDir: this.stateDir,
          fileName,
        },
      );
    }

    return resolvedPath;
  }
}
