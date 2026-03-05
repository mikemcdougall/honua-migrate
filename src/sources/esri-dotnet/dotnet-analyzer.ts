import { promises as fs } from 'fs';
import path from 'path';
import {
  SourceAnalyzer,
  ScanOptions,
  ScanResult,
  ApiUsage,
  UsageAnalysis,
  ProjectMetadata,
  ComplexityMetrics,
  MigrationReadiness,
  Dependency,
  ScanContext
} from '../../core/migration-framework.js';

/**
 * Source analyzer for ArcGIS Runtime .NET applications
 * Scans C# code for ArcGIS Runtime SDK usage patterns
 */
export class EsriDotNetAnalyzer implements SourceAnalyzer {
  readonly platform = 'esri-dotnet';
  readonly version = '1.0.0';
  readonly supportedExtensions = ['.cs', '.csproj', '.sln', '.xaml'];

  private readonly arcgisPatterns = [
    // Namespaces
    /using\s+Esri\.ArcGISRuntime\.[^;]+;/g,

    // Common classes
    /\b(Map|MapView|SceneView|FeatureLayer|ServiceFeatureTable|GraphicsLayer|Basemap)\b/g,

    // Authentication
    /\b(ArcGISRuntimeEnvironment|AuthenticationManager|Credential)\b/g,

    // Geometry
    /\b(MapPoint|Polyline|Polygon|Envelope|SpatialReference|GeometryEngine)\b/g,

    // Tasks and operations
    /\b(QueryParameters|FeatureQueryResult|IdentifyLayerResult|GeocodeResult)\b/g,

    // Offline
    /\b(OfflineMapTask|GenerateOfflineMapJob|OfflineMapSyncTask)\b/g,

    // Symbols and rendering
    /\b(SimpleMarkerSymbol|SimpleLineSymbol|SimpleFillSymbol|SimpleRenderer|ClassBreaksRenderer)\b/g
  ];

  async scan(directory: string, options: ScanOptions = {}): Promise<ScanResult> {
    const files = await this.collectSourceFiles(directory, options);
    const apiUsages: ApiUsage[] = [];
    const dependencies: Dependency[] = [];
    let totalLinesOfCode = 0;

    // Scan project files for dependencies
    const projectFiles = files.filter(f => f.endsWith('.csproj') || f.endsWith('.sln'));
    for (const projectFile of projectFiles) {
      const projectDeps = await this.analyzeDependencies(projectFile);
      dependencies.push(...projectDeps);
    }

    // Scan source files for API usage
    const sourceFiles = files.filter(f => f.endsWith('.cs') || f.endsWith('.xaml'));
    for (const file of sourceFiles) {
      const content = await fs.readFile(file, 'utf8');
      const lines = content.split('\n');
      totalLinesOfCode += lines.length;

      const fileUsages = await this.analyzeFile(file, content);
      apiUsages.push(...fileUsages);
    }

    const projectMetadata = await this.analyzeProjectStructure(directory);
    const complexity = this.calculateComplexity(apiUsages);
    const migrationReadiness = this.assessMigrationReadiness(apiUsages, dependencies, projectMetadata);

    return {
      platform: this.platform,
      rootDirectory: directory,
      filesScanned: files.length,
      totalLinesOfCode,
      apiUsages,
      dependencies,
      projectMetadata,
      complexity,
      migrationReadiness
    };
  }

  async canAnalyze(directory: string): Promise<boolean> {
    try {
      const files = await fs.readdir(directory);

      // Look for .NET project indicators
      const hasCsProj = files.some(f => f.endsWith('.csproj'));
      const hasSln = files.some(f => f.endsWith('.sln'));
      const hasCsFiles = files.some(f => f.endsWith('.cs'));

      if (!hasCsProj && !hasSln && !hasCsFiles) {
        return false;
      }

      // Check for ArcGIS Runtime references
      const projectFiles = files.filter(f => f.endsWith('.csproj'));
      for (const projectFile of projectFiles) {
        const content = await fs.readFile(path.join(directory, projectFile), 'utf8');
        if (content.includes('Esri.ArcGISRuntime')) {
          return true;
        }
      }

      return false;
    } catch {
      return false;
    }
  }

  async analyzeUsage(usage: ApiUsage): Promise<UsageAnalysis> {
    const alternatives = await this.findAlternatives(usage);
    const migrationPattern = this.getMigrationPattern(usage);
    const codeExamples = this.getCodeExamples(usage);

    return {
      usage,
      alternatives,
      migrationPattern,
      codeExamples,
      relatedUsages: []
    };
  }

  private async collectSourceFiles(directory: string, options: ScanOptions): Promise<string[]> {
    const files: string[] = [];
    const excludePatterns = options.excludePatterns || ['bin', 'obj', 'packages', '.vs', '.git'];

    const collectFromDir = async (dir: string, depth = 0): Promise<void> => {
      if (options.maxDepth && depth > options.maxDepth) return;

      const entries = await fs.readdir(dir, { withFileTypes: true });

      for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);

        if (entry.isDirectory()) {
          const shouldExclude = excludePatterns.some(pattern =>
            entry.name.includes(pattern) || entry.name.startsWith('.')
          );

          if (!shouldExclude) {
            await collectFromDir(fullPath, depth + 1);
          }
        } else if (entry.isFile()) {
          const ext = path.extname(entry.name);
          if (this.supportedExtensions.includes(ext)) {
            files.push(fullPath);
          }
        }
      }
    };

    await collectFromDir(directory);
    return files;
  }

  private async analyzeDependencies(projectFile: string): Promise<Dependency[]> {
    const dependencies: Dependency[] = [];

    try {
      const content = await fs.readFile(projectFile, 'utf8');

      // Parse PackageReference elements
      const packageRefPattern = /<PackageReference\s+Include="([^"]+)"\s+Version="([^"]+)"/g;
      let match;

      while ((match = packageRefPattern.exec(content)) !== null) {
        const [, packageName, version] = match;

        let migrationStatus: 'supported' | 'partial' | 'manual' | 'blocked' = 'manual';

        if (packageName.startsWith('Esri.ArcGISRuntime')) {
          migrationStatus = 'supported'; // Has Honua equivalent
        } else if (packageName.includes('ArcGIS') || packageName.includes('Esri')) {
          migrationStatus = 'manual'; // Needs manual migration
        } else {
          migrationStatus = 'supported'; // Standard .NET packages
        }

        dependencies.push({
          name: packageName,
          version,
          type: 'direct',
          migrationStatus
        });
      }
    } catch (error) {
      console.warn(`Failed to analyze dependencies in ${projectFile}:`, error);
    }

    return dependencies;
  }

  private async analyzeFile(file: string, content: string): Promise<ApiUsage[]> {
    const usages: ApiUsage[] = [];
    const lines = content.split('\n');

    // Analyze using statements
    lines.forEach((line, index) => {
      const usingMatch = line.match(/using\s+(Esri\.ArcGISRuntime[^;]*);/);
      if (usingMatch) {
        usages.push({
          file,
          line: index + 1,
          column: line.indexOf(usingMatch[1]),
          apiName: usingMatch[1],
          apiModule: usingMatch[1].split('.').slice(0, -1).join('.'),
          usageType: 'import',
          context: line.trim(),
          confidence: 100,
          migrationTier: this.getMigrationTier(usingMatch[1]),
          estimatedEffort: this.getEstimatedEffort(usingMatch[1])
        });
      }
    });

    // Analyze API usage patterns
    for (const pattern of this.arcgisPatterns) {
      const matches = content.matchAll(pattern);

      for (const match of matches) {
        if (match.index !== undefined) {
          const lineIndex = content.substring(0, match.index).split('\n').length - 1;
          const lineContent = lines[lineIndex];
          const columnIndex = match.index - content.lastIndexOf('\n', match.index) - 1;

          usages.push({
            file,
            line: lineIndex + 1,
            column: Math.max(0, columnIndex),
            apiName: match[0],
            apiModule: this.inferModule(match[0]),
            usageType: this.inferUsageType(lineContent, match[0]),
            context: lineContent?.trim() || '',
            confidence: 85,
            migrationTier: this.getMigrationTier(match[0]),
            estimatedEffort: this.getEstimatedEffort(match[0])
          });
        }
      }
    }

    return usages;
  }

  private async analyzeProjectStructure(directory: string): Promise<ProjectMetadata> {
    const files = await fs.readdir(directory);

    let projectType = 'Unknown';
    let framework = undefined;
    let targetFramework = undefined;
    let packageManager = undefined;
    const configFiles: string[] = [];

    // Identify project type
    if (files.some(f => f.endsWith('.csproj'))) {
      projectType = '.NET';
      packageManager = 'NuGet';

      // Check for specific frameworks
      if (files.some(f => f.includes('Maui'))) {
        framework = '.NET MAUI';
      } else if (files.some(f => f.includes('Wpf') || f.includes('.xaml'))) {
        framework = 'WPF';
      } else if (files.some(f => f.includes('Forms'))) {
        framework = 'Xamarin.Forms';
      } else {
        framework = 'Console/Library';
      }
    }

    // Find configuration files
    const configPatterns = ['.csproj', '.sln', 'app.config', 'web.config', 'appsettings.json'];
    for (const file of files) {
      if (configPatterns.some(pattern => file.includes(pattern))) {
        configFiles.push(file);
      }
    }

    return {
      projectType,
      framework,
      language: 'C#',
      targetFramework,
      packageManager,
      buildSystem: 'MSBuild',
      configFiles
    };
  }

  private calculateComplexity(apiUsages: ApiUsage[]): ComplexityMetrics {
    const totalApiCalls = apiUsages.length;
    const uniqueApiCount = new Set(apiUsages.map(u => u.apiName)).size;

    const tierCounts = apiUsages.reduce((acc, usage) => {
      acc[usage.migrationTier] = (acc[usage.migrationTier] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const automatableCount = (tierCounts.A || 0) + (tierCounts.B || 0);
    const manualCount = (tierCounts.C || 0) + (tierCounts.manual || 0);
    const blockedCount = 0; // No blocked APIs for .NET migration

    // Calculate complexity score (0-100)
    const automationRate = totalApiCalls > 0 ? automatableCount / totalApiCalls : 1;
    const complexityScore = Math.round((1 - automationRate) * 100);

    // Estimate migration days
    const effortWeights = { low: 0.1, medium: 0.5, high: 1.0 };
    const totalEffort = apiUsages.reduce((sum, usage) => sum + effortWeights[usage.estimatedEffort], 0);
    const estimatedMigrationDays = Math.ceil(totalEffort / 8); // 8 effort units per day

    return {
      totalApiCalls,
      uniqueApiCount,
      automatableCount,
      manualCount,
      blockedCount,
      complexityScore,
      estimatedMigrationDays
    };
  }

  private assessMigrationReadiness(
    apiUsages: ApiUsage[],
    dependencies: Dependency[],
    projectMetadata: ProjectMetadata
  ): MigrationReadiness {
    const blockers: string[] = [];
    const recommendations: string[] = [];

    // Check for blocking dependencies
    const blockedDeps = dependencies.filter(d => d.migrationStatus === 'blocked');
    if (blockedDeps.length > 0) {
      blockers.push(`Blocked dependencies: ${blockedDeps.map(d => d.name).join(', ')}`);
    }

    // Check for unsupported project types
    if (projectMetadata.framework === 'Xamarin.Forms') {
      recommendations.push('Consider migrating to .NET MAUI before Honua migration');
    }

    // Check for high manual effort
    const manualUsages = apiUsages.filter(u => u.migrationTier === 'manual');
    if (manualUsages.length > apiUsages.length * 0.5) {
      recommendations.push('High manual effort required - consider phased migration approach');
    }

    const ready = blockers.length === 0;
    const riskLevel = blockers.length > 0 ? 'high' : manualUsages.length > 10 ? 'medium' : 'low';
    const confidence = Math.max(0, 100 - (blockers.length * 30) - (manualUsages.length * 2));

    return {
      ready,
      blockers,
      recommendations,
      riskLevel,
      confidence
    };
  }

  private getMigrationTier(apiName: string): 'A' | 'B' | 'C' | 'manual' {
    // Tier A: Direct mapping available
    const tierAApis = [
      'Map', 'MapView', 'FeatureLayer', 'ServiceFeatureTable', 'GraphicsLayer',
      'MapPoint', 'Polyline', 'Polygon', 'SpatialReference'
    ];

    // Tier B: Requires minor adaptation
    const tierBApis = [
      'SceneView', 'Basemap', 'QueryParameters', 'FeatureQueryResult',
      'SimpleMarkerSymbol', 'SimpleLineSymbol', 'SimpleFillSymbol'
    ];

    // Tier C: Significant changes needed
    const tierCApis = [
      'OfflineMapTask', 'GenerateOfflineMapJob', 'OfflineMapSyncTask',
      'GeometryEngine', 'AuthenticationManager'
    ];

    if (tierAApis.some(api => apiName.includes(api))) return 'A';
    if (tierBApis.some(api => apiName.includes(api))) return 'B';
    if (tierCApis.some(api => apiName.includes(api))) return 'C';

    return 'manual';
  }

  private getEstimatedEffort(apiName: string): 'low' | 'medium' | 'high' {
    const tier = this.getMigrationTier(apiName);

    switch (tier) {
      case 'A': return 'low';
      case 'B': return 'medium';
      case 'C': return 'high';
      default: return 'high';
    }
  }

  private inferModule(apiName: string): string {
    if (apiName.includes('Map')) return 'Esri.ArcGISRuntime.Mapping';
    if (apiName.includes('Geometry')) return 'Esri.ArcGISRuntime.Geometry';
    if (apiName.includes('Symbol')) return 'Esri.ArcGISRuntime.Symbology';
    if (apiName.includes('Task')) return 'Esri.ArcGISRuntime.Tasks';

    return 'Esri.ArcGISRuntime';
  }

  private inferUsageType(lineContent: string, apiName: string): 'import' | 'constructor' | 'method' | 'property' | 'event' {
    if (lineContent.includes('using')) return 'import';
    if (lineContent.includes('new ' + apiName)) return 'constructor';
    if (lineContent.includes(apiName + '(')) return 'method';
    if (lineContent.includes(apiName + '.')) return 'property';

    return 'property';
  }

  private async findAlternatives(usage: ApiUsage) {
    // This would contain actual mappings from ArcGIS Runtime to Honua patterns
    const mappings = {
      'ServiceFeatureTable': {
        platform: 'honua-dotnet',
        apiName: 'HonuaFeatureService.QueryFeaturesAsync',
        similarity: 85,
        effort: 'medium' as const,
        notes: 'Use HonuaClient.FeatureService for querying features'
      }
    };

    const mapping = mappings[usage.apiName as keyof typeof mappings];
    return mapping ? [mapping] : [];
  }

  private getMigrationPattern(usage: ApiUsage) {
    // Predefined migration patterns
    const patterns = {
      'ServiceFeatureTable': {
        name: 'Feature Service Query',
        description: 'Convert ArcGIS ServiceFeatureTable to Honua FeatureService',
        fromPattern: 'var table = new ServiceFeatureTable(uri); await table.LoadAsync();',
        toPattern: 'var layerDef = await client.FeatureService.GetLayerDefinitionAsync(serviceId, layerId);',
        confidence: 90,
        automation: 'partial' as const,
        prerequisites: ['Initialize HonuaClient', 'Configure authentication']
      }
    };

    return patterns[usage.apiName as keyof typeof patterns];
  }

  private getCodeExamples(usage: ApiUsage) {
    const examples = {
      'ServiceFeatureTable': [
        {
          title: 'Basic Feature Query',
          before: `var featureTable = new ServiceFeatureTable(new Uri(serviceUrl));
await featureTable.LoadAsync();

var queryParams = new QueryParameters();
queryParams.WhereClause = "POP2000 > 1000000";
var result = await featureTable.QueryFeaturesAsync(queryParams);`,
          after: `var config = new HonuaClientConfiguration
{
    ServerUrl = "https://your-server.com",
    ApiKey = "your-key"
};
var client = await HonuaClient.CreateAsync(config);

var query = new FeatureQuery { WhereClause = "POP2000 > 1000000" };
var result = await client.FeatureService.QueryFeaturesAsync("service-id", layerId, query);`,
          explanation: 'Replace ArcGIS ServiceFeatureTable with Honua FeatureService client for querying features.'
        }
      ]
    };

    return examples[usage.apiName as keyof typeof examples] || [];
  }
}