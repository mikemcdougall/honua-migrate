import { EventEmitter } from 'events';

/**
 * Core migration framework interfaces and base classes
 */

export interface SourceAnalyzer {
  readonly platform: string;
  readonly version: string;
  readonly supportedExtensions: string[];

  /**
   * Scan a codebase for platform-specific API usage
   */
  scan(directory: string, options?: ScanOptions): Promise<ScanResult>;

  /**
   * Validate that this analyzer can handle the given codebase
   */
  canAnalyze(directory: string): Promise<boolean>;

  /**
   * Get detailed information about a specific API usage
   */
  analyzeUsage(usage: ApiUsage): Promise<UsageAnalysis>;
}

export interface TargetGenerator {
  readonly platform: string;
  readonly version: string;
  readonly supportedTemplates: string[];

  /**
   * Generate target code from source analysis
   */
  generate(analysis: ScanResult, options?: GenerateOptions): Promise<GenerateResult>;

  /**
   * Apply transformations to convert source patterns to target patterns
   */
  transform(sourceCode: string, transformations: Transformation[]): Promise<TransformResult>;

  /**
   * Generate project scaffold using a template
   */
  scaffold(template: string, options?: ScaffoldOptions): Promise<ScaffoldResult>;
}

export interface MigrationEngine extends EventEmitter {
  /**
   * Register a source analyzer
   */
  registerSource(analyzer: SourceAnalyzer): void;

  /**
   * Register a target generator
   */
  registerTarget(generator: TargetGenerator): void;

  /**
   * Get available source platforms
   */
  getAvailableSources(): string[];

  /**
   * Get available target platforms
   */
  getAvailableTargets(): string[];

  /**
   * Perform end-to-end migration
   */
  migrate(options: MigrationOptions): Promise<MigrationResult>;
}

export interface ScanOptions {
  excludePatterns?: string[];
  includeDependencies?: boolean;
  maxDepth?: number;
  followSymlinks?: boolean;
  customRules?: ScanRule[];
}

export interface ScanResult {
  platform: string;
  rootDirectory: string;
  filesScanned: number;
  totalLinesOfCode: number;
  apiUsages: ApiUsage[];
  dependencies: Dependency[];
  projectMetadata: ProjectMetadata;
  complexity: ComplexityMetrics;
  migrationReadiness: MigrationReadiness;
}

export interface ApiUsage {
  file: string;
  line: number;
  column: number;
  apiName: string;
  apiModule: string;
  usageType: 'import' | 'constructor' | 'method' | 'property' | 'event';
  context: string;
  confidence: number;
  migrationTier: 'A' | 'B' | 'C' | 'manual';
  estimatedEffort: 'low' | 'medium' | 'high';
}

export interface Dependency {
  name: string;
  version: string;
  type: 'direct' | 'transitive';
  license?: string;
  migrationStatus: 'supported' | 'partial' | 'manual' | 'blocked';
}

export interface ProjectMetadata {
  projectType: string;
  framework?: string;
  language: string;
  targetFramework?: string;
  packageManager?: string;
  buildSystem?: string;
  configFiles: string[];
}

export interface ComplexityMetrics {
  totalApiCalls: number;
  uniqueApiCount: number;
  automatableCount: number;
  manualCount: number;
  blockedCount: number;
  complexityScore: number; // 0-100
  estimatedMigrationDays: number;
}

export interface MigrationReadiness {
  ready: boolean;
  blockers: string[];
  recommendations: string[];
  riskLevel: 'low' | 'medium' | 'high';
  confidence: number; // 0-100
}

export interface UsageAnalysis {
  usage: ApiUsage;
  alternatives: Alternative[];
  migrationPattern?: MigrationPattern;
  codeExamples: CodeExample[];
  relatedUsages: ApiUsage[];
}

export interface Alternative {
  platform: string;
  apiName: string;
  similarity: number; // 0-100
  effort: 'low' | 'medium' | 'high';
  notes: string;
}

export interface MigrationPattern {
  name: string;
  description: string;
  fromPattern: string;
  toPattern: string;
  confidence: number;
  automation: 'full' | 'partial' | 'manual';
  prerequisites: string[];
}

export interface CodeExample {
  title: string;
  before: string;
  after: string;
  explanation: string;
  links?: string[];
}

export interface GenerateOptions {
  outputDirectory: string;
  template?: string;
  overwrite?: boolean;
  createBackup?: boolean;
  dryRun?: boolean;
  customMappings?: Record<string, string>;
}

export interface GenerateResult {
  success: boolean;
  outputDirectory: string;
  filesGenerated: string[];
  transformations: AppliedTransformation[];
  warnings: string[];
  errors: string[];
  metrics: GenerationMetrics;
}

export interface Transformation {
  type: 'import' | 'replace' | 'refactor' | 'remove' | 'add';
  pattern: string | RegExp;
  replacement: string;
  conditions?: string[];
  scope: 'file' | 'project';
}

export interface TransformResult {
  originalCode: string;
  transformedCode: string;
  transformations: AppliedTransformation[];
  warnings: string[];
  errors: string[];
}

export interface AppliedTransformation {
  transformation: Transformation;
  location: { file: string; line: number; column: number };
  success: boolean;
  error?: string;
}

export interface ScaffoldOptions {
  outputDirectory: string;
  projectName: string;
  namespace?: string;
  parameters?: Record<string, any>;
  overwrite?: boolean;
}

export interface ScaffoldResult {
  success: boolean;
  outputDirectory: string;
  filesCreated: string[];
  templatesApplied: string[];
  nextSteps: string[];
}

export interface GenerationMetrics {
  totalFiles: number;
  linesGenerated: number;
  transformationCount: number;
  automationRate: number; // percentage
  manualInterventionsRequired: number;
}

export interface MigrationOptions {
  sourceDirectory: string;
  outputDirectory: string;
  sourcePlatform: string;
  targetPlatform: string;
  template?: string;
  config?: MigrationConfig;
  dryRun?: boolean;
  createBackup?: boolean;
}

export interface MigrationConfig {
  customMappings?: Record<string, string>;
  excludePatterns?: string[];
  transformationRules?: TransformationRule[];
  targetSettings?: Record<string, any>;
  reportSettings?: ReportSettings;
}

export interface TransformationRule {
  name: string;
  enabled: boolean;
  priority: number;
  conditions: string[];
  transformations: Transformation[];
}

export interface ReportSettings {
  includeMetrics: boolean;
  includeExamples: boolean;
  includeDependencies: boolean;
  format: 'json' | 'html' | 'markdown';
  outputPath?: string;
}

export interface MigrationResult {
  success: boolean;
  scanResult: ScanResult;
  generateResult: GenerateResult;
  report: MigrationReport;
  duration: number; // milliseconds
}

export interface MigrationReport {
  summary: MigrationSummary;
  sourceAnalysis: ScanResult;
  transformations: TransformationSummary;
  recommendations: Recommendation[];
  nextSteps: string[];
  resources: Resource[];
}

export interface MigrationSummary {
  totalFiles: number;
  migratedFiles: number;
  linesOfCode: number;
  automationRate: number;
  complexity: 'low' | 'medium' | 'high';
  estimatedEffort: string;
  riskFactors: string[];
}

export interface TransformationSummary {
  automaticTransformations: number;
  manualInterventions: number;
  blockedTransformations: number;
  warnings: number;
  errors: number;
  details: TransformationDetail[];
}

export interface TransformationDetail {
  file: string;
  type: string;
  status: 'success' | 'warning' | 'error' | 'manual';
  description: string;
  before?: string;
  after?: string;
}

export interface Recommendation {
  type: 'performance' | 'architecture' | 'migration' | 'testing';
  priority: 'low' | 'medium' | 'high';
  title: string;
  description: string;
  actionItems: string[];
}

export interface Resource {
  title: string;
  url: string;
  type: 'documentation' | 'tutorial' | 'example' | 'tool';
  description: string;
}

export interface ScanRule {
  name: string;
  pattern: string | RegExp;
  fileExtensions: string[];
  handler: (match: RegExpMatchArray, context: ScanContext) => ApiUsage | null;
}

export interface ScanContext {
  file: string;
  content: string;
  line: number;
  projectMetadata: ProjectMetadata;
}

/**
 * Base implementation of migration engine
 */
export class BaseMigrationEngine extends EventEmitter implements MigrationEngine {
  private sources = new Map<string, SourceAnalyzer>();
  private targets = new Map<string, TargetGenerator>();

  registerSource(analyzer: SourceAnalyzer): void {
    this.sources.set(analyzer.platform, analyzer);
    this.emit('sourceRegistered', analyzer.platform);
  }

  registerTarget(generator: TargetGenerator): void {
    this.targets.set(generator.platform, generator);
    this.emit('targetRegistered', generator.platform);
  }

  getAvailableSources(): string[] {
    return Array.from(this.sources.keys());
  }

  getAvailableTargets(): string[] {
    return Array.from(this.targets.keys());
  }

  async migrate(options: MigrationOptions): Promise<MigrationResult> {
    const startTime = Date.now();

    this.emit('migrationStarted', options);

    try {
      // Get source analyzer
      const sourceAnalyzer = this.sources.get(options.sourcePlatform);
      if (!sourceAnalyzer) {
        throw new Error(`Source platform '${options.sourcePlatform}' not supported`);
      }

      // Get target generator
      const targetGenerator = this.targets.get(options.targetPlatform);
      if (!targetGenerator) {
        throw new Error(`Target platform '${options.targetPlatform}' not supported`);
      }

      // Scan source code
      this.emit('scanStarted');
      const scanResult = await sourceAnalyzer.scan(options.sourceDirectory, {
        excludePatterns: options.config?.excludePatterns
      });
      this.emit('scanCompleted', scanResult);

      // Generate target code
      this.emit('generationStarted');
      const generateResult = await targetGenerator.generate(scanResult, {
        outputDirectory: options.outputDirectory,
        template: options.template,
        dryRun: options.dryRun,
        createBackup: options.createBackup,
        customMappings: options.config?.customMappings
      });
      this.emit('generationCompleted', generateResult);

      // Build migration report
      const report = this.buildMigrationReport(scanResult, generateResult);

      const duration = Date.now() - startTime;
      const result: MigrationResult = {
        success: generateResult.success,
        scanResult,
        generateResult,
        report,
        duration
      };

      this.emit('migrationCompleted', result);
      return result;

    } catch (error) {
      this.emit('migrationFailed', error);
      throw error;
    }
  }

  private buildMigrationReport(scanResult: ScanResult, generateResult: GenerateResult): MigrationReport {
    const automationRate = (scanResult.complexity.automatableCount / scanResult.complexity.totalApiCalls) * 100;

    return {
      summary: {
        totalFiles: scanResult.filesScanned,
        migratedFiles: generateResult.filesGenerated.length,
        linesOfCode: scanResult.totalLinesOfCode,
        automationRate,
        complexity: scanResult.complexity.complexityScore > 70 ? 'high' :
                   scanResult.complexity.complexityScore > 40 ? 'medium' : 'low',
        estimatedEffort: `${scanResult.complexity.estimatedMigrationDays} days`,
        riskFactors: scanResult.migrationReadiness.blockers
      },
      sourceAnalysis: scanResult,
      transformations: {
        automaticTransformations: generateResult.transformations.filter(t => t.success).length,
        manualInterventions: generateResult.transformations.filter(t => !t.success).length,
        blockedTransformations: 0,
        warnings: generateResult.warnings.length,
        errors: generateResult.errors.length,
        details: generateResult.transformations.map(t => ({
          file: t.location.file,
          type: t.transformation.type,
          status: t.success ? 'success' : 'error',
          description: `Applied ${t.transformation.type} transformation`
        }))
      },
      recommendations: [],
      nextSteps: [],
      resources: []
    };
  }
}