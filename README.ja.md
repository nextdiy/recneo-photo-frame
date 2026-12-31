# [Recneo](https://recneo.com/ja/)

### 写真の白枠・EXIFフレーム・結合／分割・黒塗り・無劣化EXIF／C2PA削除まで、ブラウザ完結で使える無料スタジオ。

MIT License · README: [English](./README.md) · 日本語 · [한국어](./README.ko.md)

![Recneo フォトフレームスタジオ](./assets/preview.jpg)

## Recneo とは？

Recneo は、アプリをインストールしたり画像をサーバーへ送信したりせず、ブラウザだけで写真のフレーム加工、SNS 用レイアウト作成、スクショの黒塗り、EXIF・AI メタデータ管理ができる小さなオープンソースのウェブツールです。

SNS に写真を載せる前にシンプルな白枠や撮影データ入りの枠を付けたいだけなのに、既存のスマホアプリは画質が落ちたり、透かしが入ったり、基本的なレイアウトが有料サブスクになっていたりするのが煩わしくて作りました。

## フォトフレーム・白枠・35mmフィルム風フレーム

メインの [無料フォトフレームスタジオ](https://recneo.com/ja/photo-frame) では、7 種類のテンプレート（Minimal White・Classic EXIF・Cinematic 2.39:1・35mm Film・Editorial Mat・Frosted Glass・Gallery Print）から選んで、余白や比率を調整し、元の解像度のまま書き出せます。

用途に合わせて直接開ける専用ページも用意しています。Instagram 向けに切り抜きなしで余白を足せる [画像・写真に白枠を追加](https://recneo.com/ja/white-border)（`4:5`・`1:1`・`3:4`・`9:16`・元の比率に対応）、富士フイルム・ライカ・ソニー・RICOH GR・ハッセルブラッド・キヤノン・ニコン・スマホ等の撮影情報を自動表示する [EXIFフレーム作成](https://recneo.com/ja/exif-frame)、Kodak Portra 400・Ilford HP5・CineStill 800T などのネガ風黒枠を付けられる [35mmフィルム風フレーム作成](https://recneo.com/ja/film-frame) です。

写真に EXIF が残っている場合は、カメラ機種・レンズ・焦点距離・F値・シャッター速度・ISO をローカルで自動読み取りして余白に配置できます。フィルムのスキャン画像など EXIF がない写真でも、テキストを手入力して使えます。

## 画像結合・分割（グリッド／パノラマ）

複数枚のまとめ投稿や Instagram の連続スワイプ画像も、切り抜きなしで手早く作成できます。

- [画像結合・写真連結ツール](https://recneo.com/ja/combine-photos)：最大 20 枚の画像を横並び・縦連結・2〜4 列グリッドで 1 枚に結合。余白や白枠・透過背景（PNG/WebP）、単体回転・反転・ドラッグ並べ替え、Undo/Redo、書き出し時の EXIF 削除に対応しています。
- [画像分割・インスタ9分割／4分割サイト](https://recneo.com/ja/split-image)：1 枚の写真を `3×3`（9 分割）・`2×2`（4 分割）・`1×3` バナー・2 分割や、Instagram のシームレスな 2〜6 枚パノラマ（`4:5`・`3:4`・`1:1`・`9:16`）に高画質分割。ドラッグ構図調整、逆順採番、個別保存・一括 ZIP 保存、EXIF 削除に対応しています。

## EXIF・GPS・AI／C2PA メタデータ管理とスクショ黒塗り

メタデータは撮影設定の記録に役立つ一方、公開画像に GPS 座標や端末 ID、生成プロンプトが意図せず残ってしまうリスクもあります。

- [EXIF確認・編集ツール](https://recneo.com/ja/exif-editor)：全メタデータタグの検索・閲覧に加え、撮影日時・カメラ情報・撮影者・著作権をブラウザ内で直接編集できます。
- [EXIF削除ツール](https://recneo.com/ja/remove-exif)：JPEG・PNG・WebP から EXIF・GPS・XMP・IPTC・コメントを一括削除（複数枚の ZIP 保存対応）。
- [写真の位置情報・GPS削除](https://recneo.com/ja/remove-gps)：カメラやレンズの撮影設定を残したまま、緯度・経度・高度などの GPS 座標だけを消去できます。
- [AI画像メタデータ・C2PA確認＆削除ツール](https://recneo.com/ja/ai-metadata-remover)：C2PA 署名（JPEG APP11・PNG `caBX`・WebP C2PA）、IPTC `DigitalSourceType` AI タグ、Stable Diffusion / ComfyUI / Midjourney の PNG プロンプト、NovelAI のアルファチャンネル・ステルス情報を確認＆一括削除（カメラ EXIF 保持オプション・ZIP 保存対応）。
- [画像 黒塗り・モザイク・ぼかし加工](https://recneo.com/ja/redact-image)：スクリーンショット内の文字ブロックを自動検出してワンクリックで黒塗り・背景色消去。AI による復元を抑える不可逆塗りつぶしや幅ゆらぎ補正、顔・ナンバープレート隠し、書き出し時の EXIF・GPS・端末 ID 自動削除までローカルで完結します。

Canvas で再描画する簡易ツールとは異なり、EXIF 確認・編集、EXIF／GPS 削除、および通常の C2PA・メタデータ削除は JPEG・PNG・WebP のバイナリセグメントを直接書き換えるため、元の画素データや ICC カラープロファイル（`sRGB` / `Display P3`）を劣化させません。

## 写真がサーバーに送信されることはありますか？

ありません。画像処理はすべてブラウザ上の素の HTML・CSS と 5 本のバニラ JavaScript エンジン（`frame-studio.js`・`exif-engine.js`・`combine-engine.js`・`split-engine.js`・`redact-engine.js`）で完結しており、バックエンドサーバーもアカウント機能も画像保存先もありません。このリポジトリのコードを読むか、編集時にブラウザの Network タブを開けば、画像データが外部へ送信されないことを確認できます。

## 注意点・制約

フレーム加工・画像結合・画像分割・黒塗り加工は HTML5 Canvas 上で新しく画像を生成するため、JPEG で書き出す場合は指定した品質で再エンコードされます（無劣化で保存したい場合は PNG を選んでください）。元の画像データを再圧縮せず無劣化で処理するのは、独立した EXIF・GPS・メタデータ削除／編集ツールのみです（NovelAI のステルス情報消去を除く。PNG のアルファチャンネル画素を書き換えるため）。

すべてブラウザのメモリ上で処理する仕組み上、スマホ環境で高画素の写真を一度に大量処理すると、端末の空きメモリによる制限を受けることがあります。

対応形式は JPEG・PNG・WebP です。カメラの RAW ファイル（`.ARW`・`.CR3`・`.RAF`・`.DNG`）は事前に JPEG または PNG へ現像してから読み込んでください。

## ローカルで動かす

インストールやビルド手順は不要です。任意の静的サーバーでリポジトリのルートを配信するだけです。

    npx serve .

`npx serve .` を使うと、`/ja/white-border` や `/ja/redact-image`、`/ja/remove-exif` といった拡張子なしの URL がそのまま動きます。`python3 -m http.server 8000` を使う場合は、`.html` 付きのパスを直接開いてください。

## フィードバック

特定のカメラ機種で EXIF の表示がおかしい場合や、追加してほしいフィルム枠・レイアウト・メタデータ形式があれば、気軽に [Issue](https://github.com/nextdiy/recneo-photo-frame/issues) から教えてください。
