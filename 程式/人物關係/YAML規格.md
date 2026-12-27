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

常見姻親路徑會顯示書面稱謂：`[father, elder_brother, wife]` 為伯母、`[father, younger_brother, wife]` 為嬸母、`[mother, elder_brother, wife]`／`[mother, younger_brother, wife]` 為舅母、`[mother, elder_sister, husband]`／`[mother, younger_sister, husband]` 為姨丈；`[elder_sister, husband]` 為姐夫、`[younger_sister, husband]` 為妹夫、`[daughter, husband]` 為女婿。配偶及姻親稱謂依對方 `gender` 選擇；未知性別時使用中性稱呼。對方人物頁的 `deceased: true` 會在關係表稱謂後加「（已故）」。未填 `deceased` 時相容舊欄位 `歿`；明填 `false` 優先。

配偶家系也可繼續接路徑，例如 `[husband, father]`、`[husband, mother]` 為公公、婆婆；`[wife, father]`、`[wife, mother]` 為岳父、岳母。長幼不能從既有段落確認時（例如大伯／小叔、大舅子／小舅子），輸出會列出可能稱謂，不猜排行。稱謂表採常見書面用法；各地口語異稱、對外敬稱與自稱不自動生成，請用 `note` 明確記錄。

`kinship` 可為 `grandparent`、`grandchild`、`uncle_aunt`、`cousin`、`nephew_niece`、`sibling`、`parent`、`child`、`sibling_in_law`、`parent_in_law`、`child_in_law`、`other_in_law`、`other`。姻親只知大類時使用 `_in_law` 值；已知具體關係則優先記錄 `path`。`branch` 可為 `paternal_uncle`、`paternal_aunt`、`maternal_uncle`、`maternal_aunt`、`unknown`。`nature` 可為 `biological`、`adoptive`、`step`、`foster`、`unknown`；省略表示未特別標註。

### 婚姻、情愛、結義

```yaml
kith:
  - person: "[[人物/配偶]]"
    relation: lover
    status: wife
  - person: "[[人物/情人]]"
    relation: lover
  - person: "[[人物/義兄]]"
    relation: sworn
    role: sibling
    seniority: older
```

`lover.status` 可為 `wife`（妻子／丈夫）、`concubine`（小妾／相公）或 `lover`（情人）。舊資料中的 `spouse.kind`（`wife`、`husband`、`concubine`、`consort`、`other`）與 `status`（`current` 或 `former`）仍可讀取。`sworn.role` 為 `parent`、`sibling`、`child`。`seniority` 為 `older` 或 `younger`；`rank` 為正整數或 `last`，只用於可排序的手足／子女組。所有類型可用 `note` 和 `reverse_note`；空欄位省略。對 `kin.path`，系統會按支援的路徑與人物性別推導反向稱呼；`reverse_note` 可覆寫推導結果。例如 `[elder_brother, son]` 在原人物頁顯示「姪子」，反向在該姪子頁依性別顯示「叔父」或「姑母」。

舊版 `spouse.kind` 的 `wife`、`husband` 按 `lover.status: wife` 讀取，`concubine` 按妾室讀取。`consort` 暫按妾室、`other` 或未能判別的值按「配偶」顯示，並提示相容處理。`status: former` 在雙方各自顯示前任稱謂。手填 `note`、`reverse_note` 分別優先於正向、反向稱謂；視圖不會改寫舊資料。

### 師門（discipleship）

師徒關係使用獨立的 `discipleship`，不要以 `kin` 或 `parent` 代替。建議只在弟子頁記一筆，讓關係視圖自動反向顯示師父頁的弟子：

```yaml
kith:
  - person: "[[人物/崔采婷]]"
    relation: discipleship
    role: master
    rank: 3
```

`role: master` 表示目前人物是弟子、對方是師父；`role: disciple` 可在需要明確從師父頁記錄時使用。師門顯示固定先列師父，再列有 `rank` 的弟子，最後列無 `rank` 的弟子；同一排序層內使用注音排序。弟子頁以當前人物的 rank 作參照，較小 rank 的同門顯示「師兄／師姊」，較大 rank 的同門顯示「師弟／師妹」，同組最前／最末再分別顯示「大師兄／大師姊」與「小師弟／小師妹」。師父頁沒有當前弟子 rank，則使用「大弟子、二弟子、三弟子、小弟子」等絕對排行。未確認排行時顯示一般師門弟子。不要把「玄教三代弟子排行第七」直接填成某位師父的 `rank: 7`，除非原文同時確認兩者是同一排序組。

### 單向請益（learning）

只請教過、旁聽過或學過某人的技藝，但沒有正式拜師時，使用人物頁自己的 `learning`，不要寫入 `kith`。它只在當前人物頁顯示，不建立反向關係，也不使用 `rank`：

```yaml
learning:
  - person: "[[人物/玄玄子]]"
    note: 曾向其請教陣法
```

可用 `note` 說明請教或學習內容。此為單向人物履歷，不代表對方承認師徒關係。

## 校驗與推導

- `path` 只描述關係；未建檔的中間節點不會成為人物節點。
- 只有從既有明確關係連通的圖路徑才能推導親屬，不以稱謂文字反推事實。
- 明確 YAML 優先於推導。缺少必要欄位、同時填入 `path` 和 `kinship`、路徑不是非空陣列或使用不支援的親屬詞時，會標明來源頁和記錄序號，整筆不參與正反向推導。
- 未收錄反向稱謂的複合路徑會顯示「親屬」及原路徑提示；可填 `reverse_note` 指定稱謂。只填大類時，祖孫、叔姪、姻親長幼等按方向互換。堂親與姨表分支不變，姑表和舅表互換。
- 同一人物若同屬多個師門，各師門獨立列出並計算排行。表格有多個師門時才加「師父」欄。
- 不重複寫入反向關係或推導關係。
- `nature` 描述整段親屬路徑，不表示每一段都具有相同性質的證據。
- `discipleship` 的 `rank` 只在同一位師父的弟子組內排序；同一組不可重複使用相同排行。

稱謂整理參照[漢語親屬系統](https://zh.wikipedia.org/wiki/漢語親屬系統)、[中国人亲戚关系图表](https://www.bsu.by/upload/pdf/374703.pdf)與[中国主要亲属关系简表](https://zdic.net/ts/2019/05/15.html)。這些表的地域和書面用語不完全相同，因此規格採可辨識的常用稱謂，遇到排行或地域差異時保留歧義，並支援 `note` 覆寫。百度百科指定頁面目前無法直接讀取；漢典頁面列其為參考來源之一。
