# riaplay-android

[riaplay](https://github.com/minittupoyo/riaplay) の Android 版です。Navidrome 向けの音楽プレイヤーで、Tauri 2、Vue 3、Tailwind CSS 4 で書いています。

## 機能

- 複数サーバーの登録と切り替え（パスワードは端末内のアプリ専用ストレージに保存）
- アルバム、アーティスト、プレイリスト、お気に入り、検索
- 同期歌詞（サーバー → LRCLIB → NetEase Cloud Music の順に取得）。間奏のアニメーション付き
- 再生中画面（アルバムアート / 歌詞 / キュー）。最後に選んだ表示を保持
- キューの並べ替え、次に再生、プレイリストへの追加
- ストリーミング品質の指定（サーバー側でトランスコード）
- オフライン再生用のダウンロード

元の riaplay からの違いは次のとおりです。

- 再生は libmpv ではなく、WebView の `<audio>` です。開始・シーク・一時停止にはフェードを入れて、ポップノイズを抑えています。
- 秘密情報は OS のキーチェーンではなく、アプリ専用ストレージの JSON に保存します。
- ロック画面や通知のメディアコントロールは、まだありません。

## ビルド

Bun、Rust、Android SDK / NDK、JDK が要ります。実機は USB デバッグを有効にして接続してください。

```sh
bun install
rustup target add aarch64-linux-android
bunx tauri android build --debug --apk --target aarch64
adb install -r src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk
```

`NDK_HOME` と `ANDROID_HOME` が必要です。開発中は `bunx tauri android dev` も使えます。

### LAN 内のサーバーに接続する

Android 17 以降は、LAN 内のサーバー（192.168.x.x など）に接続するのに「近くのデバイス」の許可が必要です。初回起動時に許可を求めます。許可しないと、接続は失敗します。

## ライセンス

[MIT](LICENSE)
