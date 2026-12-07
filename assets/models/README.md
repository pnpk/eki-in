# 3D モデル

| ファイル | 中身 |
|---|---|
| `train_lead.glb` | 先頭車（運転台つき）。最後尾には Y 軸で 180° 回して使う |
| `train_middle.glb` | 中間車（両端に貫通路、パンタグラフつき） |
| `preview/` | 確認用のレンダリング画像 |

元データ: `../source/train_body.stl`（Shapr3D で作成、1/100 スケール）
再生成: `blender -b --python tools/build_train.py -- assets/source/train_body.stl $PWD/assets/models`

## 扉と窓

扉と窓は、元の STL の形をそのまま切り出して複製したものです（作り直していません）。

- 窓・扉とも、元の左側面（STL の -x 側）にあるものを使っています
- 右側面は左側面の鏡像です。元の右側面の扉は溝が彫ってあるだけで、開閉できる作りではないためです
- 扉は元の扉パネルを中央の合わせ目で 2 枚に分けたもので、閉じた見た目は原物と同じです
- 比較用の画像: `preview/door_closeup.png`（加工後）、`preview/door_closeup_original.png`（原物）

## 座標と大きさ（three.js でそのまま使える形）

- Y が上、車両の長さ方向が X、1 単位 = 1 m（実物大の約 19.5 m）
- 原点は車両の中心、高さ 0 がレール面
- 先頭車の運転台は +X 側
- 連結するときの間隔は約 0.3 m（貫通路の幌のぶん）

## ドア（駆け込み乗車の演出用）

ドアは片側 4 か所 × 両開き。1 枚ずつ別のノードになっています。

- 名前: `Door_<側><番号>_<A|B>`（例: `Door_L2_A`）
  - 側: `L` = +Z 側、`R` = -Z 側
  - 番号: 運転台側から 1〜4
- 開け方: `A` を +X へ、`B` を -X へ、それぞれ約 0.65 m 動かす（戸袋の壁の中へ隠れる）

```ts
const car = (await loader.loadAsync('/models/train_lead.glb')).scene;
const doors: THREE.Object3D[] = [];
car.traverse((o) => { if (o.name.startsWith('Door_L')) doors.push(o); });
const closedX = new Map(doors.map((d) => [d, d.position.x]));
function setDoorOpen(t: number) { // 0 = 閉, 1 = 開
  for (const d of doors) {
    const dir = d.name.endsWith('_A') ? 1 : -1;
    d.position.x = closedX.get(d)! + dir * 0.65 * t;
  }
}
```

## マテリアル

`Body`（銀）、`Stripe`（緑の帯）、`Glass`、`Door`、`Seat`、`Under`（台車・床下）、`Rubber`（幌）、`Pantograph`、
`Headlight` と `Taillight`（発光）。路線の色を変えるときは `Stripe` の色だけ差し替える。
