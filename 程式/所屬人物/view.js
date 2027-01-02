const currentPath = dv.current()?.file?.path;
const viewInput = typeof input === "object" && input ? input : {};
const requestedFolder = typeof viewInput.folder === "string"
  ? viewInput.folder.replace(/\/$/, "")
  : currentPath?.split("/")[0];

const configs = {
  門派: {
    folder: "門派",
    type: "sect",
    label: "門派",
    sortFields: ["generation", "rank"],
    empty: "尚無明確歸入本門派的人物。請填寫人物的 affiliation（type: sect）。",
  },
  組織: {
    folder: "組織",
    type: "organization",
    label: "組織",
    sortFields: [],
    empty: "尚無明確歸入本組織的人物。請填寫人物的 affiliation（type: organization）。",
  },
};

const config = configs[requestedFolder];
if (!config) {
  dv.paragraph(`無法識別所属目錄「${requestedFolder || ""}」，可傳入 folder: 門派 或 組織。`);
  return;
}
if (!currentPath?.startsWith(`${config.folder}/`)) {
  dv.paragraph(`當前筆記不在「${config.folder}」目錄，未渲染${config.label}人物。`);
  return;
}

const plain = value =>
  typeof value === "string" || typeof value === "number"
    ? String(value).replace(/\s+/g, " ").trim()
    : "";

const escape = value =>
  plain(value).replace(/[\\`*_[\]<>|!$~#{}()+.=-]/g, "\\$&");

const warnings = new Set();
const collator = new Intl.Collator("zh-Hant", {
  numeric: true,
  sensitivity: "base",
});
const compare = (a, b) => collator.compare(plain(a), plain(b));
const root = { level: 2, members: new Map(), children: new Map() };

// 只用「構成」下的標題建樹，保留筆記順序，不把說明文字當成單位。
if (config.type === "organization") {
  const file = dv.app.vault.getAbstractFileByPath(currentPath);
  const headings = dv.app.metadataCache.getFileCache(file)?.headings ?? [];
  const start = headings.findIndex(h => h.level === 2 && h.heading.trim() === "構成");
  const stack = [root];
  for (const { level, heading } of start < 0 ? [] : headings.slice(start + 1)) {
    if (level <= 2) break;
    while (stack.at(-1).level >= level) stack.pop();
    const { children } = stack.at(-1);
    const unit = plain(heading);
    if (!children.has(unit)) {
      children.set(unit, { level, members: new Map(), children: new Map() });
    }
    stack.push(children.get(unit));
  }
}

function resolve(reference, ownerPath, folder) {
  let linkpath = reference?.path;

  if (typeof reference === "string") {
    const text = reference.trim();
    const wiki = text.match(/^\[\[([^\]|]+)(?:\|[^\]]*)?\]\]$/);
    const markdown = text.match(/^\[[^\]]*\]\(<?([^>]*?)>?\)$/);

    try {
      linkpath = wiki
        ? wiki[1]
        : markdown
          ? decodeURIComponent(markdown[1])
          : text;
    } catch {
      return undefined;
    }
  }

  if (
    typeof linkpath !== "string" ||
    !linkpath ||
    /^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(linkpath)
  ) {
    return undefined;
  }

  const file = dv.app.metadataCache.getFirstLinkpathDest(
    linkpath.split("#")[0],
    ownerPath
  );
  const prefix = `${folder}/`;
  return file?.extension === "md" && file.path.startsWith(prefix)
    ? file.path
    : undefined;
}

function makeLink(page, alias) {
  const target = page.file.path
    .split("/")
    .map(encodeURIComponent)
    .join("/")
    .replace(/[()]/g, character =>
      `%${character.charCodeAt(0).toString(16)}`
    );
  const display = plain(alias) || plain(page.title) || page.file.name;
  return `[${escape(display)}](<${target}>)`;
}

function getEntries(page) {
  let value = page.affiliation;
  if (value == null || value === "") return [];

  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      warnings.add(`${page.file.path}：affiliation 不是有效的 JSON。`);
      return [];
    }
  }

  if (!dv.isArray(value)) {
    warnings.add(`${page.file.path}：affiliation 必須是物件清單。`);
    return [];
  }

  return Array.from(value).filter((entry, index) => {
    const location = `${page.file.path}：affiliation 第 ${index + 1} 筆`;
    if (!entry || typeof entry !== "object" || dv.isArray(entry)) {
      warnings.add(`${location} 必須是物件。`);
      return false;
    }
    if (entry.type !== config.type) {
      if (!["sect", "organization"].includes(entry.type)) {
        warnings.add(`${location}：不支援的 affiliation.type「${plain(entry.type)}」。`);
      }
      return false;
    }
    return true;
  });
}

function validateEntry(page, entry) {
  if (entry.status != null && typeof entry.status !== "string") {
    warnings.add(`${page.file.path}：affiliation.status 須為字串。`);
    return undefined;
  }

  const status = plain(entry.status);
  if (status === "former") return undefined;
  if (status && status !== "current") {
    warnings.add(`${page.file.path}：affiliation.status 僅允許 current 或 former。`);
    return undefined;
  }

  const target = resolve(entry.name, page.file.path, config.folder);
  if (!target) {
    warnings.add(`${page.file.path}：affiliation.name 須指向存在的${config.label}筆記。`);
    return undefined;
  }
  if (target !== currentPath) return undefined;

  if (entry.alias != null && typeof entry.alias !== "string") {
    warnings.add(`${page.file.path}：affiliation.alias 須為字串。`);
    return undefined;
  }

  if (
    entry.role != null &&
    typeof entry.role !== "string" &&
    (!dv.isArray(entry.role) || Array.from(entry.role).some(role => typeof role !== "string"))
  ) {
    warnings.add(`${page.file.path}：affiliation.role 須為文字或文字清單。`);
    return undefined;
  }

  let node = root;
  if (config.type === "organization" && entry.units != null) {
    if (!dv.isArray(entry.units) || Array.from(entry.units).some(unit => typeof unit !== "string" || !plain(unit))) {
      warnings.add(`${page.file.path}：affiliation.units 須為非空白文字組成的清單。`);
      return undefined;
    }
    for (const unit of entry.units) {
      node = node.children.get(plain(unit));
      if (!node) {
        warnings.add(`${page.file.path}：組織「構成」中找不到所屬路徑「${Array.from(entry.units).join(" → ")}」。`);
        return undefined;
      }
    }
  }

  const record = {
    page,
    node,
    alias: plain(entry.alias),
    roles: (dv.isArray(entry.role) ? Array.from(entry.role) : [entry.role])
      .filter(role => typeof role === "string")
      .map(plain)
      .filter(Boolean),
  };

  for (const key of config.sortFields) {
    if (entry[key] != null && (!Number.isSafeInteger(entry[key]) || entry[key] < 1)) {
      warnings.add(`${page.file.path}：affiliation.${key} 須為正整數。`);
    }
    record[key] = Number.isSafeInteger(entry[key]) && entry[key] > 0
      ? entry[key]
      : undefined;
  }
  return record;
}

function addMember(record) {
  const { page, alias, roles, node } = record;
  const path = page.file.path;
  if (!node.members.has(path)) {
    const member = { page, aliases: new Set(), roles: new Set() };
    for (const key of config.sortFields) member[key] = record[key];
    node.members.set(path, member);
  }

  const member = node.members.get(path);
  for (const key of config.sortFields) {
    if (record[key] == null) continue;
    if (member[key] != null && member[key] !== record[key]) {
      warnings.add(`${path}：同一人物的 ${key} 資料不一致。`);
    } else {
      member[key] = record[key];
    }
  }
  if (alias) member.aliases.add(alias);
  for (const role of roles) member.roles.add(role);
}

for (const page of dv.pages('"人物"')) {
  for (const entry of getEntries(page)) {
    const record = validateEntry(page, entry);
    if (record) addMember(record);
  }
}

function compareMembers(a, b) {
  for (const key of config.sortFields) {
    const difference = (a[key] ?? Infinity) - (b[key] ?? Infinity);
    if (difference) return difference;
  }
  return compare(plain(a.page.title) || a.page.file.name, plain(b.page.title) || b.page.file.name) ||
    compare(a.page.file.path, b.page.file.path);
}

function relationRank(entry) {
  return Number.isSafeInteger(entry.rank) && entry.rank > 0 ? entry.rank : Infinity;
}

function compareRelations(a, b) {
  return relationRank(a) - relationRank(b) ||
    compare(a.other || "", b.other || "") ||
    compare(a.self, b.self);
}

function memberLine(member, depth) {
  const roles = Array.from(member.roles).sort(compare).map(escape).join("、");
  const alias = Array.from(member.aliases).sort(compare).join("、");
  const label = [roles, makeLink(member.page, alias)].filter(Boolean).join("——");
  return `${"  ".repeat(depth)}- ${label}`;
}

function renderUnits(node, depth = 0) {
  const lines = Array.from(node.members.values()).sort(compareMembers)
    .map(member => memberLine(member, depth));
  for (const [unit, child] of node.children) {
    const nested = renderUnits(child, depth + 1);
    if (nested.length) lines.push(`${"  ".repeat(depth)}- **${escape(unit)}**`, ...nested);
  }
  return lines;
}

function renderMembers() {
  const members = root.members;
  const parents = new Map();

  function connect(child, master) {
    if (!members.has(child) || !members.has(master)) return;
    if (parents.has(child)) {
      if (parents.get(child) !== master) {
        warnings.add(`${child}：存在多位可連接師父，已按穩定順序保留第一位。`);
      }
      return;
    }
    for (let ancestor = master; ancestor; ancestor = parents.get(ancestor)) {
      if (ancestor === child) {
        warnings.add(`${child}：師徒關係形成循環，已略過該連線。`);
        return;
      }
    }
    parents.set(child, master);
  }

  const relations = Array.from(members.values()).flatMap(member => {
    const kith = member.page.kith;
    const entries = dv.isArray(kith) ? Array.from(kith) : kith ? [kith] : [];
    return entries
      .filter(entry => entry?.relation === "discipleship" &&
        ["master", "disciple"].includes(entry.role))
      .map(entry => ({
        self: member.page.file.path,
        other: resolve(entry.person, member.page.file.path, "人物"),
        role: entry.role,
        rank: entry.rank,
      }))
      .filter(relation => {
        if (relation.other) return true;
        warnings.add(`${member.page.file.path}：師徒關係指向無效人物，已略過。`);
        return false;
      })
      .sort(compareRelations);
  });

  for (const relation of relations) {
    if (relation.role === "master") connect(relation.self, relation.other);
  }
  for (const relation of relations) {
    if (relation.role === "disciple") connect(relation.other, relation.self);
  }

  const children = new Map();
  const roots = [];
  for (const member of members.values()) {
    const parent = parents.get(member.page.file.path);
    if (!parent) roots.push(member);
    else {
      if (!children.has(parent)) children.set(parent, []);
      children.get(parent).push(member);
    }
  }

  const lines = [];
  function visit(group, depth) {
    for (const member of group.sort(compareMembers)) {
      lines.push(memberLine(member, depth));
      visit(children.get(member.page.file.path) ?? [], depth + 1);
    }
  }
  visit(roots, 0);
  return lines;
}

const lines = root.children.size ? renderUnits(root) : renderMembers();
dv.el("div", lines.join("\n") || config.empty);

if (warnings.size) {
  dv.paragraph(
    `${config.label}人物資料提示：\n\n` +
    Array.from(warnings).sort(compare).map(escape).join("\n\n")
  );
}
