package net.minittu.riaplay

import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.webkit.WebView
import androidx.activity.OnBackPressedCallback
import androidx.activity.enableEdgeToEdge

class MainActivity : TauriActivity() {
  // 戻る操作は自前で処理する（WryActivity の既定だと、ルートで Activity が終了する）
  override val handleBackNavigation = false

  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
    requestRuntimePermissions()
  }

  // JS のプレイヤーと、通知・ロック画面のメディアコントロールを繋ぐ
  override fun onWebViewCreate(webView: WebView) {
    super.onWebViewCreate(webView)
    MediaBridge.attach(webView)
    webView.addJavascriptInterface(MediaJsInterface(applicationContext), "AndroidMedia")
    NativeAudio.init(applicationContext)
    webView.addJavascriptInterface(NativeAudioJsInterface(), "AndroidAudio")
    onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
      override fun handleOnBackPressed() {
        // 履歴があれば戻り、ルートなら終了せず背面へ移す
        if (webView.canGoBack()) webView.goBack() else moveTaskToBack(true)
      }
    })
  }

  // 起動時に必要な実行時の許可をまとめて求める
  //  - ACCESS_LOCAL_NETWORK（Android 17+）: LAN 内のサーバー（192.168.x.x など）へ接続するのに必要。Navidrome を自宅サーバーで動かしている場合に使う
  //  - POST_NOTIFICATIONS（Android 13+）: 再生中のメディア通知を出すのに必要
  private fun requestRuntimePermissions() {
    val wanted = mutableListOf<String>()
    if (Build.VERSION.SDK_INT >= 36) wanted += "android.permission.ACCESS_LOCAL_NETWORK"
    if (Build.VERSION.SDK_INT >= 33) wanted += android.Manifest.permission.POST_NOTIFICATIONS
    val missing = wanted.filter { checkSelfPermission(it) != PackageManager.PERMISSION_GRANTED }
    if (missing.isNotEmpty()) requestPermissions(missing.toTypedArray(), 1001)
  }
}
