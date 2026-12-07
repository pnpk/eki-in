# 3D モデル

ゲームが読むファイルは `src/assets/` にあります（スクリプトに読み込まれて 1 つの JS にまとまります）。

| ファイル | 中身 |
|---|---|
| `train_lead.glb` | 先頭車（運転台つき）。最後尾には Y 軸で 180° 回して使う |
| `train_middle.glb` | 中間車（先頭車の後ろ半分を鏡に映して前半分にしたもの） |
| `people.glb` | 乗客 14 人（`Citizen_01`〜`Citizen_14`）。マテリアルなし |
| `people_atlas.jpg` | 乗客の色（14 人ぶん 28 枚を 1 枚にまとめた 2048×1024） |

`preview/` は確認用のレンダリング画像です。

## 電車

元データ: `../source/train_mini.stl`（Shapr3D で作成、1/100 スケール、1 両 6.9 m）
再生成: `blender -b --python tools/build_train.py -- assets/source/train_mini.stl src/assets`

- 4 両編成: 先頭車・中間車・中間車・後ろ向きの先頭車。車両中心は ±3.6 m・±10.8 m
- Y が上、車両の長さ方向が X、1 単位 = 1 m。原点は車両の中心のレール面（床は 1.1 m 上）
- 左側面（+Z）の扉は元の STL の扉部品そのもの。右側面は元が彫り込みだけなので、壁に開口を切り、左の扉を鏡に映して入れている
- 扉は片開き 1 枚。名前は `Door_<側><番号>_<A|B>`（L = +Z 側、番号は +X 側から 1〜4）
  - 開け方: 車内側へ 0.13 m 引き込んでから、`A` は +X、`B` は -X へ 0.5 m 滑らせる
- 窓の奥と扉の窓にはガラス、車内には暗い内張りを入れている（開いた扉の奥が暗く見える）
- 台車・車輪・帯（`Stripe`）・前照灯・尾灯・幌はスクリプトで足したもの
- マテリアル: `Body` `Stripe` `Glass` `Door` `Under` `Rubber` `Interior` `Headlight` `Taillight`

## 乗客

元データ: "Citizen NPC Pack 1 Character Lowpoly Mobile" by 00amza（CC BY 4.0）
https://sketchfab.com/3d-models/citizen-npc-pack-1-character-lowpoly-mobile-711ee48bcf80426bbf98ad01e1b9da1c

再生成: `blender -b --python tools/build_people.py -- <ダウンロードした glb> src/assets`

- 頭と体を 1 つのメッシュにまとめ、足もとを原点に、+Z（カメラ側）を向けている
- 骨組みがないので、肩を中心に腕の頂点を回して A ポーズから腕を下ろしている
- 身長は 0.92 倍（1.65〜1.77 m）
- テクスチャは glb に入れず別の JPEG にしている（ページの CSP で確実に読めるように data URL の画像として読む）
