import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: {
    index: 'src/index.ts',
  },
  clean: true,
  dts: false,
  fixedExtension: false,
  format: 'esm',
  hash: false,
  outDir: 'dist',
  platform: 'node',
  target: 'node20',
});
