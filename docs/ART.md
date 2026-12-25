# 冬の多摩川から宇宙まで

> このページには後半の水域の画像と、最後の水域の内容が含まれます。

水面から少し上にカメラを置くと、建物の上半分よりも、反射や船の喫水線のほうが長く視界に入ります。そこで、曇った昼の府中を基準に、空の明るさ、岸の濡れ方、艇が触れた場所に残る泡をひとつの場面として調整しました。遠くへ行くほど景色は変わりますが、視点の基準はずっと白い1号艇です。

## 距離の約束

- 艇、建物、橋、地形は1単位を1 mとして設計しました。物理の走行可能幅と、堤防から対岸までの川幅は別々です。橋の全幅を縦画面に収めたいときも、航路の位置と観測距離を選んでいます。[橋・船・滝の寸法](../src/game/landmarks.ts)
- 府中では[競走水面の資料](https://www.boatrace-tamagawa.com/modules/datafile/?page=index_suimen)、[水面図](https://www.boatrace-tamagawa.com/uploads/cdn/banner/pr_banner/pc/data/20240406_kenkyu.pdf#page=8)、[スタンドの写真](https://stadiumreport.hatenablog.com/entry/2024/12/19/130342)と[所在地の地図](https://mapcarta.com/W111512921)を参考にしました。西側の稜線には[USGSのSRTMを含む標高タイル](https://github.com/tilezen/joerd/blob/master/docs/attribution.md)を用い、距離に伴う地球の丸みを補正しています。
- 水域を短い出走でつなぐため、陸地で隔てられた場所の間に架空の水路を置いています。実際の多摩川ボートレース場から川へは出られません。競走場の先の管理橋、ランドマーク間の移動距離、住宅の並び、航行する船の配置はゲーム用の設計です。個々の建物の測量や、ある時刻の気象・運航の再現はしていません。

## 艇と選手

[ボートの構造](https://boatrace.jp/owpc/pc/extra/enjoy/guide/jiten/30/y_253.html)と[フィン](https://www.boatrace.jp/owsp/sp/extra/enjoy/guide/jiten/28/y_232.html)を参照し、約2.90 × 1.34 mの滑走艇に船外機を付けました。旋回時にはチャインと外側の水しぶき、転覆時には底板とフィンが見えます。[プロペラ](https://www.boatrace.jp/owsp/sp/extra/enjoy/guide/level2/l2_03_03_02.html)は直径187 mm、ピッチ215 mmの2枚翼です。[右手で操舵し、左手でスロットルを操作する姿勢](https://www.boatrace.jp/owsp/sp/extra/enjoy/guide/jiten/26/y_218.html)と[ヘルメット](https://www.boatrace.jp/owsp/sp/extra/enjoy/guide/jiten/29/y_249.html)を基に、加速時の前傾、旋回中の荷重移動と着水の沈み込みを加えました。進化後の動力装置や艇は架空の設計です。

ガレージの拡大表示では、船体、船外機、選手を個別に回して、操作索、プロペラ、樹脂の光沢、縫い目を見られます。走行中の標準位置は艇の中心から後ろへ5.8 m、水面から2.12 mです。艇の横移動に追従し、高速域では少し引いて、先の障害物が見える範囲を確保します。[カメラの計算](../src/render/camera.ts)

近くのライバル艇には、1号艇と同じ船外機、操作索、ウェアを使っています。複数の艇が接近しても細部を保てるように、艇ごとの塗色と番号をまとめて指示し、1回で描画します。水面の反射と遠景では、輪郭と色を保った軽いモデルに切り替えます。[他艇の構築](../src/render/fleet.ts)

## 壊れた船の破片

壊したときに飛ぶ破片は、相手の材質に合わせて形と色を変えています。競艇艇や漁船からは樹脂の板、ゴンドラや宝船からは裂けた木材、岩と氷山からは岩と氷の塊が出ます。水上では着水して後ろへ流れ、宇宙では落ちずに散っていきます。爆発するのは燃料を積んだタンカーとはしけだけです。[破片](../src/render/wreckage.ts)

## 水と光

1. 大きな波は水域ごとに波長、向き、高さを変えます。船体と水面は同じ波の位相と移動船の引き波を参照します。小さなさざ波は周波数から合成し、遠くでは画素内で平均します。[波](../src/render/spectrum.ts)と[細波](../src/render/capillary.ts)
2. 水面を挟んで反転したカメラで、今見えている空、護岸、橋、船を描画します。水面での視線角と局所的な傾きで反射量を変え、水深、濁り、水中に沈んだ物体の深度で透過光を変えます。高画質では水面下を別に描きます。[水面の合成](../src/render/water.frag)
3. 他艇の航跡も船尾の通過点を記録します。船が曲がっても後方の波は元の位置に残り、横切る艇がその高さに合わせて傾きます。旋回方向、速度、着水、相手の通過を白波と飛沫に反映し、逆光では水滴の縁に光が回ります。浅瀬の色は両岸の形状から求めます。[引き波](../src/render/displacement.ts)、[白波の泡](../src/render/foam.ts)、[飛沫](../src/render/spindrift.ts)
4. 雲は手続き的に作った密度場から光学的な厚さを事前計算し、ゲーム内で視線、風、光源方向に合わせて散乱と透過を合成します。岸や街は奥行きのあるメッシュです。空や街を合成した一枚絵はありません。[空](../src/render/sky.frag)と[雲の計算](../scripts/clouds.cpp)
5. 船体の環境反射には艇の高さで更新するキューブマップ、日陰には影マップ、接触部には画面内の深度差を利用します。最後に露出を圧縮して、明るい水しぶきと暗い船外機の両方に階調を残します。WebGL 2で動作し、ハードウェアのレイトレーシングは使いません。[描画処理](../src/render/water.ts)と[最終合成](../src/render/finish.frag)

流体計算や分光測定が目的のシミュレーターではありません。たとえば反射面は局所的な傾斜でゆがめた平面です。大きな波の裏側や画面外の細かな遮蔽には誤差があります。

## 20水域を走る

各画像はブラウザで動かしたゲームの縦画面です。比較撮影では乱数を固定し、燃料を補充しています。通常プレイでは艇の強化や操舵によって見える船と通過時刻が変わります。

### 01–04　府中から東京湾

| 水域                    | 見どころと寸法の基準                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 01 多摩川ボートレース場 | 低い冬雲を映す静水面、段床の観客席、ピットと桟橋。[大時計の白針と黄針](https://www.boatrace.jp/owsp/sp/extra/enjoy/guide/jiten/05/y_026.html)は別々に動きます。係留艇は[ヤマハの和船](https://www.yamaha-motor.co.jp/marine/lineup/j-boat/w14-19/)を参考にしました。                                                                                                                                                                                                                                                        |
| 02 多摩川               | 河川敷に草と住宅が広がり、列車が鋼橋を渡ります。[京王線多摩川橋梁の現地記録](https://www.djq.jp/bridge_liblary/river_tama/tokyo_bridge_tama071_keiotamagawa.php)を基にトラスを組んでいます。                                                                                                                                                                                                                                                                                                                                |
| 03 羽田空港沖           | [D滑走路の断面](https://www.mlit.go.jp/koku/content/002006002.pdf#page=4)と[海面からの写真](https://commons.wikimedia.org/wiki/File%3AHaneda_Airport_D-Runway_seen_from_sea_surface.jpg)を参照。機体は[787-8級](https://www.boeing.com/content/theboeingcompany/us/en/commercial/787.html)の全長56.72 m、翼幅60.12 mです。[三面図と脚配置図](https://www.boeing.com/content/dam/boeing/v2/airports/acaps/787.pdf#page=156)を基に主脚の左右の間隔を9.80 m、前脚から主脚までを22.78 mとしています。塗装や上昇経路は架空です。 |
| 04 東京湾               | [東京港のふ頭配置](https://www.kouwan.metro.tokyo.lg.jp/documents/d/kouwan/port_of_tokyo_2026#page=11)を手がかりに、岸壁のクレーン、コンテナの列、係留船を重ねています。荷の寸法は[海上コンテナ仕様](https://www.hapag-lloyd.com/content/dam/website/downloads/press_and_media/publications/15211_Container_Specification_engl_Gesamt_web.pdf#page=4)と[タンクコンテナ仕様](https://www.nyk-trading.com/business/distribution_materials/specification.html)に基づきます。                                                   |

多摩川のスタンドは[施設ガイドのスタンド席・大時計](https://www.boatrace-tamagawa.com/modules/access/?page=index_facility)を参照し、屋外の段床とガラス越しの観覧席を分けました。[水上施設の寸法と向きの資料](https://www1.g-reiki.net/boatrace-toda/reiki_honbun/w596RG00000213.html)を基に、時計の文字盤は直径3 m、中心は護岸から4 m、水面から2.44 m。右端がスタートラインの延長に乗り、40 m手前のコース中央に正対します。[空中線の位置](https://www.boatrace.jp/owsp/sp/extra/enjoy/guide/jiten/08/y_053.html)は手前5 m・45 m・内側80 mと外側85 mです。[三角旗の色と大きさ](https://omurakyotei.jp/suimen/)を参考に、色つきの旗と白い旗を一対にしています。発走の手順やフライング判定はこのゲームにはありません。

### 05–08　橋の下から外洋へ

| 水域                  | 見どころと寸法の基準                                                                                                                                                                                                                                                             |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 05 東京の運河         | 芝浦の遊歩道と建物が水面に迫ります。[渚橋](https://www.city.minato.tokyo.jp/dourokyouryou/kankyo-machi/doro/kyouryou/29-nagisabashi.html)と[屋形船の船内・外観](https://yumemizuki.net/introduction/yumemizuki/)を参考にしました。                                               |
| 06 レインボーブリッジ | [首都高速の橋梁資料](https://www.shutoko.co.jp/activities/database/bridge/rainbow-bridge/)と[施工事例](https://www.tekken.co.jp/works/000608.html)を参照。橋長798 m、中央径間570 m、主塔高126 m。片方の主塔寄りを通る航路です。                                                  |
| 07 太平洋             | [須美寿島の海上保安庁資料](https://www1.kaiho.mlit.go.jp/kaiikiDB/kaiyo15-2.htm)と[気象庁の地形・写真](https://www.data.jma.go.jp/vois/data/tokyo/STOCK/souran_eng/volcanoes/067_sumisujima.pdf#page=1)から高さ136 mの岩峰を起こしました。長いうねりの間からクジラが浮上します。 |
| 08 ベネチア           | [リアルト橋](https://tour.venezia.it/it/venezia/cosa-vedere/dettagli/ponte-di-rialto)の径間28 m、アーチ高7.5 m。漆喰の傷み、扉の開き、柱廊、船着場、[ゴンドラ](https://visit.venice.it/things-to-do/how-gondolas-are-made)が近くを流れます。                                     |

#### 芝浦の夜景

橋桁の上を自動車が行き交い、下層の中央には[ゆりかもめ](https://www.yurikamome.co.jp/mechanism/vehicle/)が走ります。[車両の寸法資料](https://dl.ndl.go.jp/view/prepareDownload?contentNo=1&itemId=info%3Andljp%2Fpid%2F3526585#page=2)を基に1両を長さ8.5 m、幅2.47 m、6両編成にしました。主塔は冬季の温白色の照明を参考に、投光器が当たる位置と鉄骨の陰を分けました。ケーブルには[首都高速の照明更新資料](https://www.hido.or.jp/wp-content/uploads/2023/10/2310torikumi_shutoko.pdf#page=4)に合わせて152灯を配しています。

[橋の中央](https://www.djq.jp/bridge_liblary/river_asashio/tokyo_bridge_tokyoport001_rainbowbridge.php)と[東京タワー](https://hagitaka.work/radioatlas/sites/tokyo-tower/)の緯度経度から、2地点の水平距離を約2.98 kmとしました。鉄塔は[文化遺産オンラインの記録](https://online.bunka.go.jp/heritages/detail/206677)を参考に高さ333 m、脚の間隔80 mで組み、[展望台](https://www.tokyotower.co.jp/plan/towerpedia/)の高さと[冬の照明色](https://www.tokyotower.co.jp/lightup/)を反映しました。橋に対する航路の角度と、塔の手前に並ぶ街区の配置はゲーム用です。

### 09–12　乾いた岸から大瀑布へ

| 水域              | 見どころと寸法の基準                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 09 スエズ運河     | [運河庁の断面資料](https://www.suezcanal.gov.eg/English/Pages/FAQ.aspx)、[平和橋](https://www.jica.go.jp/english/overseas/egypt/activities/activity15.html)と[橋の写真](https://structurae.net/en/structures/suez-canal-bridge)を参考に、桁下70 mの斜張橋と、通航するコンテナ船の引き波を置きました。                                                                                                                                                                                                                                                                         |
| 10 ナイル川       | [ギザの大ピラミッド](https://egymonuments.gov.eg/en/monuments/the-great-pyramid)と[台地の遺構](https://giza.fas.harvard.edu/gizaintro/)を設定の基準にしました。クフ王の石積みは203段とし、[厚い石が使われた段の記録](https://gizamedia.rc.fas.harvard.edu/images/MFA-images/Giza/GizaImage/full/library/maragioglio_piramidi.pdf#page=17)と[カフラー王の外装石](https://www.si.edu/object/archives/components/sova-eepa-1973-001-ref8670)を参照しています。[旧河道の研究](https://www.nature.com/articles/s43247-024-01379-7)から着想した、台地に向かって走る架空の支流です。 |
| 11 アマゾン川     | [氾濫原の森の写真](https://commons.wikimedia.org/wiki/File%3AFloresta_de_v%C3%A1rzea.jpg)を参照。濁った褐色の水、板根、樹冠の下の蔓、倒木が作る陰影を分けました。                                                                                                                                                                                                                                                                                                                                                                                                             |
| 12 ナイアガラの滝 | [Niagara Parksの資料](https://www.niagaraparks.com/wp-content/uploads/2026/11/2026-27_NP_Study-Guide_EN_Digital.pdf#page=5)を基にした幅670 m、落差57 mの馬蹄形。水がせり出す縁から霧の中へ落ち、滝下で艇と水面が再び接します。滝の進入方向と続く急流は演出用です。                                                                                                                                                                                                                                                                                                            |

沿岸の釣り船は、[ヤマハの23フィート艇の寸法](https://www.yamaha-motor.co.jp/marine/lineup/boat/fast-23/spec.html)と[操船席やスターンロッカーの配置](https://www.yamaha-motor.co.jp/marine/webcatalog/pdf/fast23.pdf#page=3)を参考にしました。全長6.92 m、幅2.56 mの架空の船体を共通にし、後方が開いた操舵室の艇、巻き上げ機と魚箱を積んだ作業船、船外機2基のセンターコンソール艇に分けています。衝突判定は船体の寸法に合わせ、防舷材や船外機の張り出しを除きました。

東京湾、スエズ運河、バミューダの大型船は、[Sietas 178型の実船](https://www.cargo-vessels-international.at/CHARLOTTA_IMO9432232.pdf#page=2)と[主要寸法](https://www.confeeder.com/wp-content/uploads/sites/9/2017/02/DATA-ELYSEE.pdf#page=1)を参考にしています。全長168.11 m、幅26.8 m、深さ14 mとし、荷の量と喫水を変えました。船尾には[自由降下式救命艇](https://www.dewolfmaritime.com/app/uploads/2021/03/Datasheet-freefall-lifeboat-with-davit-system.pdf#page=1)があります。衝突できる小型タンカーの基準は[沿岸船の船舶資料](https://www.kimheng.com.sg/wp-content/uploads/2025/02/MarineAssetProfile2024.pdf#page=31)にある30.48 × 9.14 mです。船名と塗装はオリジナルです。

### 13–16　氷、嵐、古代の海と溶岩

| 水域                        | 見どころと参照先                                                                                                                                                                                                                                  |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 13 南極海                   | [オーストラリア南極局の氷山資料](https://www.antarctica.gov.au/about-antarctica/ice-and-atmosphere/sea-ice/pack-ice/icebergs/)に見られる卓状の輪郭、割れ目、波に削られた裾と背後の雪山。                                                          |
| 14 バミューダトライアングル | [NOAAの水上竜巻の解説](https://oceanservice.noaa.gov/facts/waterspout.html)を参考にした雲底から水面までの渦、雨、飛沫、傾いた貨物船。「画面の揺れを抑える」で稲光を抑えられます。                                                                 |
| 15 古代の海                 | [首長竜の骨格と4枚のひれ](https://www.nhm.ac.uk/discover/what-is-a-plesiosaur.html)、[プテラノドンの翼と頭骨](https://www.amnh.org/explore/news-blogs/pteranodon-longiceps)を参考にしています。時代、植生、生物の組み合わせには創作が含まれます。 |
| 16 溶岩の川                 | [USGSによる流路の俯瞰写真](https://www.usgs.gov/media/images/kilauea-volcano-lava-flowing-around-channel-islands)から、冷えて割れた表皮の下だけが明るく露出する様子を組み立てました。                                                             |

### 17–20　遠くの光

天体は画面上のピクセル数を固定せず、カメラの各視線と球、回転楕円体、環の平面との交差を計算します。球の視直径は半径を R、観測点から中心までの距離を D として **2 asin(R/D)** です。観測点と天体の向きは作品用に選定し、その位置での見かけの大きさを使います。[観測位置と姿勢](../src/render/orbits.ts)

| 水域              | 位置と描画                                                                                                                                                                                                                                                                                                                                                       |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 17 天の川         | [地球](https://science.nasa.gov/earth/facts/)の平均半径6,371 km、観測高度12,000 km、視直径約40.58°。航路の真下に広がる高さです。雲の層を高度9 km、大気の上端を100 kmとして、視線が大気を通る長さに沿って光の散乱を積分します。月の位置は地心から384,400 kmの軌道上です。近くの衛星の参考は[JAXAの「きずな」](https://www.jaxa.jp/press/2007/11/20071128_sac_kizuna.pdf#page=3)です。         |
| 18 土星の環       | 中心まで132,600 km、赤道半径60,268 km、極半径54,364 km。赤道方向の直径は約54.07°です。A環の上、環の面から約3°の高さを飛びます。[環の半径](https://nssdc.gsfc.nasa.gov/planetary/factsheet/satringfact.html)と[ボイジャー2号の恒星掩蔽観測](https://pds-rings.seti.org/voyager/pps/profiles.html)を使用。5 km間隔の紫外線の光学的厚さから環の透過率を作り、可視光での色と影、それより細かい縞は近似しています。               |
| 19 ブラックホール | 非回転の天体から半径方向に78 GM/c²離れた静止観測者を想定。光の軌道方程式を数値積分し、星の偏向、捕獲、降着円盤を複数回横切る像を計算します。[可視化の参考](https://science.nasa.gov/svs/black-hole-accretion-disk-visualization/)、[数値表を使う描画法](https://ebruneton.github.io/black_hole_shader/paper.pdf#page=5)、[軌道の計算](../src/render/geodesic.ts)。航路の下を流れるガスは創作です。 |
| 20 宇宙の果て     | [M31](https://science.nasa.gov/photojournal/amazing-andromeda-galaxy/)まで250万光年、モデル上の外縁の直径26万光年。[天球上の位置](https://science.nasa.gov/asset/hubble/andromeda-galaxy-m31-wide-field-image/)に合わせ、円盤と塵を傾けています。銀河の外縁の定義によって直径は変わります。航路の下の銀河の円盤は創作です。                                                                      |

地球の地表にはNASAの[Blue Marble](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/base-topography/)、夜景には[Black Marble](https://science.nasa.gov/earth/earth-observatory/earth-at-night/maps/)、雲の密度には[Solar System Scope](https://www.solarsystemscope.com/textures/)を用いています。季節や撮影年の異なる観測を統合した描画です。明るい星は[HEASARCのBSC5P](https://heasarc.gsfc.nasa.gov/W3Browse/all/bsc5p.html)の9,096件から座標、明るさ、色指数を取り、淡い星、星雲、暗黒帯の分布は補っています。

宇宙の航路と隕石、天体が見える順番はフィクションです。溶岩の川の終わりで水面が途切れ、そこから先は宇宙空間を飛びます。短い航行で惑星間を飛んだように見せるため、星空を残して別の観測地点に切り替えます。地球は水域の終わりで足元へ過ぎ去り、土星には約3.6倍の距離から近づきます。この移動の速さもフィクションです。

## 再撮影とデータの出所

通常のビルドでは加工済みのデータを読み込みます。元データの権利表記、URL、加工内容、恒星の取得クエリは[環境素材のクレジット](../public/licenses/environment.txt)にまとめました。岩、コンクリート、漆喰の表面には[Poly HavenのCC0素材](https://polyhaven.com/license)を使用しました。資料の写真は形と寸法の調査用です。

- ブラウザでの画面確認は `npm run capture -- review high title,garage,0:11,5:100,16:9 phone 1` で行えます。撮影先は `output/review/` です。水域指定は0始まりの番号と水域に入ってからの距離（m）です。位置は1物理ステップの範囲で前後します。
- 雲の再計算は [clouds.cpp](../scripts/clouds.cpp) 冒頭のコマンドを使います。地形は [relief.ts](../scripts/relief.ts) で `output/elevation/` の4枚のHGT圧縮ファイルを変換します。
- 恒星データは `node --import tsx scripts/catalog.ts BSC5P.xml`、環のデータは `node --import tsx scripts/rings.ts PS1P01.TAB` で再生成できます。元ファイルは各配布元から入手できます。
- 日本語の追加時は [subset-font.py](../scripts/subset-font.py) でフォントを再生成し、`python3 scripts/subset-font.py --check` で文字の不足を調べます。不足は `npm test` でも検出します。
