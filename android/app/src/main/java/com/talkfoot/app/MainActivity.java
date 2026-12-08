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
 * Edge-to-edge (Android 15+/target 36) : la WebView passe sous la barre de navigation.
 * On pousse la hauteur réelle de la nav en CSS (--tf-android-nav-inset) pour remonter
 * la barre « Écrire un message » (S24 Ultra, gesture ou 3 boutons).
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
    installNavigationInsetBridge();
  }

  @Override
  public void onResume() {
    super.onResume();
    lockWebViewZoom();
  }

  @Override
  public void onConfigurationChanged(Configuration newConfig) {
    if (newConfig.fontScale != 1f) {
      newConfig.fontScale = 1f;
    }
    super.onConfigurationChanged(newConfig);
    lockWebViewZoom();
  }

  private void installNavigationInsetBridge() {
    Bridge bridge = getBridge();
    if (bridge == null) return;
    WebView webView = bridge.getWebView();
    if (webView == null) return;

    ViewCompat.setOnApplyWindowInsetsListener(webView, (v, insets) -> {
      Insets nav = insets.getInsets(WindowInsetsCompat.Type.navigationBars());
      // Garder la nav même clavier ouvert : sur Samsung elle reste superposée au WebView.
      int bottomPx = Math.max(nav.bottom, 0);
      DisplayMetrics dm = getResources().getDisplayMetrics();
      float density = dm != null && dm.density > 0 ? dm.density : 1f;
      int cssPx = Math.max(0, Math.round(bottomPx / density));
      // Plancher 48dp si le système renvoie 0 (certains firmwares Samsung).
      if (cssPx < 48) cssPx = 48;
      final int insetCss = cssPx;
      webView.post(
        () ->
          webView.evaluateJavascript(
            "document.documentElement.style.setProperty('--tf-android-nav-inset','" +
              insetCss +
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
