import { fileURLToPath } from 'node:url';
import { pages, render, isTemplate, toPosix } from './scripts/render.mjs';
import { cpSync, readdirSync, statSync } from 'node:fs';
// isTemplate 只認 .html，模板資料夾本身不會被排除；整個資料夾都是模板時也跳過，免得 dist 留下空資料夾
const onlyTemplates = (dir) =>
  statSync(dir).isDirectory() &&
  readdirSync(dir, { recursive: true }).every((name) => {
    const path = dir + '/' + name;
    return (
      isTemplate(path) ||
      path.endsWith('.DS_Store') ||
      statSync(path).isDirectory()
    );
  });
export default {
  resolve: {
    alias: [
      {
        find: /^three$/,
        replacement: fileURLToPath(
          new URL('./vendors/three/three.module.min.js', import.meta.url),
        ),
      },
      {
        find: 'three/addons',
        replacement: fileURLToPath(
          new URL('./vendors/three/addons', import.meta.url),
        ),
      },
    ],
  },
  envDir: false,
  publicDir: false,
  appType: 'mpa',
  build: {
    rollupOptions: {
      input: 'scripts/render.mjs',
      external: ['node:fs', 'node:vm'],
    },
  },
  plugins: [
    {
      name: 'static-pages',
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          const path = req.url.split('?')[0].slice(1) || 'index.html';
          if (!pages.includes(path)) return next();
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.end(render(path));
        });
      },
      generateBundle(_, bundle) {
        for (const key in bundle) delete bundle[key];
        for (const fileName of pages)
          this.emitFile({ type: 'asset', fileName, source: render(fileName) });
      },
      writeBundle(options) {
        for (const dir of ['assets', 'src', 'vendors', 'favicon.ico'])
          cpSync(dir, options.dir + '/' + dir, {
            recursive: true,
            filter: (path) =>
              !path.endsWith('.DS_Store') &&
              !isTemplate(path) &&
              !onlyTemplates(path) &&
              !/member\/colleen-portrait\.(avif|png)$/.test(toPosix(path)),
          });
      },
    },
  ],
};
