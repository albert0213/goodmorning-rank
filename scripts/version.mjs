// 배포 때만 실행: 파일 주소에 ?v=<커밋> 붙이기 + version.txt (휴대폰이 옛 파일을 캐시로 쓰지 않게)
import { readFileSync, writeFileSync } from 'node:fs';
const v = process.argv[2];
if (!v) throw new Error('usage: node scripts/version.mjs <version>');
const edit = (f, fn) => { const s = readFileSync(f, 'utf8'); const t = fn(s); if (t === s) throw new Error(`nothing changed in ${f}`); writeFileSync(f, t); };
edit('public/index.html', (s) => s.replace(/(href|src)="(style\.css|app\.js)"/g, `$1="$2?v=${v}"`));
edit('public/app.js', (s) => s
  .replace(/from '\.\/([a-z-]+\.js)'/g, `from './$1?v=${v}'`)
  .replace(/import\('\.\/([a-z-]+\.js)'\)/g, `import('./$1?v=${v}')`)
  .replace(/__BUILD__/g, v));
writeFileSync('public/version.txt', v);
console.log('versioned', v);
