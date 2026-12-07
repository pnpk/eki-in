# 駅員の1日

駅の断面を舞台に、駅員として始発から終電までの1日（15分）を過ごすブラウザゲームです。

```sh
npm install
npm run dev     # 開発サーバー（F キーで 10 倍速）
npm test
npm run build
```

## 3D モデル

| ファイル | 元データ | 作り方 |
|---|---|---|
| `src/assets/train_lead.glb`, `train_middle.glb` | `assets/source/train_mini.stl`（Shapr3D で作成、1/100） | `blender -b --python tools/build_train.py -- assets/source/train_mini.stl src/assets` |
| `src/assets/people.glb`, `people_atlas.jpg` | Citizen NPC Pack 1（下記） | `blender -b --python tools/build_people.py -- <ダウンロードした glb> src/assets` |

詳しくは `assets/models/README.md` を見てください。

## クレジット

乗客のモデルは次の作品をもとにしています。

- "[Citizen NPC Pack 1 Character Lowpoly Mobile](https://sketchfab.com/3d-models/citizen-npc-pack-1-character-lowpoly-mobile-711ee48bcf80426bbf98ad01e1b9da1c)" by [00amza](https://sketchfab.com/00amza)
- ライセンス: [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/)
- 加工: 頭と体を1つにまとめ、腕を下ろし、身長を 0.92 倍にし、28 枚のテクスチャを 1 枚の画像にまとめて縮小しました。元のファイルはリポジトリに含めていません（Sketchfab から glTF 形式でダウンロードできます）。
