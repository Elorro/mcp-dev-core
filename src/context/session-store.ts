import { randomUUID } from "node:crypto";

import type { StateStorage } from "../state/json-file-state-storage.js";
import { SessionError } from "../utils/errors.js";

export type SessionStatus = "active" | "paused" | "completed";

export interface SessionRecord {
  sessionId: string;
  title: string;
  goal?: string;
  status: SessionStatus;
  createdAt: string;
  updatedAt: string;
  tags?: string[];
  workspaceRoot: string;
  metadata?: Record<string, unknown>;
}

export interface CreateSessionInput {
  title: string;
  goal?: string;
  tags?: string[];
  workspaceRoot: string;
  metadata?: Record<string, unknown>;
  setActive?: boolean;
}

export interface ListSessionsInput {
  status?: SessionStatus;
  tag?: string;
  limit?: number;
}

interface SessionStoreSnapshot {
  sessions: SessionRecord[];
  activeSessionId: string | null;
}

export class InMemorySessionStore {
  private readonly sessions = new Map<string, SessionRecord>();
  private activeSessionId: string | null = null;

  constructor(private readonly persistence?: StateStorage<SessionStoreSnapshot>) {
    const snapshot = this.persistence?.load();

    for (const session of snapshot?.sessions ?? []) {
      this.sessions.set(session.sessionId, this.cloneSession(session));
    }

    this.activeSessionId = snapshot?.activeSessionId ?? null;
  }

  createSession(input: CreateSessionInput): SessionRecord {
    const timestamp = new Date().toISOString();
    const session: SessionRecord = {
      sessionId: randomUUID(),
      title: input.title,
      status: input.setActive ? "active" : "paused",
      createdAt: timestamp,
      updatedAt: timestamp,
      workspaceRoot: input.workspaceRoot,
      ...(input.goal ? { goal: input.goal } : {}),
      ...(input.tags ? { tags: [...input.tags] } : {}),
      ...(input.metadata ? { metadata: { ...input.metadata } } : {}),
    };

    this.sessions.set(session.sessionId, session);

    if (input.setActive) {
      this.setActiveSession(session.sessionId);
      return this.getSession(session.sessionId) as SessionRecord;
    }

    this.persist();

    return this.cloneSession(session);
  }

  getSession(sessionId: string): SessionRecord | undefined {
    const session = this.sessions.get(sessionId);
    return session ? this.cloneSession(session) : undefined;
  }

  listSessions(filters: ListSessionsInput = {}): SessionRecord[] {
    const limit = filters.limit ?? 20;

    return [...this.sessions.values()]
      .filter((session) => (filters.status ? session.status === filters.status : true))
      .filter((session) => (filters.tag ? session.tags?.includes(filters.tag) ?? false : true))
      .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
      .slice(0, limit)
      .map((session) => this.cloneSession(session));
  }

  setActiveSession(sessionId: string): SessionRecord {
    const nextSession = this.sessions.get(sessionId);

    if (!nextSession) {
      throw new SessionError("SESSION_NOT_FOUND", "Session does not exist.", {
        sessionId,
      });
    }

    const timestamp = new Date().toISOString();

    if (this.activeSessionId && this.activeSessionId !== sessionId) {
      const previous = this.sessions.get(this.activeSessionId);

      if (previous && previous.status === "active") {
        previous.status = "paused";
        previous.updatedAt = timestamp;
      }
    }

    nextSession.status = "active";
    nextSession.updatedAt = timestamp;
    this.activeSessionId = sessionId;
    this.persist();

    return this.cloneSession(nextSession);
  }

  getActiveSession(): SessionRecord | null {
    if (!this.activeSessionId) {
      return null;
    }

    const session = this.sessions.get(this.activeSessionId);
    return session ? this.cloneSession(session) : null;
  }

  count(): number {
    return this.sessions.size;
  }

  static parseSnapshot(value: unknown): SessionStoreSnapshot {
    if (!value || typeof value !== "object") {
      return {
        sessions: [],
        activeSessionId: null,
      };
    }

    return {
      sessions: Array.isArray((value as { sessions?: unknown }).sessions)
        ? (value as { sessions: SessionRecord[] }).sessions
        : [],
      activeSessionId:
        typeof (value as { activeSessionId?: unknown }).activeSessionId === "string"
          ? ((value as { activeSessionId: string }).activeSessionId)
          : null,
    };
  }

  private persist(): void {
    this.persistence?.save({
      sessions: [...this.sessions.values()].map((session) => this.cloneSession(session)),
      activeSessionId: this.activeSessionId,
    });
  }

  private cloneSession(session: SessionRecord): SessionRecord {
    return {
      ...session,
      ...(session.tags ? { tags: [...session.tags] } : {}),
      ...(session.metadata ? { metadata: { ...session.metadata } } : {}),
    };
  }
}
