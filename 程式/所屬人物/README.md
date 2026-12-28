---
title: 所屬人物
---
# 所屬人物

門派與組織共用的人物列表視圖。

## 載入

門派頁：

```dataviewjs
await dv.view("程式/所屬人物", { folder: "門派" });
```

組織頁：

```dataviewjs
await dv.view("程式/所屬人物", { folder: "組織" });
```

`folder` 省略時，視圖會按目前筆記的第一級目錄識別 `門派` 或 `組織`。顯式傳入優先於自動識別。

## 資料特徵

- `門派` 使用 `affiliation.type: sect`，支援 `generation` 和 `rank` 排序。
- `組織` 使用 `affiliation.type: organization`，按人物名稱排序。
- `role` 可為文字或文字清單，`alias` 可指定列表展示名稱。
- `status: former` 不列入現任人物列表。
- affiliation 的未知類型、錯誤格式、無效連結會顯示資料提示，不再靜默消失。
- 師徒關係按穩定順序建立樹；同一人物有多位可連接師父時，保留排序後第一位並提示。

`程式/門派人物.md` 和 `程式/組織人物.md` 保留作舊版遷移參考，新頁面不要再載入。
