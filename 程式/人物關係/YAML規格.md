---
title: kith v2 YAML 規格
---

# kith v2 YAML 規格

`kith` 是關係記錄清單。每筆記錄必須有 `person` 和 `relation`；`person` 優先使用指向人物筆記的 Wiki 連結。若對象尚無人物頁，可暫用純文字名稱；不要為路徑中的未出場中間人物建立筆記。

## 關係分類

### 親屬（kin）

完整路徑用 `path`；來源只確認大類時用 `kinship`，兩者至多一個。路徑由目前人物出發。手足詞必須明確指出性別與長幼：`elder_brother`（兄）、`younger_brother`（弟）、`elder_sister`（姊）、`younger_sister`（妹）。其他血親段可用 `father`、`mother`、`son`、`daughter`；婚姻段可用 `husband`、`wife`，表示前一位親屬的配偶。舊版 `brother`／`sister` 僅為遷移相容值，新資料不得使用；應按記錄中的 `seniority` 轉為 elder／younger，若缺少長幼則補明確資料後再遷移。

```yaml
kith:
  - person: "[[人物/祖父]]"
    relation: kin
    path: [father, father]
    nature: biological
  - person: "[[人物/表兄]]"
    relation: kin
    kinship: cousin
    branch: maternal_aunt
  - person: "[[人物/姑丈]]"
    relation: kin
    path: [father, sister, husband]
  - person: "[[人物/嫂嫂]]"
    relation: kin
    path: [elder_brother, wife]
  - person: "[[人物/媳婦]]"
    relation: kin
    path: [son, wife]
  - person: "[[人物/妻子]]"
    relation: kin
    path: [wife]
```

常見姻親路徑會顯示書面稱謂：`[father, elder_brother, wife]` 為伯母、`[father, younger_brother, wife]` 為嬸母、`[mother, elder_brother, wife]`／`[mother, younger_brother, wife]` 為舅母、`[mother, elder_sister, husband]`／`[mother, younger_sister, husband]` 為姨丈；`[elder_sister, husband]` 為姐夫、`[younger_sister, husband]` 為妹夫、`[daughter, husband]` 為女婿。配偶及姻親稱謂依對方 `gender` 選擇；未知性別時使用中性稱呼。`歿: true` 時稱謂可加「已故」標記。

配偶家系也可繼續接路徑，例如 `[husband, father]`、`[husband, mother]` 為公公、婆婆；`[wife, father]`、`[wife, mother]` 為岳父、岳母。長幼不能從既有段落確認時（例如大伯／小叔、大舅子／小舅子），輸出會列出可能稱謂，不猜排行。稱謂表採常見書面用法；各地口語異稱、對外敬稱與自稱不自動生成，請用 `note` 明確記錄。

`kinship` 可為 `grandparent`、`grandchild`、`uncle_aunt`、`cousin`、`nephew_niece`、`sibling`、`parent`、`child`、`sibling_in_law`、`parent_in_law`、`child_in_law`、`other_in_law`、`other`。姻親只知大類時使用 `_in_law` 值；已知具體關係則優先記錄 `path`。`branch` 可為 `paternal_uncle`、`paternal_aunt`、`maternal_uncle`、`maternal_aunt`、`unknown`。`nature` 可為 `biological`、`adoptive`、`step`、`foster`、`unknown`；省略表示未特別標註。

### 婚姻、情愛、結義

```yaml
kith:
  - person: "[[人物/配偶]]"
    relation: spouse
    kind: wife
    status: current
  - person: "[[人物/情人]]"
    relation: lover
  - person: "[[人物/義兄]]"
    relation: sworn
    role: sibling
    seniority: older
```

`spouse.kind` 為 `wife`、`husband`、`concubine`、`consort`、`other`；`status` 為 `current` 或 `former`。`sworn.role` 為 `parent`、`sibling`、`child`。`seniority` 為 `older` 或 `younger`；`rank` 為正整數或 `last`，只用於可排序的手足／子女組。所有類型可用 `note` 和 `reverse_note`；空欄位省略。對 `kin.path`，系統會按支援的路徑與人物性別推導反向稱呼；`reverse_note` 可覆寫推導結果。例如 `[elder_brother, son]` 在原人物頁顯示「姪子」，反向在該姪子頁依性別顯示「叔父」或「姑母」。

## 校驗與推導

- `path` 只描述關係；未建檔的中間節點不會成為人物節點。
- 只有從既有明確關係連通的圖路徑才能推導親屬，不以稱謂文字反推事實。
- 明確 YAML 優先於推導；路徑、大類互相矛盾時顯示警告，不能靜默覆蓋。
- 不重複寫入反向關係或推導關係。
- `nature` 描述整段親屬路徑，不表示每一段都具有相同性質的證據。

稱謂整理參照[漢語親屬系統](https://zh.wikipedia.org/wiki/漢語親屬系統)、[中国人亲戚关系图表](https://www.bsu.by/upload/pdf/374703.pdf)與[中国主要亲属关系简表](https://zdic.net/ts/2019/05/15.html)。這些表的地域和書面用語不完全相同，因此規格採可辨識的常用稱謂，遇到排行或地域差異時保留歧義，並支援 `note` 覆寫。百度百科指定頁面目前無法直接讀取；漢典頁面列其為參考來源之一。
