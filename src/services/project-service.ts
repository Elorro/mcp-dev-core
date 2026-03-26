import { FileSystemService } from "./filesystem-service.js";

export interface PackageJsonLike {
  name?: string;
  scripts?: Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
}

export interface ProjectScript {
  name: string;
  command: string;
}

export interface ProjectInspection {
  projectName: string | null;
  projectType: string | null;
  packageManager: string | null;
  hasPackageJson: boolean;
  hasTsconfig: boolean;
  hasReadme: boolean;
  hasGit: boolean;
  scripts: ProjectScript[];
  topLevelEntries: string[];
  summary: string[];
}

export class ProjectService {
  constructor(private readonly fileSystem: FileSystemService) {}

  async inspect(maxEntries: number): Promise<ProjectInspection> {
    const topLevelEntries = await this.fileSystem.listWorkspaceEntries(maxEntries);
    const hasPackageJson = await this.fileSystem.hasFile("package.json");
    const hasTsconfig = await this.fileSystem.hasFile("tsconfig.json");
    const hasReadme =
      (await this.fileSystem.hasFile("README.md")) ||
      (await this.fileSystem.hasFile("readme.md"));
    const hasGit = await this.fileSystem.hasDirectory(".git");

    let packageJson: PackageJsonLike | null = null;

    if (hasPackageJson) {
      packageJson = await this.fileSystem.readJsonFile<PackageJsonLike>("package.json");
    }

    const scripts = Object.entries(packageJson?.scripts ?? {}).map(([name, command]) => ({
      name,
      command,
    }));
    const packageManager = FileSystemService.guessPackageManager(topLevelEntries);
    const projectName = packageJson?.name ?? null;
    const projectType = packageJson
      ? FileSystemService.guessProjectType(packageJson)
      : hasTsconfig
        ? "node-typescript"
        : null;
    const summary = [
      projectName ? `project=${projectName}` : null,
      projectType ? `type=${projectType}` : null,
      hasPackageJson ? "package.json=present" : "package.json=missing",
      hasTsconfig ? "tsconfig=present" : "tsconfig=missing",
      hasReadme ? "readme=present" : "readme=missing",
      hasGit ? "git=present" : "git=missing",
      packageManager ? `packageManager=${packageManager}` : null,
      scripts.length > 0 ? `scripts=${scripts.map((script) => script.name).join(", ")}` : null,
    ].filter((item): item is string => item !== null);

    return {
      projectName,
      projectType,
      packageManager,
      hasPackageJson,
      hasTsconfig,
      hasReadme,
      hasGit,
      scripts,
      topLevelEntries,
      summary,
    };
  }

  async getScriptCommand(scriptName: string, maxEntries: number): Promise<string[] | null> {
    const inspection = await this.inspect(maxEntries);
    const script = inspection.scripts.find((entry) => entry.name === scriptName);

    if (!inspection.hasPackageJson || !script) {
      return null;
    }

    if (inspection.packageManager === "pnpm") {
      return ["pnpm", "run", scriptName];
    }

    if (inspection.packageManager === "yarn") {
      return ["yarn", "run", scriptName];
    }

    return ["npm", "run", scriptName];
  }
}
