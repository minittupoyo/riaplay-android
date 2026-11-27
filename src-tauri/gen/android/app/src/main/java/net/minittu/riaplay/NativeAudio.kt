package net.minittu.riaplay

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.webkit.JavascriptInterface
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.exoplayer.DefaultRenderersFactory
import androidx.media3.exoplayer.ExoPlayer
import org.json.JSONObject

/**
 * 音の再生エンジン（Media3 の ExoPlayer）。
 * 1 本のストリームを鳴らすだけで、キューや UI は JS 側（player.ts）が持つ。
 * 状態の変化は `window.__riaAudio({e: ..., v: ...})` で JS へ返す:
 *   position(秒) / duration(秒) / paused(Boolean) / buffering(Boolean) / ended / error(文字列)
 *
 * WebView の <audio> は、24bit FLAC などのシークでノイズが出やすいので、ネイティブのプレイヤーで鳴らす。
 * 開始・シーク・一時停止・曲の切り替えの前後には、短い音量のフェードを入れてポップノイズを抑える。
 */
object NativeAudio {
  private const val FADE_IN_MS = 90L
  private const val FADE_OUT_MS = 35L

  private val main = Handler(Looper.getMainLooper())
  private var context: Context? = null
  private var player: ExoPlayer? = null

  private var volume = 1f
  private var muted = false
  private var level = 1f // フェード用の係数。実際の音量 = ユーザーの音量 × level
  private var rampId = 0 // 新しい操作が来たら、進行中のフェードを打ち切る
  private var gen = 0 // 操作の世代。遅れて実行される処理が、古い操作の続きをしないように
  private var fadeInPending = false
  private var pendingStart = 0.0 // 読み込み後に、ストリーム内でこの秒数まで進める

  fun init(ctx: Context) { context = ctx.applicationContext }

  private fun send(event: String, value: Any? = null) {
    val o = JSONObject().put("e", event)
    if (value != null) o.put("v", value)
    MediaBridge.eval("window.__riaAudio && window.__riaAudio($o)")
  }

  /** メインスレッドで呼ぶ */
  private fun ensure(): ExoPlayer {
    player?.let { return it }
    val p = ExoPlayer.Builder(context!!, DefaultRenderersFactory(context!!).setEnableAudioFloatOutput(false))
      .setAudioAttributes(
        AudioAttributes.Builder().setUsage(C.USAGE_MEDIA).setContentType(C.AUDIO_CONTENT_TYPE_MUSIC).build(),
        /* handleAudioFocus = */ true,
      )
      .setHandleAudioBecomingNoisy(true) // イヤホンが抜けたら止める
      .setWakeMode(C.WAKE_MODE_NETWORK) // 画面を消してもネットワークと CPU を保つ
      .build()
    p.addListener(listener)
    player = p
    apply()
    return p
  }

  private val listener = object : Player.Listener {
    override fun onPlaybackStateChanged(state: Int) {
      val p = player ?: return
      when (state) {
        Player.STATE_BUFFERING -> send("buffering", true)
        Player.STATE_READY -> {
          if (p.duration != C.TIME_UNSET && p.duration > 0) send("duration", p.duration / 1000.0)
          if (pendingStart > 0) {
            // 変換ストリームは整数秒でしか頭出しできないので、端数はストリーム内で合わせる。動かせなければそのまま進む
            val t = pendingStart
            pendingStart = 0.0
            if (p.isCurrentMediaItemSeekable) p.seekTo((t * 1000).toLong())
          }
          send("buffering", false)
          sendPosition()
        }
        Player.STATE_ENDED -> send("ended")
        else -> {}
      }
    }

    override fun onPlayWhenReadyChanged(playWhenReady: Boolean, reason: Int) = send("paused", !playWhenReady)

    override fun onIsPlayingChanged(isPlaying: Boolean) {
      if (isPlaying) {
        send("buffering", false)
        fadeIn()
        startPolling()
      }
    }

    override fun onPositionDiscontinuity(old: Player.PositionInfo, new: Player.PositionInfo, reason: Int) {
      if (reason == Player.DISCONTINUITY_REASON_SEEK) {
        sendPosition()
        // バッファ済みの範囲へのシークは、状態が変わらず再生が続くので、少し待って音を戻す
        main.postDelayed({ if (player?.playbackState == Player.STATE_READY) { send("buffering", false); fadeIn() } }, 50)
      }
    }

    override fun onPlayerError(error: PlaybackException) = send("error", error.errorCodeName)
  }

  // ---- 位置の通知（再生中、0.25 秒ごと） ----
  private val poll = object : Runnable {
    override fun run() {
      val p = player ?: return
      if (!p.isPlaying) return
      sendPosition()
      main.postDelayed(this, 250)
    }
  }
  private fun startPolling() { main.removeCallbacks(poll); main.post(poll) }
  private fun sendPosition() {
    val p = player ?: return
    send("position", p.currentPosition.coerceAtLeast(0) / 1000.0)
  }

  // ---- フェード ----
  private fun apply() { player?.volume = if (muted) 0f else (volume * level).coerceIn(0f, 1f) }

  private fun ramp(to: Float, ms: Long, done: () -> Unit = {}) {
    val my = ++rampId
    val from = level
    val t0 = System.nanoTime()
    val step = object : Runnable {
      override fun run() {
        if (my != rampId) return
        val k = ((System.nanoTime() - t0) / 1_000_000.0 / ms).coerceAtMost(1.0).toFloat()
        level = from + (to - from) * k
        apply()
        if (k >= 1f) done() else main.postDelayed(this, 8)
      }
    }
    step.run()
  }

  /** 無音から始め、音が出始めたら fadeIn() で上げる。出始めないまま 2 秒たったら、音量が戻らなくならないよう上げる */
  private fun armFadeIn() {
    rampId++
    level = 0f
    apply()
    fadeInPending = true
    main.removeCallbacks(fallbackFadeIn)
    main.postDelayed(fallbackFadeIn, 2000)
  }
  private val fallbackFadeIn = Runnable { fadeIn() }
  private fun fadeIn() {
    if (!fadeInPending) return
    fadeInPending = false
    main.removeCallbacks(fallbackFadeIn)
    ramp(1f, FADE_IN_MS)
  }
  private fun full() {
    rampId++
    fadeInPending = false
    main.removeCallbacks(fallbackFadeIn)
    level = 1f
    apply()
  }

  // ---- 操作（JS から。メインスレッドへ回して実行する） ----
  fun load(url: String, paused: Boolean, startAt: Double) = main.post {
    val p = ensure()
    val my = ++gen
    val start = {
      pendingStart = if (startAt > 0.05) startAt else 0.0
      if (paused) full() else armFadeIn()
      p.setMediaItem(MediaItem.fromUri(url))
      p.playWhenReady = !paused
      p.prepare()
    }
    // 鳴っている最中に読み込み直す（曲送り・変換ストリームのシーク）ときは、先に音を下げてから切り替える
    if (p.isPlaying) ramp(0f, FADE_OUT_MS) { if (my == gen) start() } else start()
  }

  fun pause(pause: Boolean) = main.post {
    val p = ensure()
    val my = ++gen
    if (pause) {
      if (p.isPlaying) ramp(0f, FADE_OUT_MS) { if (my == gen) { p.pause(); full() } } else { p.pause(); full() }
    } else {
      if (p.playbackState == Player.STATE_ENDED) p.seekTo(0)
      armFadeIn()
      p.play()
    }
  }

  fun seek(secs: Double) = main.post {
    val p = ensure()
    val my = ++gen
    val go = { p.seekTo((secs * 1000).toLong()) }
    if (p.isPlaying) ramp(0f, FADE_OUT_MS) { if (my == gen) { armFadeIn(); go() } } else go()
  }

  fun stop() = main.post {
    gen++
    player?.let { it.stop(); it.clearMediaItems() }
    full()
  }

  fun setVolume(v: Float) = main.post { volume = v; apply() }
  fun setMuted(m: Boolean) = main.post { muted = m; apply() }
}

/** JS から `window.AndroidAudio` として呼ぶ。メッセージは WebView のバックグラウンドスレッドで届く */
class NativeAudioJsInterface {
  @JavascriptInterface fun load(url: String, paused: Boolean, startAt: Double) = NativeAudio.load(url, paused, startAt)
  @JavascriptInterface fun pause(paused: Boolean) = NativeAudio.pause(paused)
  @JavascriptInterface fun seek(secs: Double) = NativeAudio.seek(secs)
  @JavascriptInterface fun stop() = NativeAudio.stop()
  @JavascriptInterface fun setVolume(v: Double) = NativeAudio.setVolume(v.toFloat())
  @JavascriptInterface fun setMuted(m: Boolean) = NativeAudio.setMuted(m)
}
