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
- 通知・ロック画面・ヘッドセットのメディアコントロール（ジャケット・シークバー付き）、バックグラウンド再生

元の riaplay からの違いは次のとおりです。

- 再生は libmpv ではなく、ネイティブの ExoPlayer（Media3）です。WebView の `<audio>` は 24bit FLAC などのシークでノイズが出やすいため使っていません。開始・シーク・一時停止・曲の切り替えには、短い音量のフェードを入れています。ブラウザで開発するときだけ `<audio>` にフォールバックします。
- 秘密情報は OS のキーチェーンではなく、アプリ専用ストレージの JSON に保存します。
- 通知・ロック画面・ヘッドセットのメディアコントロールは、ネイティブの `MediaSession` とフォアグラウンドサービス（`MediaService`）で実現しています。音を鳴らす ExoPlayer と同じプロセスで、フォアグラウンドサービスが通知とメディアセッションを持ちます。

## ビルド

Bun、Rust、Android SDK / NDK、JDK が要ります。実機は USB デバッグを有効にして接続してください。

```sh
bun install
rustup target add aarch64-linux-android
bunx tauri android build --debug --apk --target aarch64
adb install -r src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk
```

`NDK_HOME` と `ANDROID_HOME` が必要です。開発中は `bunx tauri android dev` も使えます。

### 許可

初回起動時に、次の許可を求めます。

- 近くのデバイス（Android 17 以降）: LAN 内のサーバー（192.168.x.x など）に接続するのに必要です。許可しないと、接続は失敗します。
- 通知（Android 13 以降）: 再生中のメディア通知を出すのに必要です。

## ライセンス

[MIT](LICENSE)
