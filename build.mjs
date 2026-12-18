import { readFile, writeFile } from 'node:fs/promises';

const read = (file) => readFile(new URL(file, import.meta.url), 'utf8');
const [template, styles, model, app, example] = await Promise.all([
  read('src/index.template.html'), read('src/styles.css'), read('src/model.mjs'),
  read('src/app.mjs'), read('examples/rehearsal.json'),
]);

const literal = JSON.stringify(JSON.parse(example)).replaceAll('<', '\\u003c');
const script = `const REHEARSAL = ${literal};\n${model}\n${app}`;
if (/<\/script/i.test(script)) throw Error('The bundled script has an HTML closing tag');
const html = template.replace('/*__STYLES__*/', () => styles).replace('/*__APP__*/', () => script);
await writeFile(new URL('shiftbrief.html', import.meta.url), html);
console.log('Built shiftbrief.html: open the file in a modern browser.');
