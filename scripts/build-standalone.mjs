import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist-standalone');
const outPath = path.join(rootDir, 'RoadCraft-TTC-Studio.html');

const indexHtml = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
const jsFiles = fs.readdirSync(distDir).filter((f) => f.endsWith('.js'));
const cssFiles = fs.readdirSync(distDir).filter((f) => f.endsWith('.css'));

if (jsFiles.length !== 1) {
  throw new Error(`Expected 1 JS bundle in dist-standalone, found ${jsFiles.length}: ${jsFiles.join(', ')}`);
}

const cssContent = cssFiles
  .map((f) => fs.readFileSync(path.join(distDir, f), 'utf8'))
  .join('\n')
  .replace(/<\/style/gi, '<\\/style');

// Escape </script so embedded strings inside libraries (e.g., DOMPurify/html2canvas) cannot close the tag.
const jsContent = fs
  .readFileSync(path.join(distDir, jsFiles[0]), 'utf8')
  .replace(/<\/script/gi, '<\\/script');

let standaloneHtml = indexHtml.replace(
  /<script\s+type="module"\s+src="\/src\/main\.tsx"><\/script>/,
  () => `<script>\n${jsContent}\n</script>`,
);

if (cssContent) {
  standaloneHtml = standaloneHtml.replace(
    '</head>',
    () => `  <style>\n${cssContent}\n  </style>\n  </head>`,
  );
}

fs.writeFileSync(outPath, standaloneHtml, 'utf8');
fs.rmSync(distDir, { recursive: true, force: true });

const sizeKb = (Buffer.byteLength(standaloneHtml, 'utf8') / 1024).toFixed(1);
console.log(`Built standalone offline HTML: ${path.basename(outPath)} (${sizeKb} kB)`);
