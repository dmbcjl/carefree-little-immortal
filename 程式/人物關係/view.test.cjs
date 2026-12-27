const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const read = name => readFileSync(join(__dirname, name), 'utf8');
const source = read('view.js');
const view = new Function('dv', source);
const person = (name, gender, kith = []) => ({ file: { name, path: `人物/${name}.md`, link: name }, gender, kith });
const ref = name => `[[人物/${name}]]`;
const kin = fields => ({ person: ref('乙'), relation: 'kin', ...fields });

function render(current, ...others) {
  const pages = [current, ...others];
  const page = path => pages.find(p => p.file.path === path);
  const rows = [], warnings = [];
  view({
    current: () => current, pages: () => pages, page, isArray: Array.isArray,
    app: { metadataCache: { getFirstLinkpathDest: path => page(`${path}.md`) && { path: `${path}.md`, extension: 'md' } } },
    header() {}, table: (_, data) => rows.push(...data),
    container: { createEl: (_, { text }) => warnings.push(text) },
  });
  return { rows, warnings };
}

const pair = (entry, gender = '男') => {
  const a = person('甲', gender, [entry]), b = person('乙', '女');
  return [render(a, b), render(b, a)];
};

test('只輸出表格，保留親屬排序和已故標記', () => {
  const a = person('甲', '男', [kin({ path: ['daughter'] }), kin({ person: ref('丙'), path: ['father'] })]);
  const b = person('乙', '女'), c = person('丙', '男');
  b.deceased = c.歿 = true;
  assert.deepEqual(render(a, b, c).rows, [['丙', '父親（已故）'], ['乙', '女兒（已故）']]);
  c.deceased = false;
  assert.equal(render(a, b, c).rows[0][1], '父親');
  assert.doesNotMatch(source, /\[!kith\|/);
});

test('孫輩四條路徑的雙向稱謂', () => {
  for (const child of ['son', 'daughter']) for (const grandchild of ['son', 'daughter']) {
    const prefix = child === 'son' ? '' : '外';
    for (const [gender, ancestor] of [['男', '祖父'], ['女', '祖母'], [undefined, '祖父母']]) {
      const [forward, reverse] = pair(kin({ path: [child, grandchild] }), gender ?? '');
      assert.equal(forward.rows[0][1], prefix + (grandchild === 'daughter' ? '孫女' : prefix ? '孫' : '孫子'));
      assert.equal(reverse.rows[0][1], prefix + ancestor);
    }
  }
});

test('無反向對照時提示原路徑；手填反向稱謂優先', () => {
  const path = ['son', 'son', 'son'];
  const reverse = pair(kin({ path }))[1];
  assert.equal(reverse.rows[0][1], '親屬');
  assert.match(reverse.warnings.join(), /son\/son\/son/);
  assert.deepEqual(pair(kin({ path, reverse_note: '曾祖父' }))[1], { rows: [['甲', '曾祖父']], warnings: [] });
  assert.equal(pair(kin({}))[0].rows[0][1], '親屬');
});

test('拒絕缺欄、衝突、無效路徑與錯誤類型，不產生反向關係', () => {
  for (const [entry, field] of [
    [{ person: ref('乙'), role: 'child' }, 'relation'], [kin({ person: null }), 'person'],
    [kin({ path: ['father'], kinship: 'cousin' }), 'kinship'], [kin({ path: 'father' }), 'path'],
    [kin({ path: [] }), 'path'], [kin({ path: ['oops'] }), 'path'], [kin({ kinship: 'oops' }), 'kinship'],
    [kin({ relation: 'oops', role: 'child' }), 'relation'], [kin({ relation: 'discipleship', role: 'parent' }), 'role'],
  ]) for (const { rows, warnings } of pair(entry)) {
    assert.deepEqual(rows, []);
    assert.ok(warnings.some(w => w.includes(field)), field);
  }
});

test('舊版配偶不降級為情人，前任與手填註記雙向獨立', () => {
  const spouse = (kind, fields) => ({ person: ref('乙'), relation: 'spouse', kind, ...fields });
  const wife = person('甲', '女', [spouse('husband', { status: 'current' })]);
  assert.deepEqual(render(wife, person('乙', '男')).rows, [['乙', '丈夫']]);
  for (const [kind, label, inverse] of [['wife', '妻子', '丈夫'], ['concubine', '小妾', '相公'], ['consort', '小妾', '相公'], ['other', '配偶', '配偶']]) {
    const [forward, reverse] = pair(spouse(kind, { status: 'current' }));
    assert.equal(forward.rows[0][1], label);
    assert.equal(reverse.rows[0][1], inverse);
    assert.equal(forward.warnings.length, ['consort', 'other'].includes(kind) ? 1 : 0);
  }
  assert.deepEqual(pair(spouse('wife', { status: 'former' })).map(r => r.rows[0][1]), ['前妻', '前夫']);
  assert.deepEqual(pair(spouse('other', { note: '原配', reverse_note: '夫君' })).map(r => r.rows[0][1]), ['原配', '夫君']);
});

test('同一位同門分屬不同師門，排行各自計算', () => {
  const master = (name, rank) => ({ person: ref(name), relation: 'discipleship', role: 'master', rank });
  const a = person('甲', '女', [master('丙', 2), master('丁', 1)]);
  const b = person('乙', '男', [master('丙', 1), master('丁', 2)]);
  const c = person('丙'), d = person('丁');
  const { rows } = render(a, b, c, d);
  assert.deepEqual(rows.filter(r => r[0] === '乙').sort(), [['乙', '大師兄', '丙'], ['乙', '小師弟', '丁']]);
  assert.equal(rows.length, 4);
  a.kith.reverse();
  assert.deepEqual(render(a, d, c, b).rows, rows);
  assert.deepEqual(render(c, a, b, d).rows, [['乙', '大弟子'], ['甲', '小弟子']]);
});

test('親屬大類反向保留分支，直接關係不用泛稱覆蓋', () => {
  for (const [kind, branch, expected] of [
    ['cousin', 'maternal_aunt', '姨表兄弟'], ['cousin', 'maternal_uncle', '舅表兄弟'],
    ['cousin', 'paternal_aunt', '姑表兄弟'], ['cousin', 'paternal_uncle', '堂兄弟'],
    ['grandparent', undefined, '孫子／外孫'], ['grandchild', undefined, '祖父／外祖父'],
    ['parent_in_law', undefined, '姻親子女'], ['child_in_law', undefined, '姻親長輩'],
  ]) assert.equal(pair(kin({ kinship: kind, branch }))[1].rows[0][1], expected);
  assert.equal(pair(kin({ kinship: 'child' }))[0].rows[0][1], '女兒');
  assert.equal(pair(kin({ kinship: 'cousin', branch: 'maternal_aunt' }), '')[1].rows[0][1], '姨表兄弟姊妹');
});

// 使用實際的 QuickAdd 腳本與事件處理器，僅替換宿主對話框和磁碟寫入。
async function quickAdd(role, clicks = []) {
  const fm = {}, buttons = new Map(), mod = {};
  const element = () => ({ style: {}, setAttribute() {}, append() {}, appendChild() {}, replaceChildren() {},
    remove() {}, focus() {}, querySelector() {}, addEventListener(event, fn) { if (event === 'click') buttons.set(this.textContent, fn); } });
  const document = { createElement: element, addEventListener() {}, removeEventListener() {}, body: {
    appendChild() {
      if (buttons.has('確定')) { buttons.get('確定')(); buttons.clear(); return; }
      for (const label of [...clicks, '完成']) { assert.ok(buttons.has(label), label); buttons.get(label)(); }
    },
  } };
  new Function('module', 'document', 'Notice', read('../增添關係.md').split('```js')[1].split('```')[0])(mod, document, class {});
  const app = { workspace: { getActiveFile: () => ({ path: '人物/甲.md', extension: 'md' }) },
    vault: { getMarkdownFiles: () => [{ path: '人物/乙.md', basename: '乙' }] }, metadataCache: { getFileCache() {} },
    fileManager: { processFrontMatter: (_, write) => write(fm) } };
  let inputs;
  await mod.exports({ app, quickAddApi: {
    suggester: (_, items) => items.find(i => i.value === role) ?? items[0],
    requestInputs(fields) { inputs = fields.map(f => f.id); return role === 'learning' ? { note: '  請教陣法 ' } : {}; },
  } });
  return { fm, inputs };
}

test('請益只詢問 note，寫入後只在本人頁顯示', async () => {
  const { fm, inputs } = await quickAdd('learning');
  assert.deepEqual(inputs, ['note']);
  assert.deepEqual(fm, { learning: [{ person: ref('乙'), note: '請教陣法' }] });
  const a = { ...person('甲'), ...fm }, b = person('乙');
  assert.deepEqual(render(a, b).rows, [['乙', '請教陣法']]);
  assert.deepEqual(render(b, a).rows, []);
});

test('從 QuickAdd 姻親按鈕到雙向表格', async () => {
  for (const [clicks, path, forward, reverse] of [
    [['父', '兄', '妻'], ['father', 'elder_brother', 'wife'], '伯母', '侄子'],
    [['母', '弟', '妻'], ['mother', 'younger_brother', 'wife'], '舅母', '外甥'],
    [['女', '夫'], ['daughter', 'husband'], '女婿', '岳父'],
    [['妻'], ['wife'], '妻子', '丈夫'],
  ]) {
    const { fm } = await quickAdd('relative', clicks);
    assert.deepEqual(fm.kith, [kin({ path })]);
    assert.deepEqual(pair(fm.kith[0]).map(r => r.rows[0][1]), [forward, reverse]);
  }
});
