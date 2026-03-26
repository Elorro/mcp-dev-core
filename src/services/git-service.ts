import { execFile } from "node:child_process";
import { promisify } from "node:util";

import { GitOperationError } from "../utils/errors.js";

const execFileAsync = promisify(execFile);

export interface GitStatusSummary {
  isGitRepository: boolean;
  currentBranch: string | null;
  ahead: number | null;
  behind: number | null;
  stagedFiles: string[];
  modifiedFiles: string[];
  untrackedFiles: string[];
}

export interface GitChangedFile {
  path: string;
  changeType: "added" | "modified" | "deleted" | "renamed" | "untracked";
  additions: number;
  deletions: number;
}

export interface GitDiffSummary {
  isGitRepository: boolean;
  changedFiles: GitChangedFile[];
  totals: {
    files: number;
    additions: number;
    deletions: number;
  };
  summary: string;
}

export interface CreateBranchResult {
  branchName: string;
  currentBranch: string | null;
  checkedOut: boolean;
}

export interface CommitResult {
  commitSha: string;
  branch: string | null;
  summary: string;
}

export class GitService {
  constructor(private readonly workspaceRoot: string) {}

  private async runGit(args: string[]): Promise<string> {
    const result = await this.runGitWithOutput(args);

    return result.stdout.trim();
  }

  private async runGitWithOutput(args: string[]): Promise<{ stdout: string; stderr: string }> {
    try {
      const result = await execFileAsync("git", args, {
        cwd: this.workspaceRoot,
      });

      return {
        stdout: result.stdout,
        stderr: result.stderr,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : "Git command failed.";
      throw new GitOperationError("GIT_OPERATION_FAILED", message, {
        args,
      });
    }
  }

  async getVersion(): Promise<string> {
    const result = await execFileAsync("git", ["--version"]);

    return result.stdout.trim();
  }

  async isRepository(): Promise<boolean> {
    try {
      const output = await this.runGit(["rev-parse", "--is-inside-work-tree"]);
      return output === "true";
    } catch {
      return false;
    }
  }

  async getStatusSummary(): Promise<GitStatusSummary> {
    if (!(await this.isRepository())) {
      return {
        isGitRepository: false,
        currentBranch: null,
        ahead: null,
        behind: null,
        stagedFiles: [],
        modifiedFiles: [],
        untrackedFiles: [],
      };
    }

    const output = await this.runGit(["status", "--short", "--branch"]);
    const lines = output.split(/\r?\n/u).filter((line) => line.length > 0);
    let currentBranch: string | null = null;
    let ahead: number | null = null;
    let behind: number | null = null;
    const stagedFiles: string[] = [];
    const modifiedFiles: string[] = [];
    const untrackedFiles: string[] = [];

    for (const line of lines) {
      if (line.startsWith("## ")) {
        const branchInfo = line.slice(3);
        const [branchPart, trackingPart] = branchInfo.split("...");
        currentBranch = branchPart || null;

        if (trackingPart?.includes("[")) {
          const trackingState = trackingPart.slice(
            trackingPart.indexOf("[") + 1,
            trackingPart.lastIndexOf("]"),
          );

          for (const token of trackingState.split(", ")) {
            if (token.startsWith("ahead ")) {
              ahead = Number.parseInt(token.slice(6), 10);
            } else if (token.startsWith("behind ")) {
              behind = Number.parseInt(token.slice(7), 10);
            }
          }
        }

        continue;
      }

      const indexStatus = line[0];
      const worktreeStatus = line[1];
      const rawPath = line.slice(3).trim();
      const path = rawPath.includes(" -> ") ? rawPath.split(" -> ").at(-1) ?? rawPath : rawPath;

      if (indexStatus === "?" && worktreeStatus === "?") {
        untrackedFiles.push(path);
        continue;
      }

      if (indexStatus && indexStatus !== " ") {
        stagedFiles.push(path);
      }

      if (worktreeStatus && worktreeStatus !== " ") {
        modifiedFiles.push(path);
      }
    }

    return {
      isGitRepository: true,
      currentBranch,
      ahead,
      behind,
      stagedFiles: [...new Set(stagedFiles)],
      modifiedFiles: [...new Set(modifiedFiles)],
      untrackedFiles: [...new Set(untrackedFiles)],
    };
  }

  async getDiffSummary(): Promise<GitDiffSummary> {
    if (!(await this.isRepository())) {
      return {
        isGitRepository: false,
        changedFiles: [],
        totals: {
          files: 0,
          additions: 0,
          deletions: 0,
        },
        summary: "Git repository not detected.",
      };
    }

    const status = await this.getStatusSummary();
    const unstagedNameStatus = await this.runGit(["diff", "--name-status"]);
    const stagedNameStatus = await this.runGit(["diff", "--cached", "--name-status"]);
    const unstagedNumstat = await this.runGit(["diff", "--numstat"]);
    const stagedNumstat = await this.runGit(["diff", "--cached", "--numstat"]);
    const fileMap = new Map<string, GitChangedFile>();

    const ensureFile = (path: string, changeType: GitChangedFile["changeType"]): GitChangedFile => {
      const existing = fileMap.get(path);

      if (existing) {
        if (existing.changeType !== "untracked") {
          existing.changeType = changeType;
        }

        return existing;
      }

      const file: GitChangedFile = {
        path,
        changeType,
        additions: 0,
        deletions: 0,
      };

      fileMap.set(path, file);
      return file;
    };

    const parseNameStatus = (text: string): void => {
      for (const line of text.split(/\r?\n/u).filter((item) => item.length > 0)) {
        const [statusCode, ...pathParts] = line.split("\t");
        const path = pathParts.at(-1);

        if (!statusCode || !path) {
          continue;
        }

        const normalizedStatus = statusCode[0];
        const changeType =
          normalizedStatus === "A"
            ? "added"
            : normalizedStatus === "D"
              ? "deleted"
              : normalizedStatus === "R"
                ? "renamed"
                : "modified";

        ensureFile(path, changeType);
      }
    };

    const parseNumstat = (text: string): void => {
      for (const line of text.split(/\r?\n/u).filter((item) => item.length > 0)) {
        const [additionsValue, deletionsValue, path] = line.split("\t");

        if (!path || additionsValue === undefined || deletionsValue === undefined) {
          continue;
        }

        const file = ensureFile(path, "modified");
        file.additions += additionsValue === "-" ? 0 : Number.parseInt(additionsValue, 10);
        file.deletions += deletionsValue === "-" ? 0 : Number.parseInt(deletionsValue, 10);
      }
    };

    parseNameStatus(unstagedNameStatus);
    parseNameStatus(stagedNameStatus);
    parseNumstat(unstagedNumstat);
    parseNumstat(stagedNumstat);

    for (const untrackedFile of status.untrackedFiles) {
      ensureFile(untrackedFile, "untracked");
    }

    const changedFiles = [...fileMap.values()].sort((left, right) => left.path.localeCompare(right.path));
    const totals = changedFiles.reduce(
      (accumulator, file) => ({
        files: accumulator.files + 1,
        additions: accumulator.additions + file.additions,
        deletions: accumulator.deletions + file.deletions,
      }),
      {
        files: 0,
        additions: 0,
        deletions: 0,
      },
    );

    return {
      isGitRepository: true,
      changedFiles,
      totals,
      summary:
        changedFiles.length === 0
          ? "No working tree changes detected."
          : `${totals.files} changed files, ${totals.additions} additions, ${totals.deletions} deletions.`,
    };
  }

  async createBranch(branchName: string, checkout = true): Promise<CreateBranchResult> {
    if (!(await this.isRepository())) {
      throw new GitOperationError("GIT_REPOSITORY_NOT_FOUND", "Git repository not detected.");
    }

    const args = checkout ? ["checkout", "-b", branchName] : ["branch", branchName];
    await this.runGit(args);

    return {
      branchName,
      currentBranch: checkout ? branchName : (await this.getStatusSummary()).currentBranch,
      checkedOut: checkout,
    };
  }

  async getCurrentBranch(): Promise<string | null> {
    if (!(await this.isRepository())) {
      return null;
    }

    const output = await this.runGit(["rev-parse", "--abbrev-ref", "HEAD"]);
    return output === "HEAD" ? null : output;
  }

  async getStagedFiles(): Promise<string[]> {
    if (!(await this.isRepository())) {
      return [];
    }

    const output = await this.runGit(["diff", "--cached", "--name-only"]);
    return output
      .split(/\r?\n/u)
      .map((line) => line.trim())
      .filter((line) => line.length > 0);
  }

  async createCommit(commitMessage: string, allowEmpty = false): Promise<CommitResult> {
    if (!(await this.isRepository())) {
      throw new GitOperationError("GIT_REPOSITORY_NOT_FOUND", "Git repository not detected.");
    }

    const stagedFiles = await this.getStagedFiles();

    if (stagedFiles.length === 0 && !allowEmpty) {
      throw new GitOperationError(
        "GIT_NO_STAGED_CHANGES",
        "No staged changes are available to commit.",
      );
    }

    const args = ["commit", "-m", commitMessage, ...(allowEmpty ? ["--allow-empty"] : [])];
    const result = await this.runGitWithOutput(args);
    const commitSha = await this.runGit(["rev-parse", "HEAD"]);
    const branch = await this.getCurrentBranch();
    const summary = result.stdout.trim().split(/\r?\n/u)[0] ?? "Commit created.";

    return {
      commitSha,
      branch,
      summary,
    };
  }
}
