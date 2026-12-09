package com.talkfoot.app;

import android.content.Context;
import android.content.res.Configuration;
import android.os.Bundle;
import android.util.DisplayMetrics;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeActivity;

/**
 * Edge-to-edge (Android 15+/target 36) : la WebView passe sous status + nav.
 * On injecte les hauteurs réelles en CSS pour TopBar et « Écrire un message ».
 */
public class MainActivity extends BridgeActivity {
  @Override
  protected void attachBaseContext(Context newBase) {
    Configuration override = new Configuration(newBase.getResources().getConfiguration());
    override.fontScale = 1f;
    super.attachBaseContext(newBase.createConfigurationContext(override));
  }

  @Override
  public void onCreate(Bundle savedInstanceState) {
    super.onCreate(savedInstanceState);
    lockWebViewZoom();
    installSystemInsetBridge();
  }

  @Override
  public void onResume() {
    super.onResume();
    lockWebViewZoom();
    // Réapplique les insets (BottomNav / chat) si le bridge n’était pas prêt au onCreate.
    installSystemInsetBridge();
  }

  @Override
  public void onConfigurationChanged(Configuration newConfig) {
    if (newConfig.fontScale != 1f) {
      newConfig.fontScale = 1f;
    }
    super.onConfigurationChanged(newConfig);
    lockWebViewZoom();
  }

  private void installSystemInsetBridge() {
    Bridge bridge = getBridge();
    if (bridge == null) return;
    WebView webView = bridge.getWebView();
    if (webView == null) return;

    ViewCompat.setOnApplyWindowInsetsListener(webView, (v, insets) -> {
      Insets status = insets.getInsets(WindowInsetsCompat.Type.statusBars());
      Insets nav = insets.getInsets(WindowInsetsCompat.Type.navigationBars());
      Insets ime = insets.getInsets(WindowInsetsCompat.Type.ime());
      DisplayMetrics dm = getResources().getDisplayMetrics();
      float density = dm != null && dm.density > 0 ? dm.density : 1f;

      int topCss = Math.max(0, Math.round(Math.max(status.top, 0) / density));
      int bottomCss = Math.max(0, Math.round(Math.max(nav.bottom, 0) / density));
      // Plancher Samsung / edge-to-edge quand le système renvoie 0.
      if (topCss < 24) topCss = 28;
      // Clavier ouvert (adjustResize) : ne pas forcer 48px → trou au-dessus de l’IME.
      if (ime.bottom > 0) {
        bottomCss = 0;
      } else if (bottomCss < 48) {
        bottomCss = 48;
      }

      final int top = topCss;
      final int bottom = bottomCss;
      webView.post(
        () ->
          webView.evaluateJavascript(
            "document.documentElement.style.setProperty('--tf-android-status-inset','" +
              top +
              "px');" +
              "document.documentElement.style.setProperty('--tf-android-nav-inset','" +
              bottom +
              "px');",
            null
          )
      );
      return insets;
    });
    ViewCompat.requestApplyInsets(webView);
  }

  private void lockWebViewZoom() {
    if (getBridge() == null) {
      return;
    }
    WebView webView = getBridge().getWebView();
    if (webView == null) {
      return;
    }
    WebSettings settings = webView.getSettings();
    settings.setTextZoom(100);
    settings.setSupportZoom(false);
    settings.setBuiltInZoomControls(false);
    settings.setDisplayZoomControls(false);
  }
}
