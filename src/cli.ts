#!/usr/bin/env node

import { Command } from 'commander';
import chalk from 'chalk';
import ora from 'ora';
import inquirer from 'inquirer';
import { scanCommand } from './commands/scan.js';
import { convertCommand } from './commands/convert.js';
import { reportCommand } from './commands/report.js';
import { matrixCommand } from './commands/matrix.js';
import { wizardCommand } from './commands/wizard.js';
import { demoCommand } from './commands/demo.js';
import { validateCommand } from './commands/validate.js';

const program = new Command();

program
  .name('honua-migrate')
  .description('Multi-platform migration tool for converting ArcGIS applications to Honua')
  .version('0.1.0');

program
  .command('scan')
  .description('Scan codebase for ArcGIS API usage')
  .option('-s, --source <type>', 'Source platform (esri-js, esri-dotnet, esri-python, esri-android, esri-ios)')
  .option('-i, --input <path>', 'Input directory to scan')
  .option('-o, --output <path>', 'Output file for scan results')
  .option('-f, --format <type>', 'Output format (json, html, markdown)', 'json')
  .option('--include-dependencies', 'Include dependency analysis')
  .option('--exclude <patterns>', 'Comma-separated glob patterns to exclude')
  .action(scanCommand);

program
  .command('convert')
  .description('Convert ArcGIS code to Honua equivalents')
  .requiredOption('-s, --source <type>', 'Source platform (esri-js, esri-dotnet, esri-python)')
  .requiredOption('-t, --target <type>', 'Target platform (honua-js, honua-dotnet, honua-python)')
  .requiredOption('-i, --input <path>', 'Input directory')
  .requiredOption('-o, --output <path>', 'Output directory')
  .option('--template <name>', 'Project template to use')
  .option('--dry-run', 'Preview changes without writing files')
  .option('--force', 'Overwrite existing files')
  .option('--config <path>', 'Configuration file path')
  .option('--no-backup', 'Skip creating backup of original files')
  .action(convertCommand);

program
  .command('report')
  .description('Generate migration complexity report')
  .option('-s, --source <type>', 'Source platform')
  .option('-i, --input <path>', 'Input scan results or directory')
  .option('-o, --output <path>', 'Output report file')
  .option('-f, --format <type>', 'Report format (html, markdown, json)', 'html')
  .option('--detailed', 'Include detailed analysis')
  .action(reportCommand);

program
  .command('matrix')
  .description('Generate API parity matrix')
  .option('-s, --source <type>', 'Source platform')
  .option('-t, --target <type>', 'Target platform')
  .option('-o, --output <path>', 'Output matrix file')
  .option('-f, --format <type>', 'Matrix format (json, csv, html)', 'html')
  .action(matrixCommand);

program
  .command('wizard')
  .description('Interactive migration wizard')
  .action(wizardCommand);

program
  .command('demo')
  .description('Run migration demonstration')
  .option('-s, --source <type>', 'Source platform')
  .option('-t, --target <type>', 'Target platform')
  .option('--sample <name>', 'Demo sample to run')
  .option('--list', 'List available demo samples')
  .action(demoCommand);

program
  .command('validate')
  .description('Validate migrated code')
  .option('-i, --input <path>', 'Directory to validate')
  .option('-s, --source-config <path>', 'Original source configuration')
  .option('--strict', 'Strict validation mode')
  .action(validateCommand);

// Global error handler
process.on('unhandledRejection', (reason, promise) => {
  console.error(chalk.red('Unhandled Rejection at:'), promise, chalk.red('reason:'), reason);
  process.exit(1);
});

process.on('uncaughtException', (error) => {
  console.error(chalk.red('Uncaught Exception:'), error);
  process.exit(1);
});

// Parse command line arguments
program.parse();

// Show help if no command provided
if (!process.argv.slice(2).length) {
  program.outputHelp();
}