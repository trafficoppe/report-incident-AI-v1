const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const base = path.resolve(__dirname, '../..');
const fixtures = Object.fromEntries(['index.html','p11.js','script.js','apps-script/P11Extension.gs','apps-script/P11Stats.gs'].map(f=>[f,fs.readFileSync(path.join(base,f),'utf8')]));
require('./f1101-harness.js')(fixtures,assert);
