---
title: 任务交接单（HANDOFF）
---
# 任务交接单（HANDOFF）

## 1. 任务目标与验收口径
- 目标：改进根目录 `new.md`，对照全库现有代码核验清单进度并继续未完成工作。
- 验收标准：进度条目有源码依据；新增回归测试验证剩余核心场景；最新测试通过；在 Obsidian 实际页面验证门派和组织渲染后才考虑移除旧视图。

## 2. 已完成改动
- `new.md`：将两批工作改写为完成／部分完成／待确认／部分验收状态，并记录实测结果和剩余动作。
- `程式/所屬人物/view.js`：移除 Dataview custom view 中不可用的 `require("obsidian")`；改用 Dataview 原生 `dv.el()` 输出成员树，保持提示逻辑。
- `程式/所屬人物/view.test.cjs`：增加 former、循环师徒、多角色与 alias、同代 rank 排序断言；确保测试不会依赖 `require("obsidian")`。
- 两个模板与 9 个门派／组织页面调用共享 view；本次未改页面调用点。
- 旧视图仍存在并保留为迁移参考；未删除。

## 3. 已验证状态
- 已运行 `node --test '程式/所屬人物/view.test.cjs' '程式/人物關係/view.test.cjs'`：15/15 通过。
- 迁移源码核对：6 个门派页面、3 个组织页面和两个模板均调用 `dv.view("程式/所屬人物", ...)`。
- Obsidian CLI 实际打开 `門派/玄教.md` 与 `組織/天道閣.md`；阅读视图均显示成员，天道阁角色显示正常。
- 玄教当前阅读视图 DOM 汇总为 4 个列表、14 个列表项，确认嵌套列表层级实际输出。
- 初次实际渲染发现 `Cannot find module 'obsidian'`，已移除该运行时依赖；重新加载 Dataview 后页面恢复，`obsidian dev:errors` 为 `No errors captured`。
- `node --test '程式/所屬人物/view.test.cjs' '程式/人物關係/view.test.cjs'`：15/15 通过。
- 最后一轮 `git diff --check` 已通过。

## 4. 下一步立刻执行
1. 再运行 `git diff --check` 和 15 项相关测试，确认收尾状态。
2. 可用实际无成员的示例页面验证空列表，但不要覆盖或临时修改用户资料；无安全测试数据时，保留为空列表／诊断提示待验证。
3. 在 `new.md` 记录最终检查结果；旧视图继续保留，除非空列表与诊断提示也完成验收。

## 5. 关键约束与已排雷事项
- 工作区原先有多项用户改动及未跟踪文件；不要还原、重置或整理无关文件。
- `new.md`、`程式/所屬人物/view.js`、`view.test.cjs`、README 和根目录其他新文件在任务开始时均未跟踪；不要假设已有提交。
- Dataview 0.5.68 自定义 view 由 `new Function("dv", "input", contents)` 执行，不提供 `require("obsidian")`；通过 `dv.el()` 输出可正常使用 Dataview 渲染链路。
- “组织模板错误标题”没有可验证目标：模板与门派模板都使用动态 `this.title` / `this.aliases`，不得猜测并改成固定名称。
- 实际只验证了一个门派页和一个组织页；空列表及诊断提示行为尚未在 Obsidian 页面手动验证。
