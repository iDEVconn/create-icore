#!/usr/bin/env node
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import kleur from 'kleur';
import * as p from '@clack/prompts';
import { collectOptions } from './lib/prompts.js';
import { scaffold } from './lib/scaffold.js';
import { pmRun } from './lib/options.js';
import { authEmailNotice } from './lib/auth-email-notice.js';
import { runMigrateCli } from './migrate/migrate-cli.js';
import { runDoctorCli } from './doctor/doctor-cli.js';

const [nodeMajor] = process.versions.node.split('.').map(Number);
if (nodeMajor < 22) {
  process.stderr.write(
    `Error: iCore requires Node.js >= 22. You are running ${process.versions.node}.\n` +
      `Upgrade: https://nodejs.org\n`,
  );
  process.exit(1);
}

const here = dirname(fileURLToPath(import.meta.url));
const templatesDir = resolve(here, '..', 'templates');

async function main() {
  if (process.argv[2] === 'migrate') {
    await runMigrateCli(process.argv.slice(3));
    return;
  }

  if (process.argv[2] === 'doctor') {
    process.exitCode = await runDoctorCli(process.argv.slice(3));
    return;
  }

  if (!existsSync(templatesDir)) {
    p.log.error(`Templates directory missing: ${templatesDir}`);
    process.exit(1);
  }

  const opts = await collectOptions({
    argv: process.argv.slice(2),
    cwd: process.cwd(),
    // clack cannot prompt without a terminal: it would wait on a closed stdin and exit 0.
    nonInteractive: !process.stdin.isTTY,
  });

  if (existsSync(opts.targetDir)) {
    p.log.error(`Target directory already exists: ${opts.targetDir}`);
    process.exit(1);
  }

  const spinner = p.spinner();
  spinner.start('Scaffolding project');
  const { installOk } = await scaffold(opts, templatesDir);

  if (opts.install && !installOk) {
    spinner.stop('Project scaffolded — dependency install failed');
    p.log.warn(
      `${opts.packageManager} install exited with an error — see the log above for the reason.`,
    );
    p.log.info(`Fix it and install manually:`);
    p.log.info(`  cd ${opts.projectName}`);
    p.log.info(`  ${opts.packageManager} install`);
    return;
  }

  spinner.stop('Project scaffolded');

  p.outro(kleur.green('Done.'));
  p.log.info(`Next:`);
  p.log.info(`  cd ${opts.projectName}`);
  if (!opts.install) p.log.info(`  ${opts.packageManager} install`);
  const services = opts.ui === 'none' ? ['gateway'] : ['gateway', 'client'];
  if (opts.authProvider !== 'none') services.splice(1, 0, 'auth MS');
  if (opts.upload !== 'none')
    services.splice(opts.ui === 'none' ? services.length : -1, 0, 'upload MS');
  p.log.info(`  ${pmRun(opts.packageManager, 'dev')}      # ${services.join(' + ')}`);
  p.log.info(
    opts.ui === 'none' ? `  open http://localhost:3001/api/docs` : `  open http://localhost:4200`,
  );
  if (opts.authProvider !== 'none') {
    p.log.info(`  edit apps/microservices/auth/.env to plug in real ${opts.authProvider} creds`);
  }
  const emailNotice = authEmailNotice(opts.authProvider);
  if (emailNotice.length > 0) {
    p.log.warn('One-time provider setup:');
    for (const line of emailNotice) p.log.info(line);
  }
}

main().catch((err) => {
  p.log.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
