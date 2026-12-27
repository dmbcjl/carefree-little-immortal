const source = '"人物"';
const inferSiblings = true;

const current = dv.current();
if (!current?.file?.path) return;

const plain = value =>
  typeof value === "string"
    ? value.replace(/\s+/g, " ").trim()
    : "";

const title = page =>
  plain(page.title) || page.file.name;

const currentPath = current.file.path;
const warnings = new Set();

const inverse = new Map([
  ["child", "parent"],
  ["parent", "child"],
  ["master", "disciple"],
  ["disciple", "master"],
  ["sibling", "sibling"],
  ["lover", "lover"],
  ["relative", "relative"],
]);

const pages = new Map(
  Array.from(
    dv.pages(source),
    page => [page.file.path, page]
  )
);

pages.set(currentPath, current);

const edges = [];
const parentEdges = [];
const isSworn = entry => entry.status === "sworn";
const textPeople = new Map();

function resolve(reference, owner) {
  let linkpath;
  let display;

  if (reference && typeof reference.path === "string") {
    linkpath = reference.path;
    display = reference.display;
  } else if (typeof reference === "string") {
    const wiki = reference.trim().match(
      /^\[\[([^\]|]+)(?:\|([^\]]+))?\]\]$/
    );

    const markdown = reference.trim().match(
      /^\[([^\]]*)\]\(([^)]+)\)$/
    );

    if (wiki) {
      linkpath = wiki[1];
      display = wiki[2];
    } else if (markdown) {
      try {
        linkpath = decodeURIComponent(markdown[2]);
      } catch {
        return null;
      }

      display = markdown[1];
    } else {
      const name = plain(reference);
      // 損壞的 Wiki 連結仍提示錯誤，不當作另一個純文字人物。
      if (!name || /!?\[\[|\]\]/.test(name)) return null;
      // 純文字只在記錄它的頁面內識別，避免跨頁同名誤合併。
      const key = "\u0000kith-text:" + JSON.stringify([owner.file.path, name]);
      if (!textPeople.has(key)) {
        textPeople.set(key, {
          title: name,
          kithText: true,
          file: { path: key, name },
        });
      }
      return { page: textPeople.get(key), display: "" };
    }
  }

  if (
    !linkpath ||
    /^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(linkpath)
  ) {
    return null;
  }

  const file = dv.app.metadataCache.getFirstLinkpathDest(
    linkpath.split("#")[0],
    owner.file.path
  );

  if (
    !file ||
    file.extension !== "md" ||
    file.path === owner.file.path
  ) {
    return null;
  }

  const page = dv.page(file.path);

  return page
    ? { page, display: plain(display) }
    : null;
}

const direct = {
  father: "parent", mother: "parent", son: "child", daughter: "child",
  elder_brother: "sibling", younger_brother: "sibling", elder_sister: "sibling", younger_sister: "sibling",
  brother: "sibling", sister: "sibling", husband: "lover", wife: "lover",
};
const inverseKinship = {
  parent: "child", child: "parent", sibling: "sibling",
  grandparent: "grandchild", grandchild: "grandparent",
  uncle_aunt: "nephew_niece", nephew_niece: "uncle_aunt", cousin: "cousin",
  parent_in_law: "child_in_law", child_in_law: "parent_in_law",
  sibling_in_law: "sibling_in_law", other_in_law: "other_in_law", other: "other",
};

function validKith(record, location) {
  const errors = [];
  if (!plain(record?.person) && !plain(record?.person?.path)) errors.push("缺少有效的 person");
  if (!["kin", "sworn", "discipleship", "spouse", "lover"].includes(record?.relation)) {
    errors.push("缺少或不支援的 relation");
  } else if (record.relation === "discipleship" && !["master", "disciple"].includes(record.role)) {
    errors.push("discipleship.role 必須是 master 或 disciple");
  } else if (record.relation === "sworn" && !["parent", "child", "sibling"].includes(record.role)) {
    errors.push("sworn.role 必須是 parent、child 或 sibling");
  }
  const hasPath = record?.path !== undefined;
  const hasKind = record?.kinship !== undefined;
  if ((hasPath || hasKind) && record.relation !== "kin") errors.push("只有 kin 可使用 path 或 kinship");
  if (hasPath && hasKind) errors.push("path 與 kinship 不可同時填寫");
  if (hasPath && (!dv.isArray(record.path) || !record.path.length ||
    Array.from(record.path).some(part => typeof part !== "string" || !Object.hasOwn(direct, part)))) {
    errors.push("path 必須是非空的親屬詞陣列，且只能使用支援的親屬詞");
  }
  if (hasKind && (typeof record.kinship !== "string" || !Object.hasOwn(inverseKinship, record.kinship))) {
    errors.push("不支援的 kinship");
  }
  if (hasKind && record.branch != null &&
    !["paternal_uncle", "paternal_aunt", "maternal_uncle", "maternal_aunt", "unknown"].includes(record.branch)) {
    errors.push("不支援的 branch");
  }
  if (errors.length) warnings.add(`${location}：${errors.join("；")}。`);
  return !errors.length;
}

function normalizeKith(record, owner, target, location) {
  const entry = { ...record };
  if (record.relation === "kin") {
    const path = Array.from(record.path ?? []);
    if (path.length) entry.path = path;
    if (path.length === 1) entry.role = direct[path[0]];
    else if (path.length > 1) {
      entry.role = "relative";
      const key = path.join("/");
      const labels = {
        "father/father": "祖父", "father/mother": "祖母",
        "mother/father": "外祖父", "mother/mother": "外祖母",
        "father/elder_brother": "伯父", "father/younger_brother": "叔父", "father/elder_sister": "姑母", "father/younger_sister": "姑母",
        "mother/elder_brother": "舅父", "mother/younger_brother": "舅父", "mother/elder_sister": "姨母", "mother/younger_sister": "姨母",
        "father/brother": "伯父／叔父", "father/sister": "姑母", "mother/brother": "舅父", "mother/sister": "姨母",
        "father/elder_brother/son": "堂兄弟", "father/elder_brother/daughter": "堂姊妹",
        "father/brother/son": "堂兄弟", "father/brother/daughter": "堂姊妹",
        "father/sister/son": "姑表兄弟", "father/sister/daughter": "姑表姊妹",
        "mother/brother/son": "舅表兄弟", "mother/brother/daughter": "舅表姊妹",
        "mother/sister/son": "姨表兄弟", "mother/sister/daughter": "姨表姊妹",
        "father/elder_brother/wife": "伯母", "father/younger_brother/wife": "嬸母",
        "father/elder_sister/husband": "姑丈", "father/younger_sister/husband": "姑丈",
        "mother/elder_brother/wife": "舅母", "mother/younger_brother/wife": "舅母",
        "mother/elder_sister/husband": "姨丈", "mother/younger_sister/husband": "姨丈",
        "father/brother/wife": "伯母／嬸母", "father/sister/husband": "姑丈",
        "mother/brother/wife": "舅母", "mother/sister/husband": "姨丈",
        "elder_brother/wife": "兄嫂", "younger_brother/wife": "弟媳",
        "elder_sister/husband": "姐夫", "younger_sister/husband": "妹夫",
        "brother/wife": "兄嫂／弟媳", "sister/husband": "姐夫／妹夫",
        "son/wife": "媳婦", "daughter/husband": "女婿",
        "father/wife": "父之妻", "mother/husband": "母之夫",
        "father/father/wife": "祖父之妻", "father/mother/husband": "祖母之夫",
        "mother/father/wife": "外祖父之妻", "mother/mother/husband": "外祖母之夫",
        "husband/father": "公公", "husband/mother": "婆婆",
        "wife/father": "岳父", "wife/mother": "岳母",
        "husband/brother": "大伯／小叔", "husband/sister": "大姑子／小姑子",
        "wife/brother": "大舅子／小舅子", "wife/sister": "大姨子／小姨子",
        "husband/brother/wife": "妯娌", "wife/sister/husband": "連襟",
        "son/son": "孫子", "son/daughter": "孫女",
        "daughter/son": "外孫", "daughter/daughter": "外孫女",
        // 祖輩及其手足、配偶與子女
        "father/father/father": "曾祖父", "father/father/mother": "曾祖母",
        "father/mother/father": "外曾祖父", "father/mother/mother": "外曾祖母",
        "mother/father/father": "外曾祖父", "mother/father/mother": "外曾祖母",
        "mother/mother/father": "外曾祖父", "mother/mother/mother": "外曾祖母",
        "father/father/elder_brother": "伯祖父", "father/father/younger_brother": "叔祖父",
        "father/father/elder_sister": "姑祖母", "father/father/younger_sister": "姑祖母",
        "father/mother/elder_brother": "舅外祖父", "father/mother/younger_brother": "舅外祖父",
        "father/mother/elder_sister": "姨外祖母", "father/mother/younger_sister": "姨外祖母",
        "mother/father/elder_brother": "舅外祖父", "mother/father/younger_brother": "舅外祖父",
        "mother/father/elder_sister": "姨外祖母", "mother/father/younger_sister": "姨外祖母",
        "mother/mother/elder_brother": "舅外祖父", "mother/mother/younger_brother": "舅外祖父",
        "mother/mother/elder_sister": "姨外祖母", "mother/mother/younger_sister": "姨外祖母",
        // 祖輩兄弟姊妹的配偶
        "father/father/elder_brother/wife": "伯祖母", "father/father/younger_brother/wife": "叔祖母",
        "father/father/elder_sister/husband": "姑祖父", "father/father/younger_sister/husband": "姑祖父",
        "father/mother/elder_brother/wife": "舅外祖母", "father/mother/younger_brother/wife": "舅外祖母",
        "father/mother/elder_sister/husband": "姨外祖父", "father/mother/younger_sister/husband": "姨外祖父",
        "mother/father/elder_brother/wife": "舅外祖母", "mother/father/younger_brother/wife": "舅外祖母",
        "mother/father/elder_sister/husband": "姨外祖父", "mother/father/younger_sister/husband": "姨外祖父",
        "mother/mother/elder_brother/wife": "舅外祖母", "mother/mother/younger_brother/wife": "舅外祖母",
        "mother/mother/elder_sister/husband": "姨外祖父", "mother/mother/younger_sister/husband": "姨外祖父",
        // 兄弟姊妹的子女及其配偶
        "elder_brother/son": "姪子", "younger_brother/son": "姪子",
        "elder_brother/daughter": "姪女", "younger_brother/daughter": "姪女",
        "elder_sister/son": "外甥", "younger_sister/son": "外甥",
        "elder_sister/daughter": "外甥女", "younger_sister/daughter": "外甥女",
        "elder_brother/son/wife": "侄媳婦", "younger_brother/son/wife": "侄媳婦",
        "elder_brother/daughter/husband": "侄女婿", "younger_brother/daughter/husband": "侄女婿",
        "elder_sister/son/wife": "外甥媳婦", "younger_sister/son/wife": "外甥媳婦",
        "elder_sister/daughter/husband": "外甥女婿", "younger_sister/daughter/husband": "外甥女婿",
        // 配偶的父母及其手足
        "husband/father/elder_brother": "伯公", "husband/father/younger_brother": "叔公",
        "husband/father/elder_sister": "姑婆", "husband/father/younger_sister": "姑婆",
        "wife/father/elder_brother": "岳伯父", "wife/father/younger_brother": "岳叔父",
        "wife/father/elder_sister": "岳姑母", "wife/father/younger_sister": "岳姑母",
        "husband/mother/elder_brother": "舅公", "husband/mother/younger_brother": "舅公",
        "husband/mother/elder_sister": "姨婆", "husband/mother/younger_sister": "姨婆",
        "wife/mother/elder_brother": "舅岳父", "wife/mother/younger_brother": "舅岳父",
        "wife/mother/elder_sister": "姨岳母", "wife/mother/younger_sister": "姨岳母",
        // 子女配偶的父母
        "son/wife/father": "親家公", "son/wife/mother": "親家母",
        "daughter/husband/father": "親家公", "daughter/husband/mother": "親家母",
        // 孫輩及曾孫輩
        "son/son/son": "曾孫", "son/son/daughter": "曾孫女",
        "son/daughter/son": "外曾孫", "son/daughter/daughter": "外曾孫女",
        "daughter/son/son": "外曾孫", "daughter/son/daughter": "外曾孫女",
        "daughter/daughter/son": "外曾孫", "daughter/daughter/daughter": "外曾孫女",
      };
      entry.note = plain(entry.note) || labels[key] || "其他親屬";
    } else if (["parent", "child", "sibling"].includes(record.kinship)) {
      entry.role = record.kinship;
    } else {
      entry.role = "relative";
      entry.note = plain(entry.note) || kinshipLabel(record.kinship, record.branch, target.gender);
    }
    if (path.length === 1 && ["husband", "wife"].includes(path[0])) {
      entry.status = "wife";
    }
    if (record.nature === "adoptive" && ["parent", "child"].includes(entry.role)) entry.status = "adopted";
  } else if (record.relation === "discipleship") {
    entry.role = record.role;
  } else if (record.relation === "sworn") {
    entry.role = record.role;
    entry.status = "sworn";
  } else if (record.relation === "spouse") {
    entry.role = "lover";
    entry.former = record.status === "former";
    const generic = !["wife", "husband", "concubine", "consort"].includes(record.kind);
    entry.status = ["concubine", "consort"].includes(record.kind) ? "concubine" : "wife";
    if (generic || record.kind === "consort") {
      warnings.add(`${location}：舊版 spouse.kind ${plain(record.kind) || "未指定"}，按${generic ? "配偶" : "妾室"}顯示。`);
    }
    const spouseLabel = page => {
      if (generic) return record.status === "former" ? "前配偶" : "配偶";
      if (record.status !== "former") return "";
      if (entry.status === "concubine") return page.gender === "男" ? "前相公" : "前妾室";
      return page.gender === "男" ? "前夫" : page.gender === "女" ? "前妻" : "前配偶";
    };
    entry.note = plain(record.note) || spouseLabel(target);
    entry.reverse_note = plain(record.reverse_note) || spouseLabel(owner);
  } else if (record.relation === "lover") {
    entry.role = "lover";
    if (record.status === "former") entry.note = entry.note || "前情人";
  }
  return entry;
}

function kinshipLabel(kind, branch, gender) {
  const male = gender === "男";
  const female = gender === "女";
  const cousinBranch = {
    paternal_uncle: "堂", paternal_aunt: "姑表", maternal_uncle: "舅表", maternal_aunt: "姨表",
  };
  const labels = {
    grandparent: female ? "祖母／外祖母" : male ? "祖父／外祖父" : "祖父母／外祖父母",
    grandchild: female ? "孫女／外孫女" : male ? "孫子／外孫" : "孫子女／外孫子女",
    uncle_aunt: ({
      paternal_uncle: female ? "伯母／嬸母" : male ? "伯父／叔父" : "伯叔父母",
      paternal_aunt: female ? "姑母" : male ? "姑丈" : "姑母／姑丈",
      maternal_uncle: female ? "舅母" : male ? "舅父" : "舅父母",
      maternal_aunt: female ? "姨母" : male ? "姨丈" : "姨母／姨丈",
    })[branch] || "伯叔姑舅姨及其配偶",
    cousin: (cousinBranch[branch] || "堂表") + (female ? "姊妹" : male ? "兄弟" : "兄弟姊妹"),
    nephew_niece: female ? "侄女／甥女" : male ? "侄兒／外甥" : "侄甥",
    sibling_in_law: "姻親手足", parent_in_law: "姻親長輩",
    child_in_law: "姻親子女", other_in_law: "其他姻親", other: "親屬",
  };
  return labels[kind] || "親屬";
}

for (const owner of pages.values()) {
  if (owner.kith == null) continue;

  if (!dv.isArray(owner.kith)) {
    warnings.add(
      `${owner.file.path}：kith 必須是物件清單。`
    );
    continue;
  }

  for (const [index, record] of Array.from(owner.kith).entries()) {
    const location = `${owner.file.path}：kith 第 ${index + 1} 筆`;
    if (!validKith(record, location)) continue;
    const target = resolve(record.person, owner);
    if (!target) {
      warnings.add(`${location}：person 無效、尚未建檔或指向自己。`);
      continue;
    }
    const entry = normalizeKith(record, owner, target.page, location);

    if (
      entry.status != null &&
      entry.status !== "" &&
      !(entry.role === "lover" && ["wife", "concubine", "lover"].includes(entry.status)) &&
      !((entry.role === "child" || entry.role === "parent") && ["adopted", "sworn"].includes(entry.status)) && !(entry.role === "sibling" && entry.status === "sworn")
    ) {
      warnings.add(
        `${owner.file.path}：status: adopted 只適用於 child/parent；status: sworn 可用於 sibling、child、parent；其他狀態忽略。`
      );
    }

    if (
      entry.role === "sibling" &&
      entry.seniority != null &&
      entry.seniority !== "" &&
      entry.seniority !== "older" &&
      entry.seniority !== "younger"
    ) {
      warnings.add(
        `${owner.file.path}：seniority 只能是 older 或 younger；無效值按未填處理。`
      );
    }

    if (entry.rank != null && entry.rank !== "") {
      if (!["sibling", "child", "master", "disciple"].includes(entry.role)) {
        warnings.add(
          `${owner.file.path}：rank 只適用於 sibling、child 或 discipleship；其他關係不生效。`
        );
      } else if (normalizeRank(entry.rank) === undefined) {
        warnings.add(
          `${owner.file.path}：rank 必須是正整數或 last；無效值按未填處理。`
        );
      }
    }

    edges.push({ owner, target, entry });

    if (
      entry.role === "child" ||
      entry.role === "parent"
    ) {
      const child =
        entry.role === "child" ? target.page : owner;

      const parent =
        entry.role === "child" ? owner : target.page;

      parentEdges.push({
        childPath: child.file.path,
        parentPath: parent.file.path,
        sworn: isSworn(entry),
      });
    }
  }
}

function normalizeRank(value) {
  if (typeof value === "string") {
    value = value.trim();
    if (value === "last") return "last";
    if (!/^\d+$/.test(value)) return undefined;
    value = Number(value);
  }

  return Number.isSafeInteger(value) && value > 0
    ? value : undefined;
}

function rankNumeral(value) {
  const digits = "零一二三四五六七八九";
  const units = ["", "十", "百", "千"];
  const groups = ["", "萬", "億", "兆"];
  const parts = [];

  while (value > 0) {
    parts.unshift(value % 10000);
    value = Math.floor(value / 10000);
  }

  let result = "";
  let pendingZero = false;

  for (let index = 0; index < parts.length; index++) {
    const part = parts[index];
    if (part === 0) {
      pendingZero = result !== "";
      continue;
    }
    if (result && (pendingZero || part < 1000)) result += "零";
    pendingZero = false;

    const text = String(part);
    let group = "";
    let zero = false;
    for (let digitIndex = 0; digitIndex < text.length; digitIndex++) {
      const digit = Number(text[digitIndex]);
      if (digit === 0) {
        zero = group !== "";
        continue;
      }
      if (zero) group += "零";
      zero = false;
      group += digits[digit] + units[text.length - digitIndex - 1];
    }
    result += group + groups[parts.length - index - 1];
  }

  return result.replace(/^一十/, "十");
}

// 明示 sibling 可連成整組；共同父母的子女組各自保留，避免半手足傳遞合併。
const familyRoots = new Map();
const swornRoots = new Map();
const familyPages = new Map(pages);
function familyRoot(path, sworn = false) {
  const roots = sworn ? swornRoots : familyRoots;
  if (!roots.has(path)) roots.set(path, path);
  const parent = roots.get(path);
  if (parent !== path) roots.set(path, familyRoot(parent, sworn));
  return roots.get(path);
}
function joinFamily(first, second, sworn = false) {
  const roots = sworn ? swornRoots : familyRoots;
  const firstRoot = familyRoot(first, sworn);
  const secondRoot = familyRoot(second, sworn);
  if (firstRoot !== secondRoot) roots.set(secondRoot, firstRoot);
}
for (const { owner, target, entry } of edges) {
  familyPages.set(target.page.file.path, target.page);
  if (entry.role === "sibling") {
    joinFamily(owner.file.path, target.page.file.path, isSworn(entry));
  }
}
function makeFamily(kind, key) {
  return { kind, key, members: new Set(), claims: new Map(), ranks: new Map(),
    younger: new Map(), descendants: new Map() };
}
const declaredFamilies = new Map();
const declaredSworn = new Map();
for (const { owner, target, entry } of edges) {
  if (entry.role !== "sibling") continue;
  const sworn = isSworn(entry);
  const groups = sworn ? declaredSworn : declaredFamilies;
  const root = familyRoot(owner.file.path, sworn);
  if (!groups.has(root)) {
    groups.set(root, makeFamily(sworn ? "sworn" : "sibling", root));
  }
  const family = groups.get(root);
  family.members.add(owner.file.path);
  family.members.add(target.page.file.path);
}
const parentFamilies = new Map();
const swornChildFamilies = new Map();
for (const { childPath, parentPath, sworn } of parentEdges) {
  const groups = sworn ? swornChildFamilies : parentFamilies;
  if (!groups.has(parentPath)) {
    groups.set(parentPath, makeFamily(sworn ? "swornChildren" : "children", parentPath));
  }
  groups.get(parentPath).members.add(childPath);
}
// 結義手足使用 sibling role，但與血親手足分開計算排行及長幼。
const families = [...declaredFamilies.values(), ...parentFamilies.values(),
  ...declaredSworn.values(), ...swornChildFamilies.values()];
const familiesOf = new Map();
for (const family of families) {
  for (const path of family.members) {
    if (!familiesOf.has(path)) familiesOf.set(path, []);
    familiesOf.get(path).push(family);
  }
}
function claimRank(family, path, rank) {
  if (!family || rank === undefined) return;
  if (!family.claims.has(path)) family.claims.set(path, new Set());
  family.claims.get(path).add(rank);
}
for (const { owner, target, entry } of edges) {
  const family = entry.role === "sibling"
    ? (isSworn(entry) ? declaredSworn : declaredFamilies).get(familyRoot(owner.file.path, isSworn(entry)))
    : entry.role === "child"
      ? (isSworn(entry) ? swornChildFamilies : parentFamilies).get(owner.file.path)
      : undefined;
  claimRank(family, target.page.file.path, normalizeRank(entry.rank));
}
// 明示手足組完整包含在父母的子女名單內時，兩者可共用排行。
// 父母組只在成員完全相同時共用，避免不同半手足組的排行互相污染。
const originalClaims = new Map(families.map(family => [family, new Map(
  Array.from(family.claims, ([path, ranks]) => [path, new Set(ranks)])
)]));
for (const family of families) {
  for (const sourceFamily of families) {
    if (sourceFamily === family || family.kind.startsWith("sworn") || sourceFamily.kind.startsWith("sworn")) continue;
    const declared = family.kind === "sibling" ? family :
      sourceFamily.kind === "sibling" ? sourceFamily : undefined;
    const container = declared === family ? sourceFamily : family;
    const compatible = declared
      ? Array.from(declared.members).every(path => container.members.has(path))
      : family.members.size === sourceFamily.members.size &&
        Array.from(family.members).every(path => sourceFamily.members.has(path));
    if (!compatible) continue;
    for (const [path, ranks] of originalClaims.get(sourceFamily)) {
      if (family.members.has(path)) {
        for (const rank of ranks) claimRank(family, path, rank);
      }
    }
  }
  const occupied = new Map();
  for (const [path, ranks] of family.claims) {
    if (ranks.size !== 1) {
      warnings.add(`${family.key}：${path} 的同組 rank 互相矛盾；暫不使用其排行。`);
      continue;
    }
    const rank = ranks.values().next().value;
    family.ranks.set(path, rank);
    if (!occupied.has(rank)) occupied.set(rank, []);
    occupied.get(rank).push(path);
  }
  for (const [rank, paths] of occupied) {
    if (paths.length < 2) continue;
    warnings.add(`${family.key}：同組多名成員使用相同 rank ${rank}；暫不使用重複排行。`);
    for (const path of paths) family.ranks.delete(path);
  }
}
function before(family, older, younger) {
  if (older === younger) return;
  if (!family.younger.has(older)) family.younger.set(older, new Set());
  family.younger.get(older).add(younger);
}
for (const family of families) {
  for (const { owner, target, entry } of edges) {
    if (entry.role !== "sibling" || isSworn(entry) !== (family.kind === "sworn") || !family.members.has(owner.file.path) ||
      !family.members.has(target.page.file.path)) continue;
    if (entry.seniority === "older") before(family, target.page.file.path, owner.file.path);
    if (entry.seniority === "younger") before(family, owner.file.path, target.page.file.path);
  }
  const members = Array.from(family.members);
  for (let first = 0; first < members.length; first++) {
    for (let second = first + 1; second < members.length; second++) {
      const firstPath = members[first];
      const secondPath = members[second];
      const firstRank = family.ranks.get(firstPath);
      const secondRank = family.ranks.get(secondPath);
      if (firstRank === secondRank) continue;
      if (firstRank === "last" || secondRank === 1) {
        before(family, secondPath, firstPath);
      } else if (secondRank === "last" || firstRank === 1) {
        before(family, firstPath, secondPath);
      } else if (typeof firstRank === "number" && typeof secondRank === "number") {
        if (firstRank < secondRank) before(family, firstPath, secondPath);
        else before(family, secondPath, firstPath);
      }
    }
  }
}
function youngerPaths(family, path) {
  if (!family.descendants.has(path)) {
    const visited = new Set();
    const pending = Array.from(family.younger.get(path) ?? []);
    while (pending.length) {
      const next = pending.pop();
      if (visited.has(next)) continue;
      visited.add(next);
      pending.push(...(family.younger.get(next) ?? []));
    }
    family.descendants.set(path, visited);
  }
  return family.descendants.get(path);
}
function relativeOrder(first, second, contexts) {
  const older = contexts.some(family => youngerPaths(family, first).has(second));
  const younger = contexts.some(family => youngerPaths(family, second).has(first));
  if (older && younger) {
    warnings.add(`${first}、${second}：同組排行或長幼資料互相矛盾；無法推導相對長幼。`);
    return null;
  }
  return older ? -1 : younger ? 1 : 0;
}
function sharedRank(path, contexts) {
  const ranks = new Set(contexts.map(family => family.ranks.get(path))
    .filter(rank => rank !== undefined));
  if (ranks.size > 1) {
    warnings.add(`${path}：不同關係組的 rank 不同；本頁暫不使用其排行。`);
    return undefined;
  }
  return ranks.values().next().value;
}

// 師門排行以師父為組，不把不同師父的弟子序位混在一起。
const discipleshipClaims = new Map();
const discipleshipGroups = new Map();
function addDiscipleshipMember(masterPath, disciplePath, page) {
  if (!discipleshipGroups.has(masterPath)) discipleshipGroups.set(masterPath, new Map());
  discipleshipGroups.get(masterPath).set(disciplePath, page);
}
function addDiscipleshipClaim(masterPath, disciplePath, rank) {
  const normalized = normalizeRank(rank);
  if (normalized === undefined) return;
  const key = JSON.stringify([masterPath, disciplePath]);
  if (!discipleshipClaims.has(key)) discipleshipClaims.set(key, new Set());
  discipleshipClaims.get(key).add(normalized);
}
for (const { owner, target, entry } of edges) {
  if (entry.role === "master") {
    addDiscipleshipMember(target.page.file.path, owner.file.path, owner);
    addDiscipleshipClaim(target.page.file.path, owner.file.path, entry.rank);
  } else if (entry.role === "disciple") {
    addDiscipleshipMember(owner.file.path, target.page.file.path, target.page);
    addDiscipleshipClaim(owner.file.path, target.page.file.path, entry.rank);
  }
}
const discipleshipRanks = new Map();
for (const [key, claims] of discipleshipClaims) {
  const [masterPath, disciplePath] = JSON.parse(key);
  if (claims.size !== 1) {
    warnings.add(`${masterPath}：同一弟子的 discipleship rank 互相矛盾；暫不使用其排行。`);
    continue;
  }
  const rank = claims.values().next().value;
  if (!discipleshipRanks.has(masterPath)) discipleshipRanks.set(masterPath, new Map());
  discipleshipRanks.get(masterPath).set(disciplePath, rank);
}
for (const [masterPath, ranks] of discipleshipRanks) {
  const occupied = new Map();
  for (const [disciplePath, rank] of ranks) {
    if (!occupied.has(rank)) occupied.set(rank, []);
    occupied.get(rank).push(disciplePath);
  }
  for (const [rank, disciples] of occupied) {
    if (disciples.length > 1) {
      warnings.add(`${masterPath}：同門弟子使用相同 rank ${rank}；暫不使用重複排行。`);
      for (const disciplePath of disciples) ranks.delete(disciplePath);
    }
  }
}
function discipleshipRank(masterPath, disciplePath, fallback) {
  return discipleshipRanks.get(masterPath)?.get(disciplePath) ?? normalizeRank(fallback);
}
const discipleshipBounds = new Map();
const compareRank = (first, second) => {
  if (first === second) return 0;
  if (first === "last") return 1;
  if (second === "last") return -1;
  return first - second;
};
for (const [masterPath, members] of discipleshipGroups) {
  const ranks = Array.from(members.keys())
    .map(disciplePath => discipleshipRanks.get(masterPath)?.get(disciplePath))
    .filter(rank => rank !== undefined)
    .sort(compareRank);
  if (ranks.length) {
    discipleshipBounds.set(masterPath, {
      first: ranks[0],
      last: ranks[ranks.length - 1],
    });
  }
}

function label(page, role, status, seniority, rank, discipleshipGroup, currentDiscipleshipRank) {
  const gendered = (male, female, neutral) =>
    page.gender === "男" ? male :
    page.gender === "女" ? female :
    neutral;

  if (role === "parent") {
    return status === "sworn"
      ? gendered("義父", "義母", "義親")
      : status === "adopted"
        ? gendered("養父", "養母", "養親")
        : gendered("父親", "母親", "家長");
  }

  if (role === "child") {
    const prefix = rank === undefined ? "" : rank === "last" ? "幼" :
      rank === 1 ? "長" : rank === 2 ? "次" : rankNumeral(rank);
    if (status === "sworn") {
      return prefix + "義" + gendered("子", "女", "子女");
    }
    if (rank !== undefined) {
      return prefix + (status === "adopted" ? "養" : "") +
        gendered("子", "女", "子女");
    }
    return status === "adopted"
      ? gendered("養子", "養女", "養子女")
      : gendered("兒子", "女兒", "子女");
  }

  if (role === "sibling" && status === "sworn") {
    if (seniority === "older") return gendered("義兄", "義姊", "年長結義手足");
    if (seniority === "younger") return gendered("義弟", "義妹", "年幼結義手足");
    return "結義手足";
  }

  if (role === "sibling") {
    if (rank !== undefined &&
      (seniority === "older" || seniority === "younger")) {
      const prefix = rank === "last" ? "幺" :
        rank === 1 ? "大" : rankNumeral(rank);
      return prefix + (seniority === "older"
        ? gendered("哥", "姊", "年長手足")
        : gendered("弟", "妹", "年幼手足"));
    }
    if (seniority === "older") {
      return gendered("哥哥", "姊姊", "年長手足");
    }
    if (seniority === "younger") {
      return gendered("弟弟", "妹妹", "年幼手足");
    }
    return "手足";
  }

  if (role === "relative") return "親屬";
  if (role === "master") return "師父";

  if (role === "disciple") {
    const bounds = discipleshipBounds.get(discipleshipGroup);
    const hasMultipleRanks = bounds && bounds.first !== bounds.last;
    const absoluteLabel = () => {
      if (rank === "last" || (hasMultipleRanks && bounds.last === rank)) return "小弟子";
      if (rank === 1 || (hasMultipleRanks && bounds.first === rank)) return "大弟子";
      if (typeof rank === "number") return `${rankNumeral(rank)}弟子`;
      return "師門弟子";
    };

    // 弟子頁以當前人物的 rank 判斷對方是師兄姊還是師弟妹；師父頁則使用絕對排行。
    if (currentDiscipleshipRank === undefined || rank === undefined) return absoluteLabel();
    const relation = compareRank(rank, currentDiscipleshipRank);
    if (relation < 0) {
      if (rank === 1 || (hasMultipleRanks && bounds?.first === rank)) {
        return gendered("大師兄", "大師姊", "大師兄／大師姊");
      }
      return typeof rank === "number"
        ? `${rankNumeral(rank)}${gendered("師兄", "師姊", "師兄／師姊")}`
        : gendered("師兄", "師姊", "師兄／師姊");
    }
    if (relation > 0) {
      if (rank === "last" || (hasMultipleRanks && bounds?.last === rank)) {
        return gendered("小師弟", "小師妹", "小師弟／小師妹");
      }
      return typeof rank === "number"
        ? `${rankNumeral(rank)}${gendered("師弟", "師妹", "師弟／師妹")}`
        : gendered("師弟", "師妹", "師弟／師妹");
    }
    return "同門弟子";
  }

  if (role === "lover") return status === "wife"
    ? gendered("丈夫", "妻子", "配偶")
    : status === "concubine"
      ? gendered("相公", "小妾", "妾室")
      : "情人";
}

function reverseKinshipLabel(kind, branch, gender) {
  if (kind === "uncle_aunt" && branch && branch !== "unknown") {
    if (branch.startsWith("paternal_")) return gender === "男" ? "侄子" : gender === "女" ? "侄女" : "侄子女";
    return gender === "男" ? "外甥" : gender === "女" ? "外甥女" : "外甥子女";
  }
  return kinshipLabel(inverseKinship[kind], branch, gender);
}

function reverseKinLabel(path, source) {
  const key = path.join("/");
  const sourceGender = source.gender;
  const male = sourceGender === "男";
  const female = sourceGender === "女";
  const childTerm = (son, daughter, neutral) => male ? son : female ? daughter : neutral;
  const ancestor = male ? "祖父" : female ? "祖母" : "祖父母";
  const labels = {
    "father/father": childTerm("孫子", "孫女", "孫子女"),
    "father/mother": childTerm("孫子", "孫女", "孫子女"),
    "mother/father": childTerm("外孫", "外孫女", "外孫子女"),
    "mother/mother": childTerm("外孫", "外孫女", "外孫子女"),
    "elder_brother/son": sourceGender === "女" ? "姑母" : "叔父",
    "elder_brother/daughter": sourceGender === "女" ? "姑母" : "叔父",
    "younger_brother/son": sourceGender === "女" ? "姑母" : "伯父",
    "younger_brother/daughter": sourceGender === "女" ? "姑母" : "伯父",
    "elder_sister/son": sourceGender === "女" ? "姨母" : "舅父",
    "elder_sister/daughter": sourceGender === "女" ? "姨母" : "舅父",
    "younger_sister/son": sourceGender === "女" ? "姨母" : "舅父",
    "younger_sister/daughter": sourceGender === "女" ? "姨母" : "舅父",
    "brother/son": sourceGender === "女" ? "姑母" : "伯父／叔父",
    "brother/daughter": sourceGender === "女" ? "姑母" : "伯父／叔父",
    "sister/son": sourceGender === "女" ? "姨母" : "舅父",
    "sister/daughter": sourceGender === "女" ? "姨母" : "舅父",
    "father/elder_brother": childTerm("侄子", "侄女", "侄子女"),
    "father/younger_brother": childTerm("侄子", "侄女", "侄子女"),
    "father/elder_sister": childTerm("侄子", "侄女", "侄子女"),
    "father/younger_sister": childTerm("侄子", "侄女", "侄子女"),
    "mother/elder_brother": childTerm("外甥", "外甥女", "外甥子女"),
    "mother/younger_brother": childTerm("外甥", "外甥女", "外甥子女"),
    "mother/elder_sister": childTerm("外甥", "外甥女", "外甥子女"),
    "mother/younger_sister": childTerm("外甥", "外甥女", "外甥子女"),
    "father/elder_brother/wife": childTerm("侄子", "侄女", "侄子女"),
    "father/younger_brother/wife": childTerm("侄子", "侄女", "侄子女"),
    "father/elder_sister/husband": childTerm("侄子", "侄女", "侄子女"),
    "father/younger_sister/husband": childTerm("侄子", "侄女", "侄子女"),
    "mother/elder_brother/wife": childTerm("外甥", "外甥女", "外甥子女"),
    "mother/younger_brother/wife": childTerm("外甥", "外甥女", "外甥子女"),
    "mother/elder_sister/husband": childTerm("外甥", "外甥女", "外甥子女"),
    "mother/younger_sister/husband": childTerm("外甥", "外甥女", "外甥子女"),
    "elder_brother/wife": sourceGender === "女" ? "小姑子" : "小叔子",
    "younger_brother/wife": sourceGender === "女" ? "大姑子" : "大伯子",
    "elder_sister/husband": sourceGender === "女" ? "小姨子" : "小舅子",
    "younger_sister/husband": sourceGender === "女" ? "大姨子" : "大舅子",
    "son/wife": sourceGender === "女" ? "婆婆" : "公公",
    "daughter/husband": sourceGender === "女" ? "岳母" : "岳父",
    "husband/father": sourceGender === "女" ? "兒媳婦" : "女婿",
    "husband/mother": sourceGender === "女" ? "兒媳婦" : "女婿",
    "wife/father": sourceGender === "男" ? "女婿" : "兒媳婦",
    "wife/mother": sourceGender === "男" ? "女婿" : "兒媳婦",
    "son/son": ancestor, "son/daughter": ancestor,
    "daughter/son": "外" + ancestor, "daughter/daughter": "外" + ancestor,
  };
  if (labels[key]) return labels[key];
  warnings.add(`${source.file.path}：${key} 未定義反向稱謂，暫顯示「親屬」。可填寫 reverse_note。`);
  return "親屬";
}

const rows = new Map();
const learningRows = [];

if (current.learning != null) {
  if (!dv.isArray(current.learning)) {
    warnings.add(`${currentPath}：learning 必須是物件清單。`);
  } else {
    for (const entry of current.learning) {
      if (!entry || typeof entry !== "object") {
        warnings.add(`${currentPath}：learning 包含無效項目。`);
        continue;
      }
      const target = resolve(entry.person, current);
      if (!target) {
        warnings.add(`${currentPath}：learning.person 無效、尚未建檔或指向自己。`);
        continue;
      }
      learningRows.push({
        page: target.page,
        display: target.display,
        note: plain(entry.note),
      });
    }
  }
}

function add(
  page,
  role,
  note,
  display,
  former,
  priority,
  seniority,
  rank,
  status,
  discipleshipGroup
) {
  if (page.file.path === currentPath) return;

  const groupPath = ["master", "disciple"].includes(role)
    ? discipleshipGroup ?? (role === "master" ? page.file.path : currentPath)
    : undefined;
  const key = JSON.stringify([
    page.file.path, role, groupPath, Boolean(former),
    ["sworn", "adopted", "wife", "concubine", "lover"].includes(status) ? status : "",
    role === "relative" ? plain(note) : "",
  ]);

  const existing = rows.get(key);
  const siblingSeniority = role === "sibling" &&
    (seniority === "older" || seniority === "younger")
    ? seniority : undefined;
  const currentDiscipleshipRank = role === "disciple" && groupPath
    ? discipleshipRanks.get(groupPath)?.get(currentPath)
    : undefined;
  const relationRank = ["sibling", "child"].includes(role)
    ? normalizeRank(rank)
    : ["master", "disciple"].includes(role)
      ? discipleshipRank(
          groupPath,
          role === "master" ? currentPath : page.file.path,
          rank
        )
      : undefined;
  const relationStatus = ["adopted", "sworn", "wife", "concubine", "lover"].includes(status) ? status : undefined;

  if ((existing?.priority ?? 0) >= priority) {
    // 合併選填資訊後再生成稱謂；自訂 note 仍優先。
    if ((existing.seniority === undefined && siblingSeniority !== undefined) ||
      (existing.rank === undefined && relationRank !== undefined) ||
      (existing.status === undefined && relationStatus !== undefined)) {
      existing.seniority ??= siblingSeniority;
      existing.rank ??= relationRank;
      existing.status ??= relationStatus;
      existing.subtitle = existing.note || label(
        existing.page, role, existing.status, existing.seniority, existing.rank,
        existing.discipleshipGroup,
        existing.currentDiscipleshipRank
      );
    }
    return;
  }

  const resolvedSeniority = siblingSeniority ?? existing?.seniority;
  const resolvedRank = relationRank ?? existing?.rank;
  const resolvedStatus = relationStatus ?? existing?.status;

  rows.set(key, {
    page,
    role,
    priority,
    note: plain(note),
    seniority: resolvedSeniority,
    rank: resolvedRank,
    status: resolvedStatus,
    discipleshipGroup: groupPath,
    currentDiscipleshipRank,
    group: role === "lover"
      ? "romantic"
      : ["master", "disciple"].includes(role)
        ? "discipleship"
        : status === "sworn" ? "friend" : "family",
    subtitle: plain(note) || label(
      page,
      role,
      resolvedStatus,
      resolvedSeniority,
      resolvedRank,
      groupPath,
      currentDiscipleshipRank
    ),
    display: plain(display),
  });
}

for (const { owner, target, entry } of edges) {
  if (owner.file.path === currentPath) {
    add(
      target.page,
      entry.role,
      entry.note,
      target.display,
      entry.former,
      3,
      entry.seniority,
      entry.rank,
      ["adopted", "sworn", "wife", "concubine", "lover"].includes(entry.status)
        ? entry.status : undefined
    );
  }
}

for (const { owner, target, entry } of edges) {
  if (target.page.file.path === currentPath) {
    let reverseNote = plain(entry.reverse_note);
    if (!reverseNote && entry.role === "relative") {
      reverseNote = entry.path ? reverseKinLabel(entry.path, owner)
        : reverseKinshipLabel(entry.kinship, entry.branch, owner.gender);
    }
    add(
      owner,
      inverse.get(entry.role),
      reverseNote || (entry.relation === "lover" ? entry.note : ""),
      "",
      entry.former,
      2,
      entry.seniority === "older" ? "younger" :
      entry.seniority === "younger" ? "older" :
      undefined,
      entry.rank,
      ["adopted", "sworn", "wife", "concubine", "lover"].includes(entry.status)
        ? entry.status : undefined
    );
  }
}

// 師門頁面列出同一位師父的正式弟子；弟子頁面也列出師父與同門。
for (const [masterPath, members] of discipleshipGroups) {
  const currentIsMaster = masterPath === currentPath;
  const currentIsDisciple = members.has(currentPath);
  if (!currentIsMaster && !currentIsDisciple) continue;

  const masterPage = pages.get(masterPath) || familyPages.get(masterPath);
  if (currentIsDisciple && masterPage) {
    add(masterPage, "master", "", "", false, 1, undefined, undefined, undefined, masterPath);
  }

  for (const [disciplePath, disciplePage] of members) {
    if (disciplePath === currentPath) continue;
    add(
      disciplePage,
      "disciple",
      "",
      "",
      false,
      1,
      undefined,
      discipleshipRank(masterPath, disciplePath),
      undefined,
      masterPath
    );
  }
}

if (inferSiblings) {
  for (const family of familiesOf.get(currentPath) ?? []) {
    if (family.kind.startsWith("sworn")) continue;
    for (const path of family.members) {
      const page = familyPages.get(path);
      if (page) add(page, "sibling", "", "", false, 1);
    }
  }
}

// 結義手足無論一般手足推導是否啟用，皆整合本結義組成員。
for (const family of familiesOf.get(currentPath) ?? []) {
  if (family.kind !== "sworn") continue;
  for (const path of family.members) {
    const page = familyPages.get(path);
    if (page) add(page, "sibling", "", "", false, 1, undefined, undefined, "sworn");
  }
}

// 合併完成後，依手足性質或子女組套用排行及長幼資訊。
for (const row of rows.values()) {
  if (!["sibling", "child"].includes(row.role)) continue;
  row.contexts = row.role === "sibling"
    ? (familiesOf.get(currentPath) ?? []).filter(family =>
        (family.kind === "sworn") === (row.status === "sworn") &&
        family.members.has(row.page.file.path))
    : [
        (row.status === "sworn" ? swornChildFamilies : parentFamilies)
          .get(currentPath),
      ].filter(Boolean);
  row.rank = sharedRank(row.page.file.path, row.contexts);
  if (row.role === "sibling") {
    const order = relativeOrder(row.page.file.path, currentPath, row.contexts);
    if (order === null) {
      row.rank = undefined;
    } else {
      row.seniority ??= order === -1 ? "older" : order === 1 ? "younger" : undefined;
    }
  }
  row.subtitle = row.note || label(
    row.page, row.role, row.status, row.seniority, row.rank
  );
}

// 以已知長幼關係做穩定拓撲排序：未填排行但確定年長者仍須在前。
function orderMembers(members) {
  const following = members.map(() => new Set());
  const incoming = members.map(() => 0);
  for (let first = 0; first < members.length; first++) {
    for (let second = first + 1; second < members.length; second++) {
      const a = members[first];
      const b = members[second];
      if (a.role !== b.role || !["sibling", "child"].includes(a.role)) continue;
      const contexts = (a.contexts ?? []).filter(family => b.contexts?.includes(family));
      const order = relativeOrder(a.page.file.path, b.page.file.path, contexts);
      if (!order) continue;
      const older = order === -1 ? first : second;
      const younger = order === -1 ? second : first;
      following[older].add(younger);
      incoming[younger]++;
    }
  }
  const result = [];
  const remaining = new Set(members.map((_, index) => index));
  while (remaining.size) {
    const next = Array.from(remaining).find(index => incoming[index] === 0);
    if (next === undefined) {
      warnings.add(`${currentPath}：長幼次序存在循環；無法確定的部分保留原序。`);
      result.push(...Array.from(remaining, index => members[index]));
      break;
    }
    remaining.delete(next);
    result.push(members[next]);
    for (const index of following[next]) incoming[index]--;
  }
  return result;
}

const roleOrder = new Map([
  ["parent", 0],
  ["sibling", 1],
  ["child", 2],
  ["relative", 3],
  ["master", 0],
  ["disciple", 1],
  ["lover", 3],
]);
const seniorityOrder = new Map([
  ["older", 0],
  ["younger", 1],
]);
const zhuyinCollator = new Intl.Collator("zh-TW-u-co-zhuyin", {
  usage: "sort",
  sensitivity: "base",
});
const personSortName = row => row.display || title(row.page);
const compareDiscipleshipRows = (first, second) => {
  const roleDifference =
    (roleOrder.get(first.role) ?? 2) - (roleOrder.get(second.role) ?? 2);
  if (roleDifference) return roleDifference;

  const rankGroup = rank => typeof rank === "number" ? 0 :
    rank === "last" ? 1 : 2;
  const rankDifference = rankGroup(first.rank) - rankGroup(second.rank);
  if (rankDifference) return rankDifference;
  if (typeof first.rank === "number" && typeof second.rank === "number") {
    const numericDifference = first.rank - second.rank;
    if (numericDifference) return numericDifference;
  }
  return zhuyinCollator.compare(
    personSortName(first),
    personSortName(second)
  );
};
const personCell = page => page.kithText ? title(page) : page.file.link;

for (const [group, heading] of [
  ["family", "親屬"],
  ["friend", "結義"],
  ["discipleship", "師門"],
  ["romantic", "情感"],
]) {
  let members = Array.from(rows.values()).filter(row => row.group === group);
  if (!members.length) continue;

  const showMaster = group === "discipleship" && new Set(members.map(row => row.discipleshipGroup)).size > 1;
  if (group === "discipleship") {
    members.sort((a, b) => zhuyinCollator.compare(a.discipleshipGroup, b.discipleshipGroup) ||
      compareDiscipleshipRows(a, b));
  } else if (group === "family" || group === "friend") {
    members.sort((first, second) => {
      const roleDifference = roleOrder.get(first.role) - roleOrder.get(second.role);
      if (roleDifference) return roleDifference;
      if (first.role === "sibling") {
        const seniorityDifference =
          (seniorityOrder.get(first.seniority) ?? 2) -
          (seniorityOrder.get(second.seniority) ?? 2);
        if (seniorityDifference) return seniorityDifference;
      } else if (first.role !== "child") return 0;
      if (first.rank === undefined) return second.rank === undefined ? 0 : 1;
      if (second.rank === undefined) return -1;
      return compareRank(first.rank, second.rank);
    });
    members = orderMembers(members);
  }

  dv.header(3, heading);
  dv.table(
    showMaster ? ["人物", "關係", "師父"] : ["人物", "關係"],
    members.map(row => {
      const deceased = (row.page.deceased ?? row.page["歿"]) === true ? "（已故）" : "";
      const cells = [personCell(row.page), row.subtitle + deceased];
      if (showMaster) cells.push(personCell(familyPages.get(row.discipleshipGroup)));
      return cells;
    })
  );
}

if (learningRows.length) {
  dv.header(3, "請益");
  dv.table(
    ["人物", "紀錄"],
    learningRows.map(row => [
      personCell(row.page),
      row.note || "曾請益",
    ])
  );
}

for (const warning of warnings) {
  dv.container.createEl("p", { text: warning });
}
