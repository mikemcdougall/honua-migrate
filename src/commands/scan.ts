import chalk from 'chalk';
import ora from 'ora';
import { promises as fs } from 'fs';
import { BaseMigrationEngine } from '../core/migration-framework.js';
import { EsriDotNetAnalyzer } from '../sources/esri-dotnet/dotnet-analyzer.js';

interface ScanCommandOptions {
  source?: string;
  input?: string;
  output?: string;
  format?: 'json' | 'html' | 'markdown';
  includeDependencies?: boolean;
  exclude?: string;
}

export async function scanCommand(options: ScanCommandOptions): Promise<void> {
  const spinner = ora('Initializing migration scan...').start();

  try {
    // Validate required options
    if (!options.source) {
      spinner.fail('Source platform is required. Use --source to specify.');
      process.exit(1);
    }

    if (!options.input) {
      spinner.fail('Input directory is required. Use --input to specify.');
      process.exit(1);
    }

    // Initialize migration engine
    const engine = new BaseMigrationEngine();

    // Register source analyzers
    if (options.source === 'esri-dotnet') {
      engine.registerSource(new EsriDotNetAnalyzer());
    } else {
      spinner.fail(`Unsupported source platform: ${options.source}`);
      process.exit(1);
    }

    spinner.text = `Scanning ${options.source} codebase at ${options.input}...`;

    // Get analyzer and scan
    const analyzer = engine['sources'].get(options.source);
    if (!analyzer) {
      spinner.fail(`No analyzer available for ${options.source}`);
      process.exit(1);
    }

    // Check if analyzer can handle the directory
    const canAnalyze = await analyzer.canAnalyze(options.input);
    if (!canAnalyze) {
      spinner.fail(`Directory ${options.input} does not appear to contain ${options.source} code`);
      process.exit(1);
    }

    // Perform scan
    const excludePatterns = options.exclude ? options.exclude.split(',') : undefined;
    const scanResult = await analyzer.scan(options.input, {
      excludePatterns,
      includeDependencies: options.includeDependencies
    });

    spinner.succeed('Scan completed successfully!');

    // Display summary
    console.log('\n' + chalk.bold('📊 Scan Results Summary'));
    console.log(chalk.cyan(`Platform: ${scanResult.platform}`));
    console.log(chalk.cyan(`Files Scanned: ${scanResult.filesScanned}`));
    console.log(chalk.cyan(`Lines of Code: ${scanResult.totalLinesOfCode.toLocaleString()}`));
    console.log(chalk.cyan(`API Usages Found: ${scanResult.apiUsages.length}`));
    console.log(chalk.cyan(`Dependencies: ${scanResult.dependencies.length}`));

    // Migration complexity
    console.log('\n' + chalk.bold('🧮 Migration Complexity'));
    console.log(chalk.green(`Tier A (Automatic): ${scanResult.complexity.automatableCount}`));
    console.log(chalk.yellow(`Manual Effort Required: ${scanResult.complexity.manualCount}`));
    console.log(chalk.red(`Complexity Score: ${scanResult.complexity.complexityScore}/100`));
    console.log(chalk.blue(`Estimated Effort: ${scanResult.complexity.estimatedMigrationDays} days`));

    // Migration readiness
    console.log('\n' + chalk.bold('✅ Migration Readiness'));
    const readinessColor = scanResult.migrationReadiness.ready ? chalk.green : chalk.red;
    console.log(readinessColor(`Ready: ${scanResult.migrationReadiness.ready ? 'Yes' : 'No'}`));
    console.log(chalk.blue(`Risk Level: ${scanResult.migrationReadiness.riskLevel}`));
    console.log(chalk.blue(`Confidence: ${scanResult.migrationReadiness.confidence}%`));

    if (scanResult.migrationReadiness.blockers.length > 0) {
      console.log('\n' + chalk.bold.red('🚫 Migration Blockers:'));
      scanResult.migrationReadiness.blockers.forEach(blocker => {
        console.log(chalk.red(`  - ${blocker}`));
      });
    }

    if (scanResult.migrationReadiness.recommendations.length > 0) {
      console.log('\n' + chalk.bold.yellow('💡 Recommendations:'));
      scanResult.migrationReadiness.recommendations.forEach(rec => {
        console.log(chalk.yellow(`  - ${rec}`));
      });
    }

    // Top API usages
    const topUsages = scanResult.apiUsages
      .reduce((acc, usage) => {
        acc[usage.apiName] = (acc[usage.apiName] || 0) + 1;
        return acc;
      }, {} as Record<string, number>);

    const sortedUsages = Object.entries(topUsages)
      .sort(([,a], [,b]) => b - a)
      .slice(0, 10);

    if (sortedUsages.length > 0) {
      console.log('\n' + chalk.bold('🔍 Top API Usages:'));
      sortedUsages.forEach(([api, count]) => {
        console.log(chalk.cyan(`  ${api}: ${count} usage${count > 1 ? 's' : ''}`));
      });
    }

    // Save results if output specified
    if (options.output) {
      const outputSpinner = ora('Saving scan results...').start();

      try {
        const outputFormat = options.format || 'json';
        let outputContent: string;

        switch (outputFormat) {
          case 'json':
            outputContent = JSON.stringify(scanResult, null, 2);
            break;
          case 'markdown':
            outputContent = generateMarkdownReport(scanResult);
            break;
          case 'html':
            outputContent = generateHtmlReport(scanResult);
            break;
          default:
            throw new Error(`Unsupported output format: ${outputFormat}`);
        }

        await fs.writeFile(options.output, outputContent, 'utf8');
        outputSpinner.succeed(`Results saved to ${options.output}`);
      } catch (error) {
        outputSpinner.fail(`Failed to save results: ${error}`);
      }
    }

    console.log('\n' + chalk.bold.green('🎉 Scan completed! Use "convert" command to begin migration.'));

  } catch (error) {
    spinner.fail(`Scan failed: ${error}`);
    console.error(error);
    process.exit(1);
  }
}

function generateMarkdownReport(scanResult: any): string {
  return `# Migration Scan Report

## Summary
- **Platform**: ${scanResult.platform}
- **Files**: ${scanResult.filesScanned}
- **Lines of Code**: ${scanResult.totalLinesOfCode.toLocaleString()}
- **API Usages**: ${scanResult.apiUsages.length}

## Migration Complexity
- **Automatic**: ${scanResult.complexity.automatableCount}
- **Manual**: ${scanResult.complexity.manualCount}
- **Score**: ${scanResult.complexity.complexityScore}/100
- **Estimated Days**: ${scanResult.complexity.estimatedMigrationDays}

## Migration Readiness
- **Ready**: ${scanResult.migrationReadiness.ready ? 'Yes' : 'No'}
- **Risk Level**: ${scanResult.migrationReadiness.riskLevel}
- **Confidence**: ${scanResult.migrationReadiness.confidence}%

Generated by Honua Migration Tool
`;
}

function generateHtmlReport(scanResult: any): string {
  return `<!DOCTYPE html>
<html>
<head>
    <title>Migration Scan Report</title>
    <style>
        body { font-family: Arial, sans-serif; margin: 40px; }
        .summary { background: #f5f5f5; padding: 20px; border-radius: 5px; }
        .metric { margin: 10px 0; }
        .ready { color: green; }
        .not-ready { color: red; }
    </style>
</head>
<body>
    <h1>Migration Scan Report</h1>
    <div class="summary">
        <h2>Summary</h2>
        <div class="metric"><strong>Platform:</strong> ${scanResult.platform}</div>
        <div class="metric"><strong>Files:</strong> ${scanResult.filesScanned}</div>
        <div class="metric"><strong>Lines of Code:</strong> ${scanResult.totalLinesOfCode.toLocaleString()}</div>
        <div class="metric"><strong>API Usages:</strong> ${scanResult.apiUsages.length}</div>
    </div>

    <h2>Migration Readiness</h2>
    <div class="${scanResult.migrationReadiness.ready ? 'ready' : 'not-ready'}">
        <strong>${scanResult.migrationReadiness.ready ? 'Ready' : 'Not Ready'}</strong>
    </div>

    <p><em>Generated by Honua Migration Tool</em></p>
</body>
</html>`;
}