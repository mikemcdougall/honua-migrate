import { promises as fs } from 'fs';
import path from 'path';
import {
  TargetGenerator,
  ScanResult,
  GenerateOptions,
  GenerateResult,
  Transformation,
  TransformResult,
  ScaffoldOptions,
  ScaffoldResult,
  AppliedTransformation,
  GenerationMetrics
} from '../../core/migration-framework.js';

/**
 * Target generator for Honua .NET Mobile SDK
 * Generates C# code that uses the Honua Mobile SDK instead of ArcGIS Runtime
 */
export class HonuaDotNetGenerator implements TargetGenerator {
  readonly platform = 'honua-dotnet';
  readonly version = '1.0.0';
  readonly supportedTemplates = ['console', 'maui-mobile', 'wpf-desktop', 'blazor-web'];

  private readonly transformationRules: Transformation[] = [
    // Using statement transformations
    {
      type: 'replace',
      pattern: /using\s+Esri\.ArcGISRuntime\.Mapping;/g,
      replacement: 'using Honua.Mobile.Core.Client;\nusing Honua.Mobile.Core.Models;',
      scope: 'file'
    },
    {
      type: 'replace',
      pattern: /using\s+Esri\.ArcGISRuntime\.UI\.Controls;/g,
      replacement: 'using Honua.Mobile.Maui.Controls;',
      scope: 'file'
    },
    {
      type: 'replace',
      pattern: /using\s+Esri\.ArcGISRuntime\.Data;/g,
      replacement: 'using Honua.Mobile.Core.Client;',
      scope: 'file'
    },

    // Authentication transformations
    {
      type: 'replace',
      pattern: /ArcGISRuntimeEnvironment\.ApiKey\s*=\s*"([^"]+)";/g,
      replacement: 'await client.Authentication.SetApiKeyAsync("$1");',
      scope: 'file'
    },

    // Map and MapView transformations
    {
      type: 'replace',
      pattern: /new\s+Map\s*\(\s*BasemapStyle\.([^)]+)\s*\)/g,
      replacement: 'await mapView.CreateMapAsync()',
      scope: 'file'
    },
    {
      type: 'replace',
      pattern: /var\s+(\w+)\s*=\s*new\s+MapView\s*\(\s*\);/g,
      replacement: 'var $1 = new HonuaMapView();\nawait $1.InitializeAsync(client);',
      scope: 'file'
    },

    // FeatureLayer transformations
    {
      type: 'replace',
      pattern: /new\s+ServiceFeatureTable\s*\(\s*new\s+Uri\s*\(\s*"([^"]+)"\s*\)\s*\)/g,
      replacement: '// TODO: Replace with client.FeatureService.GetLayerDefinitionAsync("service-id", layerId)',
      scope: 'file'
    },
    {
      type: 'replace',
      pattern: /await\s+(\w+)\.LoadAsync\s*\(\s*\);/g,
      replacement: '// TODO: Layer loading handled automatically by Honua SDK',
      scope: 'file'
    },

    // Query transformations
    {
      type: 'replace',
      pattern: /new\s+QueryParameters\s*\(\s*\)/g,
      replacement: 'new FeatureQuery()',
      scope: 'file'
    },
    {
      type: 'replace',
      pattern: /(\w+)\.WhereClause\s*=\s*"([^"]+)";/g,
      replacement: '$1.WhereClause = "$2";',
      scope: 'file'
    },
    {
      type: 'replace',
      pattern: /await\s+(\w+)\.QueryFeaturesAsync\s*\(\s*(\w+)\s*\)/g,
      replacement: 'await client.FeatureService.QueryFeaturesAsync("service-id", layerId, $2)',
      scope: 'file'
    },

    // Geometry transformations
    {
      type: 'replace',
      pattern: /new\s+MapPoint\s*\(\s*([^,]+),\s*([^,]+)\s*\)/g,
      replacement: 'new Point($1, $2)',
      scope: 'file'
    },
    {
      type: 'replace',
      pattern: /SpatialReferences\.Wgs84/g,
      replacement: 'SpatialReference.Wgs84',
      scope: 'file'
    },

    // Symbol transformations
    {
      type: 'replace',
      pattern: /new\s+SimpleMarkerSymbol\s*\(\s*SimpleMarkerSymbolStyle\.([^,]+),\s*Color\.([^,]+),\s*(\d+)\s*\)/g,
      replacement: 'new SimpleMarkerSymbol { Style = MarkerStyle.$1, Color = "#$2", Size = $3 }',
      scope: 'file'
    }
  ];

  async generate(analysis: ScanResult, options: GenerateOptions): Promise<GenerateResult> {
    const startTime = Date.now();
    const filesGenerated: string[] = [];
    const transformations: AppliedTransformation[] = [];
    const warnings: string[] = [];
    const errors: string[] = [];

    try {
      // Create output directory
      await fs.mkdir(options.outputDirectory, { recursive: true });

      // Scaffold project if template specified
      if (options.template) {
        const scaffoldResult = await this.scaffold(options.template, {
          outputDirectory: options.outputDirectory,
          projectName: path.basename(options.outputDirectory),
          overwrite: options.overwrite
        });

        if (!scaffoldResult.success) {
          errors.push('Failed to scaffold project template');
        } else {
          filesGenerated.push(...scaffoldResult.filesCreated);
        }
      }

      // Process each source file that has API usages
      const filesToProcess = analysis.apiUsages
        .map(usage => usage.file)
        .filter((file, index, self) => self.indexOf(file) === index); // unique files

      for (const sourceFile of filesToProcess) {
        try {
          const result = await this.transformFile(sourceFile, options);

          if (result.success) {
            filesGenerated.push(result.outputFile);
            transformations.push(...result.transformations);
            warnings.push(...result.warnings);
          } else {
            errors.push(`Failed to transform ${sourceFile}: ${result.error}`);
          }
        } catch (error) {
          errors.push(`Error processing ${sourceFile}: ${error}`);
        }
      }

      // Generate additional files
      await this.generateConfigurationFiles(options.outputDirectory, analysis);
      await this.generateReadmeFile(options.outputDirectory, analysis);

      const metrics = this.calculateMetrics(analysis, transformations);

      return {
        success: errors.length === 0,
        outputDirectory: options.outputDirectory,
        filesGenerated,
        transformations,
        warnings,
        errors,
        metrics
      };

    } catch (error) {
      errors.push(`Generation failed: ${error}`);

      return {
        success: false,
        outputDirectory: options.outputDirectory,
        filesGenerated,
        transformations,
        warnings,
        errors,
        metrics: this.calculateMetrics(analysis, transformations)
      };
    }
  }

  async transform(sourceCode: string, transformations: Transformation[]): Promise<TransformResult> {
    let transformedCode = sourceCode;
    const appliedTransformations: AppliedTransformation[] = [];
    const warnings: string[] = [];
    const errors: string[] = [];

    for (const transformation of transformations) {
      try {
        const originalCode = transformedCode;

        if (transformation.type === 'replace') {
          if (typeof transformation.pattern === 'string') {
            transformedCode = transformedCode.replace(transformation.pattern, transformation.replacement);
          } else {
            transformedCode = transformedCode.replace(transformation.pattern, transformation.replacement);
          }
        }

        // Check if transformation was applied
        const wasApplied = originalCode !== transformedCode;

        appliedTransformations.push({
          transformation,
          location: { file: '', line: 0, column: 0 }, // Would need proper AST for accurate location
          success: wasApplied,
          error: wasApplied ? undefined : 'Pattern not found'
        });

        if (!wasApplied) {
          warnings.push(`Transformation not applied: ${transformation.type} - pattern not found`);
        }

      } catch (error) {
        errors.push(`Transformation failed: ${error}`);
        appliedTransformations.push({
          transformation,
          location: { file: '', line: 0, column: 0 },
          success: false,
          error: String(error)
        });
      }
    }

    return {
      originalCode: sourceCode,
      transformedCode,
      transformations: appliedTransformations,
      warnings,
      errors
    };
  }

  async scaffold(template: string, options: ScaffoldOptions): Promise<ScaffoldResult> {
    try {
      const templateDir = await this.getTemplatePath(template);
      const filesCreated: string[] = [];
      const templatesApplied: string[] = [template];

      // Copy template files
      await this.copyTemplateFiles(templateDir, options.outputDirectory, options.parameters || {});

      // Get list of created files
      const createdFiles = await this.getCreatedFiles(options.outputDirectory);
      filesCreated.push(...createdFiles);

      const nextSteps = this.getTemplateNextSteps(template);

      return {
        success: true,
        outputDirectory: options.outputDirectory,
        filesCreated,
        templatesApplied,
        nextSteps
      };

    } catch (error) {
      return {
        success: false,
        outputDirectory: options.outputDirectory,
        filesCreated: [],
        templatesApplied: [],
        nextSteps: [`Template scaffolding failed: ${error}`]
      };
    }
  }

  private async transformFile(sourceFile: string, options: GenerateOptions): Promise<{
    success: boolean;
    outputFile: string;
    transformations: AppliedTransformation[];
    warnings: string[];
    error?: string;
  }> {
    try {
      // Read source file
      const sourceCode = await fs.readFile(sourceFile, 'utf8');

      // Apply transformations
      const transformResult = await this.transform(sourceCode, this.transformationRules);

      // Add Honua-specific code
      const enhancedCode = await this.addHonuaSpecificCode(transformResult.transformedCode, sourceFile);

      // Determine output file path
      const relativePath = path.relative(process.cwd(), sourceFile);
      const outputFile = path.join(options.outputDirectory, relativePath);

      // Ensure output directory exists
      await fs.mkdir(path.dirname(outputFile), { recursive: true });

      // Write transformed file
      if (!options.dryRun) {
        // Create backup if requested
        if (options.createBackup) {
          await fs.copyFile(sourceFile, sourceFile + '.bak');
        }

        await fs.writeFile(outputFile, enhancedCode, 'utf8');
      }

      return {
        success: true,
        outputFile,
        transformations: transformResult.transformations,
        warnings: transformResult.warnings
      };

    } catch (error) {
      return {
        success: false,
        outputFile: '',
        transformations: [],
        warnings: [],
        error: String(error)
      };
    }
  }

  private async addHonuaSpecificCode(code: string, sourceFile: string): Promise<string> {
    let enhancedCode = code;

    // Add Honua client initialization if MapView is used
    if (code.includes('HonuaMapView') && !code.includes('HonuaClient')) {
      const clientInitCode = `
// Honua client initialization
private IHonuaClient _client;

private async Task InitializeHonuaAsync()
{
    var config = new HonuaClientConfigurationBuilder()
        .WithServerUrl("https://your-honua-server.com")
        .WithApiKey("your-api-key")
        .WithCaching(enabled: true)
        .Build();

    _client = await HonuaClient.CreateAsync(config);
}`;

      enhancedCode = clientInitCode + '\n\n' + enhancedCode;
    }

    // Add TODO comments for manual interventions
    if (code.includes('TODO:')) {
      enhancedCode = '// TODO: Review and complete Honua migration\n' + enhancedCode;
    }

    return enhancedCode;
  }

  private async generateConfigurationFiles(outputDirectory: string, analysis: ScanResult): Promise<void> {
    // Generate appsettings.json for Honua configuration
    const appSettings = {
      "Honua": {
        "ServerUrl": "https://your-honua-server.com",
        "DefaultTimeout": "00:00:30",
        "EnableCaching": true,
        "MaxCacheSize": "100MB",
        "EnableOfflineMode": false
      },
      "Logging": {
        "LogLevel": {
          "Default": "Information",
          "Honua": "Debug"
        }
      }
    };

    const appSettingsPath = path.join(outputDirectory, 'appsettings.json');
    await fs.writeFile(appSettingsPath, JSON.stringify(appSettings, null, 2));

    // Generate NuGet package references
    const nugetConfig = `<Project Sdk="Microsoft.NET.Sdk">

  <PropertyGroup>
    <TargetFramework>net8.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
  </PropertyGroup>

  <ItemGroup>
    <!-- Honua Mobile SDK -->
    <PackageReference Include="Honua.Mobile.Core" Version="1.0.0" />
    <PackageReference Include="Honua.Mobile.Maui" Version="1.0.0" Condition="'$(Framework)' == 'MAUI'" />

    <!-- Remove ArcGIS Runtime references -->
    <!-- <PackageReference Include="Esri.ArcGISRuntime.WPF" Version="100.15.0" /> -->
  </ItemGroup>

</Project>`;

    const projectPath = path.join(outputDirectory, 'Honua.csproj');
    await fs.writeFile(projectPath, nugetConfig);
  }

  private async generateReadmeFile(outputDirectory: string, analysis: ScanResult): Promise<void> {
    const readmeContent = `# Honua Migration Result

This project has been migrated from ArcGIS Runtime to Honua Mobile SDK.

## Migration Summary

- **Files Processed**: ${analysis.filesScanned}
- **API Usages Found**: ${analysis.apiUsages.length}
- **Automation Rate**: ${Math.round((analysis.complexity.automatableCount / analysis.complexity.totalApiCalls) * 100)}%
- **Estimated Effort**: ${analysis.complexity.estimatedMigrationDays} days

## Next Steps

1. **Update Configuration**: Edit \`appsettings.json\` with your Honua server details
2. **Install Packages**: Run \`dotnet restore\` to install Honua SDK packages
3. **Review TODO Comments**: Search for \`TODO:\` comments and complete manual migrations
4. **Test Functionality**: Verify that map display and feature operations work correctly
5. **Authentication**: Configure authentication using API keys or OAuth

## Manual Migration Required

The following items require manual attention:

${analysis.apiUsages
  .filter(usage => usage.migrationTier === 'manual')
  .slice(0, 5)
  .map(usage => `- ${usage.apiName} in ${path.basename(usage.file)}:${usage.line}`)
  .join('\n')}

${analysis.apiUsages.filter(usage => usage.migrationTier === 'manual').length > 5
  ? `... and ${analysis.apiUsages.filter(usage => usage.migrationTier === 'manual').length - 5} more items`
  : ''}

## Resources

- [Honua Documentation](https://docs.honua.dev)
- [Migration Guide](https://docs.honua.dev/migration/arcgis-runtime)
- [API Reference](https://docs.honua.dev/api/dotnet)
- [Examples](https://github.com/honua-project/examples)

## Support

For migration assistance, visit [Honua Community](https://community.honua.dev) or create an issue in the [migration repository](https://github.com/honua-project/honua-migrate).
`;

    const readmePath = path.join(outputDirectory, 'README.md');
    await fs.writeFile(readmePath, readmeContent);
  }

  private calculateMetrics(analysis: ScanResult, transformations: AppliedTransformation[]): GenerationMetrics {
    const totalFiles = new Set(analysis.apiUsages.map(u => u.file)).size;
    const successfulTransformations = transformations.filter(t => t.success).length;
    const totalTransformations = transformations.length;

    return {
      totalFiles,
      linesGenerated: analysis.totalLinesOfCode, // Approximation
      transformationCount: totalTransformations,
      automationRate: totalTransformations > 0 ? (successfulTransformations / totalTransformations) * 100 : 0,
      manualInterventionsRequired: analysis.complexity.manualCount
    };
  }

  private async getTemplatePath(template: string): Promise<string> {
    // In a real implementation, this would resolve template paths
    return path.join(process.cwd(), 'templates', template);
  }

  private async copyTemplateFiles(templateDir: string, outputDir: string, parameters: Record<string, any>): Promise<void> {
    // Template copying logic would go here
    // For now, create a basic structure
    await fs.mkdir(outputDir, { recursive: true });
  }

  private async getCreatedFiles(directory: string): Promise<string[]> {
    const files: string[] = [];

    const readDir = async (dir: string): Promise<void> => {
      const entries = await fs.readdir(dir, { withFileTypes: true });

      for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);

        if (entry.isDirectory()) {
          await readDir(fullPath);
        } else {
          files.push(fullPath);
        }
      }
    };

    await readDir(directory);
    return files;
  }

  private getTemplateNextSteps(template: string): string[] {
    const steps = {
      'maui-mobile': [
        'Configure platform-specific settings in Platforms/ folder',
        'Set up authentication in MauiProgram.cs',
        'Test on target devices (iOS/Android)',
        'Configure app icons and splash screens'
      ],
      'wpf-desktop': [
        'Configure WPF-specific map controls',
        'Set up authentication in App.xaml.cs',
        'Test desktop functionality',
        'Package for deployment'
      ],
      'console': [
        'Configure authentication in Program.cs',
        'Test console functionality',
        'Add error handling and logging'
      ]
    };

    return steps[template as keyof typeof steps] || ['Complete the migration manually'];
  }
}