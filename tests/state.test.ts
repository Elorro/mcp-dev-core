import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { InMemoryArtifactStore } from "../src/context/artifact-store.js";
import { InMemorySessionStore } from "../src/context/session-store.js";
import { InMemoryProposalStore } from "../src/security/proposal-store.js";
import { JsonFileStateStorage } from "../src/state/json-file-state-storage.js";

describe("state persistence", () => {
  const tempDirs: string[] = [];

  afterEach(async () => {
    await Promise.all(tempDirs.map((dir) => rm(dir, { recursive: true, force: true })));
    tempDirs.length = 0;
  });

  it("loads persisted artifacts from disk", async () => {
    const root = await mkdtemp(join(tmpdir(), "mcp-dev-core-state-"));
    tempDirs.push(root);
    const stateDir = join(root, ".mcp-dev-core", "state");
    await mkdir(stateDir, { recursive: true });
    await writeFile(
      join(stateDir, "artifacts.json"),
      JSON.stringify({
        artifacts: [
          {
            artifactId: "a9e25863-0dd4-49a0-b8c4-6ccbf3c987ef",
            kind: "note",
            title: "Persisted artifact",
            content: "hello",
            createdAt: "2026-03-26T00:00:00.000Z",
            updatedAt: "2026-03-26T00:00:00.000Z",
          },
        ],
      }),
    );

    const storage = new JsonFileStateStorage({
      enabled: true,
      stateDir,
      fileName: "artifacts.json",
      createEmpty: () => ({ artifacts: [] }),
      parseSnapshot: InMemoryArtifactStore.parseSnapshot,
    });
    const store = new InMemoryArtifactStore(storage);

    expect(store.getArtifact("a9e25863-0dd4-49a0-b8c4-6ccbf3c987ef")?.title).toBe("Persisted artifact");
  });

  it("persists sessions after updates", async () => {
    const root = await mkdtemp(join(tmpdir(), "mcp-dev-core-state-"));
    tempDirs.push(root);
    const stateDir = join(root, ".mcp-dev-core", "state");
    const storage = new JsonFileStateStorage({
      enabled: true,
      stateDir,
      fileName: "sessions.json",
      createEmpty: () => ({
        sessions: [],
        activeSessionId: null,
      }),
      parseSnapshot: InMemorySessionStore.parseSnapshot,
    });
    const store = new InMemorySessionStore(storage);
    const session = store.createSession({
      title: "Persisted session",
      workspaceRoot: root,
      setActive: true,
    });

    const raw = JSON.parse(await readFile(join(stateDir, "sessions.json"), "utf8")) as {
      sessions: Array<{ sessionId: string }>;
      activeSessionId: string | null;
    };

    expect(raw.activeSessionId).toBe(session.sessionId);
    expect(raw.sessions).toHaveLength(1);
  });

  it("persists proposals and reloads them", async () => {
    const root = await mkdtemp(join(tmpdir(), "mcp-dev-core-state-"));
    tempDirs.push(root);
    const stateDir = join(root, ".mcp-dev-core", "state");
    const storage = new JsonFileStateStorage({
      enabled: true,
      stateDir,
      fileName: "proposals.json",
      createEmpty: () => ({
        proposals: [],
      }),
      parseSnapshot: InMemoryProposalStore.parseSnapshot,
    });
    const createdStore = new InMemoryProposalStore(Date.now, storage);
    const proposal = createdStore.createProposal({
      toolName: "write_file_patch",
      ttlMs: 60_000,
      payload: {
        operationHash: "hash",
      },
    });

    const reloadedStore = new InMemoryProposalStore(Date.now, storage);

    expect(reloadedStore.getProposal(proposal.proposalId)?.toolName).toBe("write_file_patch");
  });

  it("keeps in-memory behavior when persistence is disabled", async () => {
    const root = await mkdtemp(join(tmpdir(), "mcp-dev-core-state-"));
    tempDirs.push(root);
    const stateDir = join(root, ".mcp-dev-core", "state");
    const storage = new JsonFileStateStorage({
      enabled: false,
      stateDir,
      fileName: "artifacts.json",
      createEmpty: () => ({ artifacts: [] }),
      parseSnapshot: InMemoryArtifactStore.parseSnapshot,
    });
    const store = new InMemoryArtifactStore(storage);

    store.saveArtifact({
      kind: "note",
      title: "Ephemeral",
      content: "not persisted",
    });

    await expect(readFile(join(stateDir, "artifacts.json"), "utf8")).rejects.toThrow();
  });

  it("initializes cleanly when the state file does not exist or is empty", async () => {
    const root = await mkdtemp(join(tmpdir(), "mcp-dev-core-state-"));
    tempDirs.push(root);
    const stateDir = join(root, ".mcp-dev-core", "state");
    await mkdir(stateDir, { recursive: true });
    await writeFile(join(stateDir, "artifacts.json"), "");

    const storage = new JsonFileStateStorage({
      enabled: true,
      stateDir,
      fileName: "artifacts.json",
      createEmpty: () => ({ artifacts: [] }),
      parseSnapshot: InMemoryArtifactStore.parseSnapshot,
    });
    const store = new InMemoryArtifactStore(storage);

    expect(store.listArtifacts()).toEqual([]);
  });
});
