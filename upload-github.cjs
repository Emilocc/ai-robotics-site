/* ============================================================
   Загрузка сайта на GitHub одним коммитом (без установки git).
   Использование:
     1) удобно:  set GH_TOKEN=ваш_токен  (или $env:GH_TOKEN в PowerShell)
                 node upload-github.cjs <имя-репозитория>
     2) иначе скрипт сам спросит токен в консоли.
   Токен: https://github.com/settings/tokens/new?scopes=repo
   (классический, галочка "repo"). После загрузки его можно отозвать.
   ============================================================ */
'use strict';

const fs = require('fs');
const path = require('path');
const readline = require('readline');

const ROOT = __dirname;
const API = 'https://api.github.com';
const EXCLUDE_DIRS = new Set(['node_modules', '.git', '.vite', '.github']);
const EXCLUDE_FILES = new Set(['.DS_Store', 'Thumbs.db', 'desktop.ini', 'gh-debug.cjs']);
const MAX_FILE = 60 * 1024 * 1024; // 60 МБ — лимит GitHub на файл 100 МБ, с запасом

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------- аргументы ---------- */
const args = process.argv.slice(2);
const repoName = (args[0] || '').trim() || 'ai-robotics-site';
const isPrivate = args.includes('--private');
const commitMessage = 'Лабораторная работа №8: сайт «ИИ в робототехнике» (Vite + Three.js + GSAP + KaTeX)';

/* ---------- токен ---------- */
async function getToken() {
  if (process.env.GH_TOKEN) return process.env.GH_TOKEN.trim();
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => {
    process.stdout.write('Вставьте GitHub Personal Access Token (scope repo): ');
    rl.once('line', (line) => { rl.close(); resolve(line.trim()); });
  });
}

/* ---------- REST-запрос с повторами ---------- */
async function api(token, method, urlPath, body, retry404) {
  let lastErr;
  for (let attempt = 0; attempt < 5; attempt++) {
    const res = await fetch(API + urlPath, {
      method,
      headers: {
        Authorization: 'Bearer ' + token,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'lab-site-uploader',
        'Content-Type': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    const data = text ? JSON.parse(text) : null;
    if (res.ok) return data;
    const retriable = res.status === 429 || res.status >= 500 ||
      (res.status === 403 && String(data && data.message).toLowerCase().includes('secondary')) ||
      // только что записанные объекты могут быть ещё не видны (eventual consistency)
      (retry404 && res.status === 404 && attempt < 4);
    lastErr = new Error(`GitHub API ${res.status}: ${(data && data.message) || 'ошибка'}`);
    lastErr.status = res.status;
    if (retriable && attempt < 4) { await sleep(6000 * (attempt + 1)); continue; }
    throw lastErr;
  }
  throw lastErr;
}

/* ---------- сбор файлов ---------- */
function collectFiles(dir, base, out) {
  for (const name of fs.readdirSync(dir)) {
    if (EXCLUDE_FILES.has(name)) continue;
    const full = path.join(dir, name);
    const rel = path.join(base, name).split(path.sep).join('/');
    const st = fs.statSync(full);
    if (st.isDirectory()) {
      if (EXCLUDE_DIRS.has(name)) continue;
      collectFiles(full, rel, out);
    } else if (st.isFile() && st.size <= MAX_FILE) {
      out.push({ path: rel, full, size: st.size });
    }
  }
  return out;
}

/* ---------- пул параллельности ---------- */
async function pool(items, limit, worker) {
  const results = new Array(items.length);
  let idx = 0;
  async function runner() {
    while (idx < items.length) {
      const i = idx++;
      results[i] = await worker(items[i], i);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, runner));
  return results;
}

/* ---------- main ---------- */
(async () => {
  const token = await getToken();
  if (!token) { console.error('Токен не введён — отмена.'); process.exit(1); }

  const me = await api(token, 'GET', '/user');
  const owner = me.login;
  console.log(`Токен принят. Аккаунт: ${owner}`);

  const repoPath = `/repos/${owner}/${repoName}`;
  let repo = null;
  try { repo = await api(token, 'GET', repoPath); }
  catch (e) { if (e.status !== 404) throw e; }

  if (!repo) {
    console.log(`Репозитория ${owner}/${repoName} нет — создаю...`);
    repo = await api(token, 'POST', '/user/repos', {
      name: repoName,
      description: 'Интерактивный одностраничный сайт «ИИ в робототехнике» — Vite, Three.js, GSAP, KaTeX. КНИТУ-КАИ, 2026',
      private: isPrivate,
      auto_init: false,
    });
    console.log(`Создан: ${repo.html_url}`);
  } else {
    console.log(`Использую существующий: ${repo.html_url}`);
  }

  // --- родительский коммит; пустой репозиторий нужно сначала инициализировать ---
  const readParent = async () => {
    try {
      const ref = await api(token, 'GET', `/repos/${owner}/${repoName}/git/ref/heads/main`);
      return ref.object.sha;
    } catch (e) {
      if (e.status === 404 || e.status === 409) return null; // 409 = репозиторий пуст
      throw e;
    }
  };
  let parentSha = await readParent();
  if (!parentSha) {
    console.log('Пустой репозиторий — создаю стартовый коммит...');
    const seed = Buffer.from('# ai-robotics-site\n\nИнициализация репозитория.\n').toString('base64');
    await api(token, 'PUT', `/repos/${owner}/${repoName}/contents/README.md`, { message: 'init', content: seed });
    parentSha = await readParent();
    if (!parentSha) throw new Error('Не удалось инициализировать пустой репозиторий');
  }

  console.log('Собираю файлы...');
  const files = collectFiles(ROOT, '', []);
  const totalMb = (files.reduce((s, f) => s + f.size, 0) / 1048576).toFixed(1);
  console.log(`Файлов: ${files.length} (суммарно ${totalMb} МБ, node_modules исключён)`);

  console.log('Загружаю blob-ы...');
  const shaByPath = {};
  await pool(files, 6, async (f, i) => {
    const content = fs.readFileSync(f.full).toString('base64');
    const blob = await api(token, 'POST', `/repos/${owner}/${repoName}/git/blobs`, { content, encoding: 'base64' });
    shaByPath[f.path] = blob.sha;
    if ((i + 1) % 15 === 0 || i + 1 === files.length) console.log(`  blob ${i + 1}/${files.length}`);
  });

  const treeEntries = Object.keys(shaByPath).map((p) => ({
    path: p, mode: '100644', type: 'blob', sha: shaByPath[p],
  }));

  console.log('Создаю дерево...');
  const tree = await api(token, 'POST', `/repos/${owner}/${repoName}/git/trees`, { tree: treeEntries }, true);

  console.log('Создаю коммит...');
  const commit = await api(token, 'POST', `/repos/${owner}/${repoName}/git/commits`, {
    message: commitMessage,
    tree: tree.sha,
    parents: [parentSha],
  }, true);

  if (parentSha) {
    await api(token, 'PATCH', `/repos/${owner}/${repoName}/git/refs/heads/main`, { sha: commit.sha, force: false });
    console.log('Ветка main обновлена.');
  } else {
    await api(token, 'POST', `/repos/${owner}/${repoName}/git/refs`, { ref: 'refs/heads/main', sha: commit.sha });
    console.log('Ветка main создана.');
  }

  console.log('');
  console.log('==========================================');
  console.log(`  ГОТОВО! Репозиторий: ${repo.html_url}`);
  console.log(`  Коммит: ${commit.sha.slice(0, 7)} (${files.length} файлов)`);
  console.log('  Сайт онлайн: Settings → Pages → Source:');
  console.log('  «GitHub Actions» → Save. Через минуту будет ссылка');
  console.log(`  https://${owner}.github.io/${repoName}/`);
  console.log('==========================================');
})().catch((e) => {
  console.error('ОШИБКА: ' + e.message);
  process.exit(1);
});
