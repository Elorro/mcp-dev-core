import { randomUUID } from "node:crypto";

import type { StateStorage } from "../state/json-file-state-storage.js";

export interface ArtifactRecord {
  artifactId: string;
  kind: string;
  title: string;
  content: string;
  createdAt: string;
  updatedAt: string;
  sessionId?: string;
  tags?: string[];
  sourceTool?: string;
  metadata?: Record<string, unknown>;
}

export interface SaveArtifactInput {
  artifactId?: string;
  kind: string;
  title: string;
  content: string;
  sessionId?: string;
  tags?: string[];
  sourceTool?: string;
  metadata?: Record<string, unknown>;
}

export interface ListArtifactsInput {
  kind?: string;
  tag?: string;
  limit?: number;
}

interface ArtifactStoreSnapshot {
  artifacts: ArtifactRecord[];
}

export class InMemoryArtifactStore {
  private readonly artifacts = new Map<string, ArtifactRecord>();

  constructor(private readonly persistence?: StateStorage<ArtifactStoreSnapshot>) {
    const snapshot = this.persistence?.load();

    for (const artifact of snapshot?.artifacts ?? []) {
      this.artifacts.set(artifact.artifactId, this.cloneArtifact(artifact));
    }
  }

  saveArtifact(input: SaveArtifactInput): ArtifactRecord {
    const now = new Date().toISOString();
    const existing = input.artifactId ? this.artifacts.get(input.artifactId) : undefined;
    const artifactId = existing?.artifactId ?? input.artifactId ?? randomUUID();
    const artifact: ArtifactRecord = {
      artifactId,
      kind: input.kind,
      title: input.title,
      content: input.content,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      ...(input.sessionId ? { sessionId: input.sessionId } : {}),
      ...(input.tags ? { tags: [...input.tags] } : {}),
      ...(input.sourceTool ? { sourceTool: input.sourceTool } : {}),
      ...(input.metadata ? { metadata: { ...input.metadata } } : {}),
    };

    this.artifacts.set(artifactId, artifact);
    this.persist();

    return this.cloneArtifact(artifact);
  }

  getArtifact(artifactId: string): ArtifactRecord | undefined {
    const artifact = this.artifacts.get(artifactId);
    return artifact ? this.cloneArtifact(artifact) : undefined;
  }

  listArtifacts(filters: ListArtifactsInput = {}): ArtifactRecord[] {
    const limit = filters.limit ?? 20;

    return [...this.artifacts.values()]
      .filter((artifact) => (filters.kind ? artifact.kind === filters.kind : true))
      .filter((artifact) => (filters.tag ? artifact.tags?.includes(filters.tag) ?? false : true))
      .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
      .slice(0, limit)
      .map((artifact) => this.cloneArtifact(artifact));
  }

  count(): number {
    return this.artifacts.size;
  }

  static parseSnapshot(value: unknown): ArtifactStoreSnapshot {
    if (!value || typeof value !== "object") {
      return {
        artifacts: [],
      };
    }

    const artifacts = Array.isArray((value as { artifacts?: unknown }).artifacts)
      ? (value as { artifacts: ArtifactRecord[] }).artifacts
      : [];

    return {
      artifacts,
    };
  }

  private persist(): void {
    this.persistence?.save({
      artifacts: [...this.artifacts.values()].map((artifact) => this.cloneArtifact(artifact)),
    });
  }

  private cloneArtifact(artifact: ArtifactRecord): ArtifactRecord {
    return {
      ...artifact,
      ...(artifact.tags ? { tags: [...artifact.tags] } : {}),
      ...(artifact.metadata ? { metadata: { ...artifact.metadata } } : {}),
    };
  }
}
