import { constants as fsConstants } from "node:fs";
import {
  access,
  lstat,
  readdir,
  readFile,
  realpath,
  stat,
  writeFile,
} from "node:fs/promises";
import { basename, extname, relative, resolve } from "node:path";

import { FileAccessError, FileContentError } from "../utils/errors.js";

const TEXT_FILE_SAMPLE_BYTES = 1024;

export const DEFAULT_IGNORED_DIRECTORIES = [
  "node_modules",
  ".git",
  "dist",
  "build",
  "coverage",
] as const;

export interface SearchMatch {
  path: string;
  line: number;
  snippet: string;
}

export interface ReadWorkspaceTextFileOptions {
  maxBytes: number;
}

export interface ReadWorkspaceTextFileResult {
  absolutePath: string;
  relativePath: string;
  sizeBytes: number;
  content: string;
}

export interface DirectoryEntryInfo {
  name: string;
  relativePath: string;
  kind: "file" | "directory";
}

export interface SearchWorkspaceOptions {
  query: string;
  maxResults: number;
  maxFileBytes: number;
  ignoredDirectories?: readonly string[];
}

export interface TextPatchRequest {
  path: string;
  findText: string;
  replaceWith: string;
  expectedOccurrences?: number;
}

export interface TextPatchPreview {
  path: string;
  occurrencesFound: number;
  occurrencesChanged: number;
  beforePreview: string;
  afterPreview: string;
  updatedContent: string;
}

export class FileSystemService {
  constructor(private readonly workspaceRoot: string) {}

  async getWorkspaceRoot(): Promise<string> {
    return realpath(this.workspaceRoot);
  }

  async pathExists(relativePath: string): Promise<boolean> {
    try {
      const absolutePath = await this.resolveWithinWorkspace(relativePath);
      await access(absolutePath, fsConstants.F_OK);
      return true;
    } catch {
      return false;
    }
  }

  async readJsonFile<T>(relativePath: string): Promise<T> {
    const file = await this.readWorkspaceTextFile(relativePath, {
      maxBytes: 1024 * 1024,
    });

    return JSON.parse(file.content) as T;
  }

  async readWorkspaceTextFile(
    relativePath: string,
    options: ReadWorkspaceTextFileOptions,
  ): Promise<ReadWorkspaceTextFileResult> {
    const absolutePath = await this.resolveWithinWorkspace(relativePath);
    const fileStat = await stat(absolutePath);

    if (!fileStat.isFile()) {
      throw new FileAccessError("The requested path is not a regular file.", {
        relativePath,
      });
    }

    if (fileStat.size > options.maxBytes) {
      throw new FileContentError("The requested file exceeds the configured size limit.", {
        relativePath,
        sizeBytes: fileStat.size,
        maxBytes: options.maxBytes,
      });
    }

    const buffer = await readFile(absolutePath);
    const sample = buffer.subarray(0, Math.min(buffer.length, TEXT_FILE_SAMPLE_BYTES));

    if (sample.includes(0)) {
      throw new FileContentError("Binary files are not supported by this tool.", {
        relativePath,
      });
    }

    return {
      absolutePath,
      relativePath: this.toWorkspaceRelativePath(absolutePath),
      sizeBytes: fileStat.size,
      content: buffer.toString("utf8"),
    };
  }

  async searchTextInWorkspace(options: SearchWorkspaceOptions): Promise<SearchMatch[]> {
    const matches: SearchMatch[] = [];
    const root = await this.getWorkspaceRoot();
    const ignoredDirectories = new Set(options.ignoredDirectories ?? DEFAULT_IGNORED_DIRECTORIES);

    const walk = async (currentPath: string): Promise<void> => {
      if (matches.length >= options.maxResults) {
        return;
      }

      const entries = await readdir(currentPath, { withFileTypes: true });

      for (const entry of entries) {
        if (matches.length >= options.maxResults) {
          return;
        }

        const entryPath = resolve(currentPath, entry.name);

        if (entry.isSymbolicLink()) {
          continue;
        }

        if (entry.isDirectory()) {
          if (ignoredDirectories.has(entry.name)) {
            continue;
          }

          await walk(entryPath);
          continue;
        }

        if (!entry.isFile()) {
          continue;
        }

        const fileStat = await stat(entryPath);

        if (fileStat.size > options.maxFileBytes) {
          continue;
        }

        const contentBuffer = await readFile(entryPath);
        const sample = contentBuffer.subarray(
          0,
          Math.min(contentBuffer.length, TEXT_FILE_SAMPLE_BYTES),
        );

        if (sample.includes(0)) {
          continue;
        }

        const content = contentBuffer.toString("utf8");
        const lines = content.split(/\r?\n/u);

        for (let index = 0; index < lines.length; index += 1) {
          const line = lines[index];

          if (line === undefined || !line.includes(options.query)) {
            continue;
          }

          matches.push({
            path: this.toWorkspaceRelativePath(entryPath),
            line: index + 1,
            snippet: line.trim(),
          });

          if (matches.length >= options.maxResults) {
            return;
          }
        }
      }
    };

    await walk(root);

    return matches;
  }

  async listWorkspaceEntries(maxEntries: number): Promise<string[]> {
    const root = await this.getWorkspaceRoot();
    const entries = await readdir(root, { withFileTypes: true });

    return entries
      .filter((entry) => !entry.isSymbolicLink())
      .map((entry) => entry.name + (entry.isDirectory() ? "/" : ""))
      .sort((left, right) => left.localeCompare(right))
      .slice(0, maxEntries);
  }

  async listDirectory(
    relativePath = ".",
    maxEntries = 100,
    ignoredDirectories: readonly string[] = DEFAULT_IGNORED_DIRECTORIES,
  ): Promise<DirectoryEntryInfo[]> {
    const absolutePath = await this.resolveWithinWorkspace(relativePath);
    const directoryStat = await stat(absolutePath);

    if (!directoryStat.isDirectory()) {
      throw new FileAccessError("The requested path is not a directory.", {
        relativePath,
      });
    }

    const entries = await readdir(absolutePath, { withFileTypes: true });

    return entries
      .filter((entry) => !entry.isSymbolicLink())
      .filter((entry) => !entry.isDirectory() || !ignoredDirectories.includes(entry.name))
      .map(
        (entry): DirectoryEntryInfo => ({
          name: entry.name,
          relativePath: this.toWorkspaceRelativePath(resolve(absolutePath, entry.name)),
          kind: entry.isDirectory() ? "directory" : "file",
        }),
      )
      .sort((left, right) => left.relativePath.localeCompare(right.relativePath))
      .slice(0, maxEntries);
  }

  async previewTextPatch(
    request: TextPatchRequest,
    maxBytes: number,
  ): Promise<TextPatchPreview> {
    if (request.findText.length === 0) {
      throw new FileContentError("findText must not be empty.", {
        path: request.path,
      });
    }

    const file = await this.readWorkspaceTextFile(request.path, {
      maxBytes,
    });
    const occurrences = FileSystemService.countOccurrences(file.content, request.findText);

    if (occurrences === 0) {
      throw new FileContentError("findText was not found in the target file.", {
        path: request.path,
      });
    }

    if (
      request.expectedOccurrences !== undefined &&
      request.expectedOccurrences !== occurrences
    ) {
      throw new FileContentError("expectedOccurrences does not match the actual number of matches.", {
        path: request.path,
        expectedOccurrences: request.expectedOccurrences,
        occurrencesFound: occurrences,
      });
    }

    const updatedContent = file.content.split(request.findText).join(request.replaceWith);
    const firstIndex = file.content.indexOf(request.findText);

    return {
      path: file.relativePath,
      occurrencesFound: occurrences,
      occurrencesChanged: occurrences,
      beforePreview: FileSystemService.createTextPreview(file.content, firstIndex, request.findText.length),
      afterPreview: FileSystemService.createTextPreview(updatedContent, firstIndex, request.replaceWith.length),
      updatedContent,
    };
  }

  async applyTextPatch(
    request: TextPatchRequest,
    maxBytes: number,
  ): Promise<Omit<TextPatchPreview, "updatedContent">> {
    const preview = await this.previewTextPatch(request, maxBytes);
    const absolutePath = await this.resolveWithinWorkspace(request.path);

    await writeFile(absolutePath, preview.updatedContent, "utf8");

    return {
      path: preview.path,
      occurrencesFound: preview.occurrencesFound,
      occurrencesChanged: preview.occurrencesChanged,
      beforePreview: preview.beforePreview,
      afterPreview: preview.afterPreview,
    };
  }

  async hasDirectory(relativePath: string): Promise<boolean> {
    try {
      const absolutePath = await this.resolveWithinWorkspace(relativePath);
      const entry = await stat(absolutePath);
      return entry.isDirectory();
    } catch {
      return false;
    }
  }

  async hasFile(relativePath: string): Promise<boolean> {
    try {
      const absolutePath = await this.resolveWithinWorkspace(relativePath);
      const entry = await stat(absolutePath);
      return entry.isFile();
    } catch {
      return false;
    }
  }

  async resolveWithinWorkspace(relativePath: string): Promise<string> {
    const root = await this.getWorkspaceRoot();
    const targetPath = resolve(root, relativePath);
    const targetRelativePath = relative(root, targetPath);

    if (
      targetRelativePath.startsWith("..") ||
      targetRelativePath === ".." ||
      targetRelativePath.includes(`..${"/"}`)
    ) {
      throw new FileAccessError("The requested path escapes the configured workspace.", {
        relativePath,
      });
    }

    if (targetPath === root) {
      return root;
    }

    const parentPath = resolve(targetPath, "..");
    const realParentPath = await realpath(parentPath);
    const parentRelativePath = relative(root, realParentPath);

    if (
      parentRelativePath.startsWith("..") ||
      parentRelativePath === ".." ||
      parentRelativePath.includes(`..${"/"}`)
    ) {
      throw new FileAccessError("The requested path resolves outside the configured workspace.", {
        relativePath,
      });
    }

    try {
      const targetStats = await lstat(targetPath);

      if (targetStats.isSymbolicLink()) {
        throw new FileAccessError("Symbolic links are not supported for workspace reads.", {
          relativePath,
        });
      }

      const realTargetPath = await realpath(targetPath);
      const finalRelativePath = relative(root, realTargetPath);

      if (
        finalRelativePath.startsWith("..") ||
        finalRelativePath === ".." ||
        finalRelativePath.includes(`..${"/"}`)
      ) {
        throw new FileAccessError("The requested path resolves outside the configured workspace.", {
          relativePath,
        });
      }
      return realTargetPath;
    } catch (error) {
      if (error instanceof FileAccessError) {
        throw error;
      }

      return targetPath;
    }
  }

  toWorkspaceRelativePath(absolutePath: string): string {
    const root = resolve(this.workspaceRoot);
    const relativePath = relative(root, absolutePath);

    if (!relativePath || relativePath === "") {
      return basename(absolutePath);
    }

    return relativePath;
  }

  static guessProjectType(packageJson: {
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
  }): string {
    const dependencyNames = new Set([
      ...Object.keys(packageJson.dependencies ?? {}),
      ...Object.keys(packageJson.devDependencies ?? {}),
    ]);

    if (dependencyNames.has("next")) {
      return "nextjs";
    }

    if (dependencyNames.has("react")) {
      return "react";
    }

    if (dependencyNames.has("vue")) {
      return "vue";
    }

    if (dependencyNames.has("@modelcontextprotocol/sdk")) {
      return "mcp-node";
    }

    if (dependencyNames.has("typescript")) {
      return "node-typescript";
    }

    return "unknown";
  }

  static guessPackageManager(entries: string[]): string | null {
    if (entries.includes("pnpm-lock.yaml")) {
      return "pnpm";
    }

    if (entries.includes("yarn.lock")) {
      return "yarn";
    }

    if (entries.includes("package-lock.json")) {
      return "npm";
    }

    return null;
  }

  static getFileExtension(path: string): string {
    return extname(path);
  }

  static countOccurrences(content: string, search: string): number {
    let count = 0;
    let offset = 0;

    while (true) {
      const index = content.indexOf(search, offset);

      if (index === -1) {
        return count;
      }

      count += 1;
      offset = index + search.length;
    }
  }

  static createTextPreview(content: string, startIndex: number, targetLength: number): string {
    const previewRadius = 80;
    const safeStartIndex = Math.max(0, startIndex - previewRadius);
    const safeEndIndex = Math.min(content.length, startIndex + targetLength + previewRadius);
    return content.slice(safeStartIndex, safeEndIndex);
  }
}
