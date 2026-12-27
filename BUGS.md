---
title: 人物關係程式問題清單
---
# 人物關係程式問題清單

檢查範圍：`程式/人物關係/view.js`、`程式/人物關係/YAML規格.md`、`程式/人物關係/README.md`、`程式/增添關係.md`，以及目前 47 份人物筆記。

狀態：已完成修復前複核。以下保留原始登記，差異以複核結果為準。

## 修復前複核

- BUG-001／002：親屬排序也只套用於未輸出的 callout；47 頁共輸出 102 列，方柏鈞顯示為「兒子」。
- BUG-004：`[son, son, son]` 反向已有「親屬」，但沒有診斷。實際空白可用只填 `person`、`relation: kin` 的正向記錄重現。
- BUG-007：男方記錄 `spouse.kind: wife`、`status: former`，雙方均顯示「前妻」。
- BUG-008：另確認 `[father, elder_brother, wife]` 正向只顯示「其他親屬」，男方記錄 `[wife]` 時反向錯顯「妻子」。
- BUG-010：`maternal_aunt` 對應「姨表」，不是「舅表」；`kinship: child` 正向也會錯顯「親屬」。

## BUG-001：已產生的 callout 內容沒有渲染

- 位置：`程式/人物關係/view.js:1067-1178`
- 現象：程式建立 `sections` 與 callout 字串，但後續沒有呼叫 `dv.paragraph`、`dv.el` 或 Markdown renderer 輸出；實際只渲染 `dv.header`／`dv.table`。
- 影響：整段 callout 版面、`escape`、人物 Markdown 連結及 callout 內的已故標記全部成為死碼；維護者修改這段程式時不會影響畫面。
- 建議：明確選擇「只保留表格」並刪除死碼，或正式渲染 `sections`，不要同時保留兩套未同步的輸出路徑。

## BUG-002：已故標記同時存在欄位名稱不一致與輸出不可達

- 位置：`程式/人物關係/view.js:1168`；規格 `程式/人物關係/YAML規格.md:39`
- 現象：人物筆記使用 `deceased: true`，程式卻讀取 `歿`；即使改成讀取正確欄位，該標記仍位於 BUG-001 的未渲染 callout 路徑中。
- 可重現資料：`人物/方尚紹.md` 關係指向 `人物/方柏鈞.md`，後者目前是 `deceased: true`；關係表仍只顯示「兒子」，沒有「已故」。
- 建議：确定唯一字段，兼容读取旧字段后统一输出；同时把标记放入实际渲染的表格或正式启用 callout 输出。

## BUG-003：孙辈反向称谓方向错误

- 位置：`程式/人物關係/view.js:797-800`
- 現象：`A -> [son, son] -> B` 表示 A 的孙辈 B；反向在 B 页面应把 A 显示为「祖父／祖母」，程式却返回「孫子／孫女」。`[daughter, son]` 等同一组反向映射也有同类问题。
- 验证：直接调用 `reverseKinLabel(['son', 'son'], { gender: '男' })` 得到「孫子」，与应有的「祖父」相反。
- 建议：为每条路径定义正向与反向的独立称谓，避免复用 `childTerm` 造成方向混淆，并补上孙辈路径的双向测试。

## BUG-004：未覆盖的反向路径会生成空关系

- 位置：`程式/人物關係/view.js:741-803`、`程式/人物關係/view.js:945-947`
- 現象：正向路径未命中 `labels` 时，`reverseKinLabel` 返回空字串；随后以 `role: relative` 加入关系，但 `label()` 没有 `relative` 的兜底返回值，表格中的关系栏为空。
- 可重现输入：人物 A 记录 `path: [son, son, son]` 指向 B；打开 B 页面时，A 会出现但关系称谓为空。
- 建议：反向映射缺失时至少显示「親屬」或原始路径，并产生明确诊断；禁止把 `undefined` 作为可渲染称谓传入。

## BUG-005：QuickAdd 的「請益」会丢弃用户填写的 note

- 位置：`程式/增添關係.md:404-418`、`程式/增添關係.md:490-511`
- 現象：請益流程仍显示通用 `note` 输入框，但写入 `learning` 时只建立 `{ person }`，完全没有使用 `result.note`；`reverse_note` 也被无意义地询问。
- 可重现步骤：通过 QuickAdd 选择「請益」，填写 note 后完成；人物 YAML 中只新增 `person`，关系表显示「曾請益」而不是输入内容。
- 建议：請益流程只显示并写入 `note`；若保留旧字段兼容，应明确说明其是否有效。

## BUG-006：YAML 互斥字段和必填字段未按规格校验

- 位置：`程式/人物關係/view.js:116-126`、`程式/人物關係/view.js:263-273`
- 現象：规格要求每笔记录有 `person`、`relation`，且 `path` 与 `kinship` 至多一个；程式却允许缺少 `relation` 的记录，只要 `role` 恰好有效就继续处理，也不会警告同时存在的 `path` 与 `kinship`。`path` 不是数组时还会被当作空路径继续归类。
- 可重现输入：`{ person: "[[人物/甲]]", role: child }` 会被接受；`{ relation: kin, path: [father], kinship: cousin }` 会静默以 path 优先；`path: father` 不会得到格式错误。
- 建议：先做严格 schema validation，再进行 normalize；对互斥字段、数组类型和必填字段给出逐项诊断，避免静默改义。

## BUG-007：旧版 spouse 兼容并未覆盖规格声明的值

- 位置：`程式/人物關係/view.js:216-223`、`程式/人物關係/view.js:291-299`
- 現象：规格声明旧版 `spouse.kind` 支持 `wife`、`husband`、`concubine`、`consort`、`other` 以及 `status: former`；程式只把 `husband` 转成 `wife`，`consort`／`other` 会被后续状态校验忽略并退化为普通「情人」关系。
- 可重现输入：`relation: spouse, kind: consort`；最终不会保留妾室／配偶语义，并产生状态无效警告。
- 建议：先定义旧字段到 v2 的明确迁移表；无法精确映射时保留原始 note 并显示兼容警告，不要静默降级为情人。

## BUG-008：QuickAdd 无法建立规格支持的婚姻路径

- 位置：`程式/增添關係.md:12-18`
- 現象：YAML 规格支持 `husband`／`wife` 作为路径段，可建立伯母、舅母、媳妇、女婿及配偶家系等姻亲路径；QuickAdd 的路径按钮没有这两个选项，用户只能手写 YAML。
- 影响：文档宣称的路径能力与主要录入流程不一致，复杂姻亲关系无法通过 QuickAdd 完成。
- 建议：增加 `husband`／`wife` 选项，并依据前一段关系提供合理的路径校验或提示。

## BUG-009：多师父场景会因去重丢失同门所属关系

- 位置：`程式/人物關係/view.js:845-850`
- 現象：同一人物在不同师父组中都是当前人物的同门时，`rows` 的 key 只包含人物、role、状态及 relative note，不包含 `discipleshipGroup`；第二个师门关系会被合并，最后只保留第一个师父组的 rank 和称谓。
- 可重现输入：当前弟子同时属于师父 A、师父 B，人物 X 同时属于 A、B；打开当前弟子页时，X 只显示一次，且称谓取决于资料遍历顺序。
- 建议：将师门组纳入显示身份，或在同一人物下合并多个师门称谓与排行，不能依赖遍历顺序决定结果。

## BUG-010：仅使用 kinship 大类时，反向关系退化为泛称

- 位置：`程式/人物關係/view.js:287-289`、`程式/人物關係/view.js:945-947`
- 現象：正向记录 `kinship: cousin` 会先按目标性别生成「堂兄弟／堂姊妹」等称谓；反向路径没有 `path`，最终走 `role: relative` 的默认分支，只显示「親屬」，丢失 cousin、branch 等已记录信息。
- 可重现输入：A 记录 `relation: kin, kinship: cousin, branch: maternal_aunt` 指向 B；A 页显示舅表兄弟或舅表姊妹，B 页显示 A 为「親屬」。
- 建议：为 kinship 大类实现独立的反向称谓函数，至少保留 kinship 与 branch；无法确定时显示可辨识的中性大类，而不是完全丢失语义。

## 修复结果

- BUG-001／002：移除未渲染的 callout 死码，统一由实际表格输出，读取 `deceased` 并兼容 `歿`。
- BUG-003／004：补正孙辈反向称谓；未收录的反向路径显示「亲属」并写入警告。
- BUG-005／008：QuickAdd 的请益保留 `note` 并移除无效的 `reverse_note`；亲属路径加入 `husband`／`wife` 及大类选项。
- BUG-006／007：加入逐笔 YAML schema 校验；旧版 `spouse.kind` 完成明确兼容映射并保留警告，不再静默变成情人。
- BUG-009／010：师门去重键加入师门组并在多师门时显示师父栏；`kinship` 反向保留大类与分支。
- 验证：`程式/人物關係/view.test.cjs` 9/9 通过；47 份人物笔记回放 102 行，0 个空称谓、0 个警告。
