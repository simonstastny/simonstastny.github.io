// Run before every commit that changes js/: node tools/stamp.js
// Marks each script in index.html with a mark of its contents, so that a browser never mixes a kept old file with a new one.
const fs = require('fs'), crypto = require('crypto'), page = __dirname + '/../index.html', was = fs.readFileSync(page, 'utf8');
const now = was.replace(/<script src="(js\/[\w-]+\.js)(\?v=\w+)?"/g, (_, f) => `<script src="${f}?v=${crypto.createHash('sha256').update(fs.readFileSync(__dirname + '/../' + f)).digest('hex').slice(0, 8)}"`);
if (process.argv[2] === 'check') { if (now !== was) { console.log('index.html is out of step with js/: run node tools/stamp.js'); process.exit(1); } console.log('ok   index.html is in step with js/'); }
else { fs.writeFileSync(page, now); console.log(now === was ? 'nothing to change' : 'index.html marked'); }
