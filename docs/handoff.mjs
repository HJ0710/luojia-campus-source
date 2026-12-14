// Local handoff summary. Read tracked files and Git metadata without fetching or building.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createReadStream, existsSync, readFileSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const site = resolve(root, '../sites/luojia-campus');
const file = name => join(root, name);
const git = (cwd, ...args) => execFileSync('git', ['--no-optional-locks', ...args], {
  cwd, encoding: 'utf8', windowsHide: true,
}).trimEnd();

console.log('源码目录', root);
if (existsSync(file('.git'))) {
  console.log(git(root, 'status', '--short', '--branch'));
  console.log(git(root, 'log', '-3', '--oneline', '--decorate'));
} else {
  console.log('当前目录没有 Git 元数据，无法确认提交。');
}
if (existsSync(join(site, '.git'))) {
  console.log('独立部署目录的本地提交', git(site, 'log', '-1', '--oneline'));
}
console.log('以上仅查询本机，未同步远端。');
console.log('开发依赖', existsSync(file('node_modules/vite/package.json')) ? '已找到 Vite' : '未找到 Vite');
console.log('网站预览', existsSync(file('dist/index.html')) ? '有本地构建' : '尚无本地构建');

const manifest = file('DELIVERY-SHA256.txt');
const title = '珞珈漫游·校园版3.0';
const names = ['.html', '-网站.zip', '-源码.zip'].map(suffix => title + suffix);
if (!existsSync(manifest)) {
  console.log('本地缺少交付清单，跳过文件校验。新克隆通常没有交付物。');
} else {
  const lines = readFileSync(manifest, 'utf8').trimEnd().split(/\r?\n/);
  if (lines.length !== names.length) {
    console.error('交付项数量变化，请复核清单和脚本内的版本。');
    process.exitCode = 1;
  }
  for (const name of names) {
    const line = lines.find(value => value.slice(64) === '  ' + name);
    if (!line || !existsSync(file(name))) {
      console.error('文件或清单项缺失', name);
      process.exitCode = 1;
      continue;
    }
    const hash = createHash('sha256');
    for await (const block of createReadStream(file(name))) hash.update(block);
    const matches = hash.digest('hex') === line.slice(0, 64);
    console.log(matches ? 'SHA-256 一致' : 'SHA-256 不符', name);
    if (!matches) process.exitCode = 1;
  }
  console.log('校验范围为本地文件与交付清单。当前源码与交付版可能存在差异。');
}
