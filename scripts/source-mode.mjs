import { existsSync, readdirSync } from 'node:fs';
import { isAbsolute, resolve } from 'node:path';

const validSources = new Set(['content', 'fixtures']);

function validateSource(value, suppliedBy) {
  if (value === undefined) return undefined;
  if (value === '') {
    throw new Error(`${suppliedBy} was provided without a value; use "content" or "fixtures"`);
  }
  if (!validSources.has(value)) {
    throw new Error(`${suppliedBy} must be "content" or "fixtures", received "${value}"`);
  }
  return value;
}

function parseSourceArgument(args) {
  let explicitSource;
  let sawSourceArgument = false;
  const forwardedArgs = [];

  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (index === 0 && argument === '--') continue;

    if (argument === '--source') {
      if (sawSourceArgument) throw new Error('Specify --source only once');
      sawSourceArgument = true;
      const value = args[index + 1];
      if (value === undefined || value.startsWith('--')) {
        throw new Error('Missing value for --source; use "content" or "fixtures"');
      }
      explicitSource = value;
      index += 1;
    } else if (argument.startsWith('--source=')) {
      if (sawSourceArgument) throw new Error('Specify --source only once');
      sawSourceArgument = true;
      explicitSource = argument.slice('--source='.length);
    } else {
      forwardedArgs.push(argument);
    }
  }

  return { explicitSource, forwardedArgs };
}

function hasRealPackages(root) {
  const directory = resolve(root, 'content/findings');
  return existsSync(directory) &&
    readdirSync(directory, { withFileTypes: true }).some((entry) =>
      entry.isDirectory() && existsSync(resolve(directory, entry.name, 'index.md')),
    );
}

export function resolveFindingsDirectory(root, source, directory) {
  validateSource(source, 'FINDINGS_SOURCE');
  if (source !== 'content' || directory === undefined) return resolve(root, source, 'findings');
  if (!isAbsolute(directory)) throw new Error('FINDINGS_DIR must be an absolute path to a publication directory');
  return resolve(directory);
}

export function resolveSourceMode({ command, args = [], root, env = process.env }) {
  if (!['dev', 'check', 'build'].includes(command)) {
    throw new Error(`Unsupported site command "${command}"`);
  }

  const { explicitSource, forwardedArgs } = parseSourceArgument(args);
  const requestedSource = explicitSource !== undefined
    ? validateSource(explicitSource, '--source')
    : validateSource(env.FINDINGS_SOURCE, 'FINDINGS_SOURCE');
  const source = requestedSource ?? (command === 'dev' && env.FINDINGS_DIR === undefined && !hasRealPackages(root)
    ? 'fixtures'
    : 'content');

  const directory = source === 'content' && env.FINDINGS_DIR !== undefined
    ? resolveFindingsDirectory(root, source, env.FINDINGS_DIR)
    : undefined;

  return { source, directory, forwardedArgs };
}
