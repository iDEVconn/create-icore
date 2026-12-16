import 'reflect-metadata'; // Nest 12 no longer loads it itself
import { Logger } from '@nestjs/common';
import { DEFAULT_PORT, formatMonolithBanner, startMonolith } from './start';

startMonolith()
  .then(() => {
    const port = Number(process.env['API_PORT'] ?? DEFAULT_PORT);
    new Logger('Monolith-Bootstrap').log(formatMonolithBanner(port));
  })
  .catch((err) => {
    new Logger('Monolith-Bootstrap').error(
      'Monolith bootstrap failed',
      err instanceof Error ? err.stack : err,
    );
    process.exit(1);
  });
