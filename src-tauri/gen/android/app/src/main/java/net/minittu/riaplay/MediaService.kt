package net.minittu.riaplay

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.media.MediaMetadata
import android.media.session.MediaSession
import android.media.session.PlaybackState
import android.os.Build
import android.os.IBinder
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

/**
 * メディアセッションとフォアグラウンドサービス。
 * 音は WebView の <audio> が鳴らしていて、ここはその状態を通知・ロック画面・ヘッドセットのボタンに見せ、
 * 操作を JS へ返すだけを担当する。フォアグラウンドサービスにしておくことで、画面を消したりアプリを離れたりしても、
 * プロセスが止められにくくなる。
 */
class MediaService : Service() {
  companion object {
    const val ACTION_UPDATE = "net.minittu.riaplay.UPDATE"
    const val ACTION_PLAY = "net.minittu.riaplay.PLAY"
    const val ACTION_PAUSE = "net.minittu.riaplay.PAUSE"
    const val ACTION_NEXT = "net.minittu.riaplay.NEXT"
    const val ACTION_PREV = "net.minittu.riaplay.PREV"
    private const val CHANNEL = "playback"
    private const val NOTIFICATION_ID = 1
  }

  private lateinit var session: MediaSession
  private lateinit var manager: NotificationManager
  private val io = Executors.newSingleThreadExecutor()
  private var cover: Bitmap? = null
  private var coverKey: String? = null
  private var foreground = false

  override fun onCreate() {
    super.onCreate()
    manager = getSystemService(NotificationManager::class.java)
    manager.createNotificationChannel(NotificationChannel(CHANNEL, "再生", NotificationManager.IMPORTANCE_LOW).apply {
      setShowBadge(false)
      lockscreenVisibility = Notification.VISIBILITY_PUBLIC
    })
    session = MediaSession(this, "riaplay").apply {
      setCallback(object : MediaSession.Callback() {
        override fun onPlay() = MediaBridge.send("play")
        override fun onPause() = MediaBridge.send("pause")
        override fun onStop() = MediaBridge.send("pause")
        override fun onSkipToNext() = MediaBridge.send("next")
        override fun onSkipToPrevious() = MediaBridge.send("previous")
        override fun onSeekTo(pos: Long) = MediaBridge.send("seek", pos / 1000.0)
      })
      setSessionActivity(openApp())
      isActive = true
    }
    MediaState.serviceRunning = true
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    when (intent?.action) {
      ACTION_PLAY -> MediaBridge.send("play")
      ACTION_PAUSE -> MediaBridge.send("pause")
      ACTION_NEXT -> MediaBridge.send("next")
      ACTION_PREV -> MediaBridge.send("previous")
    }
    refresh()
    return START_NOT_STICKY
  }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onDestroy() {
    MediaState.serviceRunning = false
    session.isActive = false
    session.release()
    io.shutdownNow()
    super.onDestroy()
  }

  /** 最後の曲を片づけたとき、またはユーザーがアプリを終了したとき */
  override fun onTaskRemoved(rootIntent: Intent?) {
    super.onTaskRemoved(rootIntent)
    stopForeground(STOP_FOREGROUND_REMOVE)
    stopSelf()
  }

  private fun openApp(): PendingIntent =
    PendingIntent.getActivity(
      this, 0,
      Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_REORDER_TO_FRONT),
      PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )

  private fun action(code: Int, icon: Int, title: String, action: String): Notification.Action =
    Notification.Action.Builder(
      android.graphics.drawable.Icon.createWithResource(this, icon), title,
      PendingIntent.getService(this, code, Intent(this, MediaService::class.java).setAction(action), PendingIntent.FLAG_IMMUTABLE),
    ).build()

  private fun refresh() {
    val s = MediaState.snapshot
    if (!s.active) {
      // 再生する曲がなくなった
      stopForeground(STOP_FOREGROUND_REMOVE)
      foreground = false
      stopSelf()
      return
    }
    loadCover(s)

    session.setMetadata(
      MediaMetadata.Builder()
        .putString(MediaMetadata.METADATA_KEY_TITLE, s.title)
        .putString(MediaMetadata.METADATA_KEY_ARTIST, s.artist)
        .putString(MediaMetadata.METADATA_KEY_ALBUM, s.album)
        .putLong(MediaMetadata.METADATA_KEY_DURATION, s.durationMs)
        .apply { cover?.let { putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, it); putBitmap(MediaMetadata.METADATA_KEY_ART, it) } }
        .build(),
    )
    session.setPlaybackState(
      PlaybackState.Builder()
        .setActions(
          PlaybackState.ACTION_PLAY or PlaybackState.ACTION_PAUSE or PlaybackState.ACTION_PLAY_PAUSE or PlaybackState.ACTION_STOP or
            PlaybackState.ACTION_SKIP_TO_NEXT or PlaybackState.ACTION_SKIP_TO_PREVIOUS or PlaybackState.ACTION_SEEK_TO,
        )
        .setState(if (s.playing) PlaybackState.STATE_PLAYING else PlaybackState.STATE_PAUSED, s.positionMs, if (s.playing) 1f else 0f)
        .build(),
    )

    val builder = Notification.Builder(this, CHANNEL)
      .setSmallIcon(R.drawable.ic_stat_music)
      .setContentTitle(s.title)
      .setContentText(s.artist)
      .setSubText(s.album.ifEmpty { null })
      .setContentIntent(openApp())
      .setVisibility(Notification.VISIBILITY_PUBLIC)
      .setOnlyAlertOnce(true)
      .setOngoing(s.playing)
      .setStyle(Notification.MediaStyle().setMediaSession(session.sessionToken).setShowActionsInCompactView(0, 1, 2))
      .addAction(action(1, android.R.drawable.ic_media_previous, "前の曲", ACTION_PREV))
      .addAction(
        if (s.playing) action(2, android.R.drawable.ic_media_pause, "一時停止", ACTION_PAUSE)
        else action(3, android.R.drawable.ic_media_play, "再生", ACTION_PLAY),
      )
      .addAction(action(4, android.R.drawable.ic_media_next, "次の曲", ACTION_NEXT))
    cover?.let { builder.setLargeIcon(it) }
    val notification = builder.build()

    try {
      if (s.playing || !foreground) {
        if (Build.VERSION.SDK_INT >= 29) startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK)
        else startForeground(NOTIFICATION_ID, notification)
        foreground = true
      } else {
        manager.notify(NOTIFICATION_ID, notification)
      }
      // 一時停止中は通知をスワイプで消せるように、フォアグラウンドから外す（通知は残す）
      if (!s.playing) { stopForeground(STOP_FOREGROUND_DETACH); foreground = false }
    } catch (e: Exception) {
      // フォアグラウンドに上がれなかった場合（バックグラウンドからの再開など）。通知だけ更新する
      try { manager.notify(NOTIFICATION_ID, notification) } catch (_: Exception) {}
    }
  }

  /** ジャケットを読み込む。まだ無ければ背景スレッドで取り、届いたら表示し直す */
  private fun loadCover(s: MediaSnapshot) {
    val key = s.coverPath ?: s.coverUrl
    if (key == coverKey) return
    coverKey = key
    cover = null
    if (key == null) return
    io.execute {
      val bmp = try { fetchCover(s) } catch (e: Exception) { android.util.Log.w("riaplay", "cover failed: ${e}"); null }
      if (bmp != null && coverKey == key) {
        cover = bmp
        android.os.Handler(mainLooper).post { refresh() }
      }
    }
  }

  private fun fetchCover(s: MediaSnapshot): Bitmap? {
    val bytes: ByteArray = if (s.coverPath != null) {
      java.io.File(s.coverPath).readBytes()
    } else {
      val c = URL(s.coverUrl).openConnection() as HttpURLConnection
      c.connectTimeout = 8000
      c.readTimeout = 8000
      try { c.inputStream.use { it.readBytes() } } finally { c.disconnect() }
    }
    // 大きすぎる画像は縮めて読む（通知・ロック画面には 512px 程度で足りる）
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
    var sample = 1
    while (bounds.outWidth / (sample * 2) >= 512) sample *= 2
    return BitmapFactory.decodeByteArray(bytes, 0, bytes.size, BitmapFactory.Options().apply { inSampleSize = sample })
  }
}
