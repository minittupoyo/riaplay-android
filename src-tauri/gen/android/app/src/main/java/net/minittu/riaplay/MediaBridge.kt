package net.minittu.riaplay

import android.content.Context
import android.content.Intent
import android.os.Handler
import android.os.Looper
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.core.content.ContextCompat
import org.json.JSONObject

/** JS から届いた、いま再生している曲と再生状態。通知・ロック画面・メディアセッションの表示元になる */
data class MediaSnapshot(
  val active: Boolean = false,
  val title: String = "",
  val artist: String = "",
  val album: String = "",
  val coverUrl: String? = null,
  val coverPath: String? = null,
  val durationMs: Long = 0,
  val playing: Boolean = false,
  val positionMs: Long = 0,
)

object MediaState {
  @Volatile var snapshot = MediaSnapshot()
  @Volatile var serviceRunning = false
}

/** 通知・ロック画面・ヘッドセットからの操作を、WebView 内のプレイヤー（JS）へ渡す */
object MediaBridge {
  private val main = Handler(Looper.getMainLooper())
  @Volatile private var webView: WebView? = null

  fun attach(view: WebView) { webView = view }

  /** WebView 内で JS を実行する（メインスレッドへ回す） */
  fun eval(js: String) {
    val view = webView ?: return
    main.post { view.evaluateJavascript(js, null) }
  }

  /** action: play / pause / next / previous / seek（position は秒） */
  fun send(action: String, position: Double? = null) {
    val view = webView ?: return
    val payload = JSONObject().put("action", action).apply { if (position != null) put("position", position) }
    main.post { view.evaluateJavascript("window.__riaMediaControl && window.__riaMediaControl($payload)", null) }
  }
}

/** JSON の null は optString だと文字列の "null" になるので、null と空文字を null として読む */
private fun JSONObject.str(key: String): String? = if (isNull(key)) null else optString(key).ifEmpty { null }

/** JS から `window.AndroidMedia` として呼ぶ。メッセージは WebView のバックグラウンドスレッドで届く */
class MediaJsInterface(private val context: Context) {
  @JavascriptInterface
  fun update(json: String) {
    val o = try { JSONObject(json) } catch (e: Exception) { return }
    val s = MediaSnapshot(
      active = true,
      title = o.optString("title"),
      artist = o.optString("artist"),
      album = o.optString("album"),
      coverUrl = o.str("coverUrl"),
      coverPath = o.str("coverPath"),
      durationMs = o.optLong("duration"),
      playing = o.optBoolean("playing"),
      positionMs = o.optLong("position"),
    )
    MediaState.snapshot = s
    // 動いていないサービスは、再生を始めたときだけ起こす（停止中にバックグラウンドから起こさない）
    if (MediaState.serviceRunning || s.playing) startService(MediaService.ACTION_UPDATE)
  }

  @JavascriptInterface
  fun clear() {
    MediaState.snapshot = MediaSnapshot()
    if (MediaState.serviceRunning) startService(MediaService.ACTION_UPDATE)
  }

  private fun startService(action: String) {
    try {
      ContextCompat.startForegroundService(context, Intent(context, MediaService::class.java).setAction(action))
    } catch (e: Exception) {
      // バックグラウンドからの起動が許可されない場合など。再生自体には影響しない
    }
  }
}
