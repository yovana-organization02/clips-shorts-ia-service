'use strict';

// Copia los archivos no-TS necesarios en runtime (contrato OpenAPI) a dist/.
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const assets = ['interfaces/docs/swagger.yaml'];

for (const asset of assets) {
  const target = path.join(root, 'dist', asset);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(path.join(root, 'src', asset), target);
}
