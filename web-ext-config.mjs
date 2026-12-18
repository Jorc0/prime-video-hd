// Files that stay out of the extension package (web-ext build / lint).
export default {
  ignoreFiles: [
    'web-ext-config.mjs',
    'test',
    'herramientas',
    'docs',
    '.github',
    '*.md',
  ],
  build: { overwriteDest: true },
};
