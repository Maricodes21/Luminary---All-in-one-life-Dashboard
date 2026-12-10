const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

process.env.TZ = 'Africa/Johannesburg';

require.extensions['.ts'] = function loadTs(module, filename) {
  const source = fs.readFileSync(filename, 'utf8');
  const output = ts.transpileModule(source, {
    compilerOptions: {
      esModuleInterop: true,
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      strict: true,
    },
    fileName: filename,
  });
  module._compile(output.outputText, filename);
};

// Metro turns bundled image imports into numeric asset IDs. Node tests only
// need the file to resolve so missing recipe images still fail immediately.
for (const extension of ['.jpg', '.png']) {
  require.extensions[extension] = function loadImage(module) {
    module.exports = 1;
  };
}

const testDirectory = path.resolve(__dirname, '../lib/meals');
for (const filename of fs.readdirSync(testDirectory).filter((name) => name.endsWith('.test.ts')).sort()) {
  require(path.join(testDirectory, filename));
}
