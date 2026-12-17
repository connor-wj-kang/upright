import { Generator, getConfig } from '@tanstack/router-generator';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');

const run = async (): Promise<void> => {
  const config = getConfig(
    {
      autoCodeSplitting: true,
      target: 'react',
    },
    root,
  );
  const generator = new Generator({
    config,
    root,
  });

  await generator.run();
};

await run();
