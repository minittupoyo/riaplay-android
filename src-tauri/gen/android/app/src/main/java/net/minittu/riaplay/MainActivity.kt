package net.minittu.riaplay

import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import androidx.activity.enableEdgeToEdge

class MainActivity : TauriActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
    requestLocalNetworkAccess()
  }

  // Android 17 以降は、LAN 内のサーバーへ接続するのに実行時の許可が要る。
  // Navidrome を自宅サーバーで動かしている場合に必要なので、起動時に確認する。
  private fun requestLocalNetworkAccess() {
    if (Build.VERSION.SDK_INT < 36) return
    val permission = "android.permission.ACCESS_LOCAL_NETWORK"
    if (checkSelfPermission(permission) != PackageManager.PERMISSION_GRANTED) {
      requestPermissions(arrayOf(permission), 1001)
    }
  }
}
