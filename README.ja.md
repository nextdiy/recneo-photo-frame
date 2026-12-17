# [Recneo](https://recneo.com/ja/)

### 写真に白枠・EXIFフレーム・35mmフィルム風フレームを付けられる、ブラウザ完結の無料スタジオ。

MIT License · README: [English](./README.md) · 日本語 · [한국어](./README.ko.md)

![Recneo フォトフレームスタジオ](./assets/preview.jpg)

## Recneo とは？

Recneo は、アプリをインストールしたり画像をサーバーへ送信したりせず、ブラウザだけで写真のフレーム加工と EXIF 管理ができる小さなオープンソースのウェブツールです。

SNS に写真を載せる前にシンプルな白枠や撮影データ入りの枠を付けたいだけなのに、既存のスマホアプリは画質が落ちたり、透かしが入ったり、基本的なレイアウトが有料サブスクになっていたりするのが煩わしくて作りました。

## フォトフレーム・白枠・35mmフィルム風フレーム

メインの [無料フォトフレームスタジオ](https://recneo.com/ja/photo-frame) では、7 種類のテンプレート（Minimal White・Classic EXIF・Cinematic 2.39:1・35mm Film・Editorial Mat・Frosted Glass・Gallery Print）から選んで、余白や比率を調整し、元の解像度のまま書き出せます。

用途に合わせて直接開ける専用ページも用意しています。Instagram 向けに切り抜きなしで余白を足せる [画像・写真に白枠を追加](https://recneo.com/ja/white-border)（`4:5`・`1:1`・`3:4`・`9:16`・元の比率に対応）、富士フイルム・ライカ・ソニー・RICOH GR・キヤノン・ニコン・スマホ等の撮影情報を自動表示する [EXIFフレーム作成](https://recneo.com/ja/exif-frame)、Kodak Portra 400・Ilford HP5・CineStill 800T などのネガ風黒枠を付けられる [35mmフィルム風フレーム作成](https://recneo.com/ja/film-frame) です。

写真に EXIF が残っている場合は、カメラ機種・レンズ・焦点距離・F値・シャッター速度・ISO をローカルで自動読み取りして余白に配置できます。フィルムのスキャン画像など EXIF がない写真でも、テキストを手入力して使えます。

## EXIF確認・編集とメタデータ削除

EXIF 情報は撮影設定を振り返ったりフレームに表示したりする分には便利ですが、自宅周辺などの GPS 位置情報がそのまま入った写真を公開してしまうリスクもあります。

すでにブラウザ内で EXIF バイナリを読み取れる仕組みがあるため、全タグの検索・閲覧や撮影日時・カメラ情報・著作権の書き換えができる [EXIF確認・編集ツール](https://recneo.com/ja/exif-editor) も併設しています。

投稿前にまとめてクリーンにしたいときは [EXIF削除ツール](https://recneo.com/ja/remove-exif)（EXIF・GPS・XMP・IPTC を一括削除、複数枚の ZIP 保存にも対応）、カメラやレンズの設定は残したまま座標だけを消したいときは [写真の位置情報・GPS削除](https://recneo.com/ja/remove-gps) を使えます。

Canvas で再描画する簡易ツールとは異なり、EXIF 編集・削除ツールは JPEG や PNG のバイナリセグメントを直接書き換えるため、元の画素データや ICC カラープロファイル（sRGB / Display P3）を劣化させません。

## 写真がサーバーに送信されることはありますか？

ありません。処理はすべてブラウザ上の素の HTML・CSS と 2 本のバニラ JavaScript ファイル（`frame-studio.js` と `exif-engine.js`）で完結しており、バックエンドもアカウント機能もアクセス解析スクリプトもありません。このリポジトリのコードを読むか、利用中にブラウザの Network タブを開いておけば、外部通信が一切発生しないことを確認できます。

## 注意点・制約

フレーム加工は HTML5 Canvas 上で新しく画像を生成するため、JPEG で書き出す場合は指定した品質で再エンコードされます（無劣化で保存したい場合は PNG を選んでください）。元の画像データを再圧縮せず無劣化で処理するのは、独立した EXIF 削除・編集ツールのみです。

すべてブラウザのメモリ上で処理する仕組み上、スマホ環境で高画素の写真を一度に大量処理すると、端末の空きメモリによる制限を受けることがあります。

対応形式は JPEG・PNG・WebP です。カメラの RAW ファイル（`.ARW`・`.CR3`・`.RAF`・`.DNG`）は事前に JPEG または PNG へ現像してから読み込んでください。

## ローカルで動かす

インストールやビルド手順は不要です。任意の静的サーバーでリポジトリのルートを配信するだけです。

    npx serve .

`npx serve .` を使うと、Cloudflare Pages と同じように `/ja/white-border` や `/ja/remove-exif` といった拡張子なしの URL がそのまま動きます。`python3 -m http.server 8000` を使う場合は、`.html` 付きのパスを直接開いてください。

## フィードバック

特定のカメラ機種で EXIF の表示がおかしい場合や、追加してほしいフィルム枠・比率のアイデアがあれば、気軽に [Issue](https://github.com/nextdiy/recneo-photo-frame/issues) から教えてください。
