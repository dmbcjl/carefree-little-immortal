const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");

const source = readFileSync(join(__dirname, "view.js"), "utf8");
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
const view = new AsyncFunction("dv", "input", "require", source);

const person = (name, affiliation = [], kith = []) => ({
  title: name,
  affiliation,
  kith,
  file: {
    name,
    path: `人物/${name}.md`,
    folder: "人物",
    extension: "md",
    link: name,
  },
});

const group = (folder, name) => ({
  title: name,
  file: { name, path: `${folder}/${name}.md`, folder, extension: "md", link: name },
});

const link = path => `[[${path}]]`;

async function render(current, pages, input) {
  const rows = [];
  const markdown = [];
  const warnings = [];
  const pageByPath = new Map(pages.map(page => [page.file.path, page]));
  const getPage = path => pageByPath.get(path);
  const resolveFile = (path, ownerPath) => {
    const normalized = path.endsWith(".md") ? path : `${path}.md`;
    const page = getPage(normalized);
    return page?.file;
  };
  const dv = {
    current: () => current,
    pages: () => pages.filter(page => page.file.path.startsWith("人物/")),
    isArray: Array.isArray,
    app: { metadataCache: { getFirstLinkpathDest: resolveFile } },
    container: {},
    component: {},
    el: (tag, text) => markdown.push(`${tag}:${text}`),
    paragraph: text => warnings.push(text),
    table: (headers, data) => rows.push({ headers, data }),
  };
  const fakeRequire = name => {
    assert.equal(name, "obsidian");
    throw new Error(`unexpected require(${name})`);
  };
  await view(dv, input, fakeRequire);
  return { rows, markdown, warnings };
}

test("同一視圖依 input.folder 套用門派／組織特徵", async () => {
  const currentSect = group("門派", "玄教");
  const currentOrg = group("組織", "天道閣");
  const pages = [
    currentSect,
    currentOrg,
    person("乙", [{ name: link("門派/玄教"), type: "sect", generation: 2 }]),
    person("甲", [{ name: link("門派/玄教"), type: "sect", generation: 3, rank: 2 }]),
    person("戊", [{ name: link("門派/玄教"), type: "sect", generation: 2, rank: 1 }]),
    person("己", [{ name: link("門派/玄教"), type: "sect", generation: 2, rank: 2 }]),
    person("丙", [{ name: link("組織/天道閣"), type: "organization", role: "誅魔大帥" }]),
    person("丁", [{ name: link("門派/玄教"), type: "secc" }]),
  ];

  const sect = await render(currentSect, pages, { folder: "門派" });
  assert.equal(sect.markdown.length, 1);
  const sectText = decodeURIComponent(sect.markdown[0]);
  assert.match(sectText, /人物\/乙\.md/);
  assert.match(sectText, /人物\/甲\.md/);
  assert.doesNotMatch(sectText, /人物\/丙\.md/);
  assert.match(sect.warnings.join("\n"), /不支援的 affiliation/);
  assert.ok(sectText.indexOf("人物/戊.md") < sectText.indexOf("人物/己.md"));
  assert.ok(sectText.indexOf("人物/己.md") < sectText.indexOf("人物/乙.md"));
  assert.ok(sectText.indexOf("人物/乙.md") < sectText.indexOf("人物/甲.md"));

  const organization = await render(currentOrg, pages, { folder: "組織" });
  const organizationText = decodeURIComponent(organization.markdown[0]);
  assert.match(organizationText, /人物\/丙\.md/);
  assert.doesNotMatch(organizationText, /人物\/乙\.md/);
});

test("未傳入 folder 時按目前筆記目錄識別配置", async () => {
  const current = group("組織", "天道閣");
  const pages = [current, person("甲", [{ name: link("組織/天道閣"), type: "organization" }])];
  const result = await render(current, pages);
  assert.match(decodeURIComponent(result.markdown[0]), /人物\/甲\.md/);
});

test("多位師父按 rank 和路徑穩定選擇第一位可連接師父", async () => {
  const current = group("門派", "玄教");
  const pages = [
    current,
    person("甲", [{ name: link("門派/玄教"), type: "sect" }]),
    person("乙", [{ name: link("門派/玄教"), type: "sect" }]),
    person("弟", [{ name: link("門派/玄教"), type: "sect" }], [
      { person: link("人物/乙"), relation: "discipleship", role: "master", rank: 2 },
      { person: link("人物/甲"), relation: "discipleship", role: "master", rank: 1 },
    ]),
  ];
  const result = await render(current, pages, { folder: "門派" });
  const lines = decodeURIComponent(result.markdown[0]).split("\n");
  const master = lines.findIndex(line => /人物\/甲\.md/.test(line));
  const disciple = lines.find(line => /人物\/弟\.md/.test(line));
  assert.ok(master >= 0);
  assert.match(disciple, /^  - /);
  assert.ok(lines.indexOf(disciple) > master);
  assert.doesNotMatch(result.warnings.join("\n"), /無效|循環/);
});

test("former 不列入現任人物", async () => {
  const current = group("組織", "天道閣");
  const pages = [
    current,
    person("現任", [{ name: link("組織/天道閣"), type: "organization" }]),
    person("前任", [{ name: link("組織/天道閣"), type: "organization", status: "former" }]),
  ];
  const result = await render(current, pages, { folder: "組織" });
  const text = decodeURIComponent(result.markdown[0]);
  assert.match(text, /人物\/現任\.md/);
  assert.doesNotMatch(text, /人物\/前任\.md/);
});

test("同一人物合併多個 role 和 alias", async () => {
  const current = group("組織", "天道閣");
  const pages = [
    current,
    person("甲", [
      { name: link("組織/天道閣"), type: "organization", role: ["護法", "長老"], alias: "玄甲" },
      { name: link("組織/天道閣"), type: "organization", role: "長老", alias: "甲真人" },
    ]),
  ];
  const result = await render(current, pages, { folder: "組織" });
  const text = decodeURIComponent(result.markdown[0]);
  assert.equal((text.match(/人物\/甲\.md/g) ?? []).length, 1);
  assert.match(text, /長老、護法/);
  assert.match(text, /玄甲、甲真人/);
});

test("師徒循環關係會提示並略過形成循環的連線", async () => {
  const current = group("門派", "玄教");
  const pages = [
    current,
    person("甲", [{ name: link("門派/玄教"), type: "sect" }], [
      { person: link("人物/乙"), relation: "discipleship", role: "master" },
    ]),
    person("乙", [{ name: link("門派/玄教"), type: "sect" }], [
      { person: link("人物/甲"), relation: "discipleship", role: "master" },
    ]),
  ];
  const result = await render(current, pages, { folder: "門派" });
  const text = decodeURIComponent(result.markdown[0]);
  assert.match(text, /人物\/甲\.md/);
  assert.match(text, /人物\/乙\.md/);
  assert.match(result.warnings.join("\n"), /形成循環/);
});
