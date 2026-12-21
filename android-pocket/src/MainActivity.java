package mx.office8bit.pocket;

import android.app.Activity;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.webkit.*;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.Toast;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.net.URI;
import java.util.Locale;

public final class MainActivity extends Activity {
  private static final String OFFLINE = "https://pocket.invalid";
  private static final String HOME = "/__pocket/";
  private SharedPreferences prefs;
  private FrameLayout root;
  private WebView pocket, nc;
  private LinearLayout panel;
  private String origin;

  @Override public void onCreate(Bundle saved) {
    super.onCreate(saved);
    prefs = getSharedPreferences("pocket", MODE_PRIVATE);
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
    root = new FrameLayout(this);
    root.setBackgroundColor(Color.rgb(57,43,36));
    if (Build.VERSION.SDK_INT >= 30) {
      getWindow().setDecorFitsSystemWindows(false);
      root.setOnApplyWindowInsetsListener((v, insets) -> {
        android.graphics.Insets pad = insets.getInsets(WindowInsets.Type.systemBars()
          | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
        v.setPadding(pad.left, pad.top, pad.right, pad.bottom);
        return WindowInsets.CONSUMED;
      });
    }
    if (Build.VERSION.SDK_INT >= 33) {
      getOnBackInvokedDispatcher().registerOnBackInvokedCallback(0, this::back);
    }
    setContentView(root);
    open(prefs.getString("origin", OFFLINE));
  }

  private WebView browser() {
    WebView w = new WebView(this);
    WebSettings s = w.getSettings();
    s.setAllowFileAccess(false);
    s.setAllowContentAccess(false);
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
    s.setCacheMode(WebSettings.LOAD_NO_CACHE);
    s.setGeolocationEnabled(false);
    CookieManager.getInstance().setAcceptThirdPartyCookies(w, false);
    w.setWebChromeClient(new WebChromeClient());
    w.setSaveEnabled(false);
    return w;
  }

  static String privateOrigin(String value) {
    try {
      URI u = URI.create(value.trim().toLowerCase(Locale.ROOT));
      if (!"https".equals(u.getScheme()) || u.getHost() == null || u.getUserInfo() != null
          || u.getPort() > 65535 || u.getPort() == 0 || u.getRawQuery() != null
          || u.getRawFragment() != null || !u.getPath().matches("/?(operativo(/.*)?)?")) return null;
      String h = u.getHost();
      boolean local = h.endsWith(".ts.net") || h.endsWith(".local");
      if (h.matches("[0-9]{1,3}(\\.[0-9]{1,3}){3}")) {
        String[] parts = h.split("\\.");
        for (String part : parts)
          if (Integer.parseInt(part) > 255 || (part.length() > 1 && part.startsWith("0"))) return null;
        int a = Integer.parseInt(parts[0]), b = Integer.parseInt(parts[1]);
        local = a == 10 || (a == 192 && b == 168) || (a == 172 && b >= 16 && b < 32)
          || (a == 100 && b >= 64 && b < 128);
      }
      return local ? "https://" + h + (u.getPort() > 0 && u.getPort() != 443 ? ":" + u.getPort() : "") : null;
    } catch (IllegalArgumentException error) {
      return null;
    }
  }

  private static WebResourceResponse deny() {
    return new WebResourceResponse("text/plain", "utf-8", 403, "Forbidden", null,
      new ByteArrayInputStream(new byte[0]));
  }

  private void open(String server) {
    if (pocket != null) {
      root.removeView(pocket);
      pocket.destroy();
    }
    origin = server;
    pocket = browser();
    pocket.setWebViewClient(new WebViewClient() {
      @Override public boolean shouldOverrideUrlLoading(WebView w, WebResourceRequest r) {
        return true;
      }
      @Override public WebResourceResponse shouldInterceptRequest(WebView w, WebResourceRequest r) {
        Uri url = r.getUrl();
        if (!url.toString().startsWith(server + "/")) return deny();
        String path = url.getEncodedPath();
        // El HTML y los scripts del puente siempre se leen del APK, incluso sin conexión.
        if (path.startsWith(HOME)) {
          String name = path.substring(HOME.length());
          if (name.isEmpty()) name = "index.html";
          if (!name.matches("index\\.html|app\\.js|style\\.css|mapa-lafra\\.jpg|interior-(nc|lafra)\\.png"))
            return deny();
          String mime = name.endsWith(".css") ? "text/css" : name.endsWith(".js") ? "application/javascript"
            : name.endsWith(".jpg") ? "image/jpeg" : name.endsWith(".png") ? "image/png" : "text/html";
          try {
            return new WebResourceResponse(mime, mime.startsWith("image") ? null : "utf-8", getAssets().open(name));
          } catch (IOException missing) { return deny(); }
        }
        if (!r.isForMainFrame() && !server.equals(OFFLINE)
            && path.matches("/api/(state|stations|operativo/(me|login|logout))")) return null;
        return deny();
      }
    });
    pocket.addJavascriptInterface(new Pocket(), "AndroidPocket");
    root.addView(pocket);
    pocket.loadUrl(origin + HOME);
  }

  // Solo existe en la pantalla local. NC Operativo se abre en otra vista sin este puente.
  public final class Pocket {
    @JavascriptInterface public boolean ncTrust() {
      return getResources().getIdentifier("nc_ca", "raw", getPackageName()) != 0;
    }
    @JavascriptInterface public String read() { return prefs.getString("drafts", "[]"); }
    @JavascriptInterface public boolean write(String json) {
      return json.length() <= 1500000 && prefs.edit().putString("drafts", json).commit();
    }
    @JavascriptInterface public boolean connect(String url) {
      String next = url.isEmpty() ? OFFLINE : privateOrigin(url);
      if (next == null) return false;
      prefs.edit().putString("origin", next).apply();
      runOnUiThread(() -> CookieManager.getInstance().removeAllCookies(ok -> open(next)));
      return true;
    }
    @JavascriptInterface public void operativo(String path) {
      if (!origin.equals(OFFLINE) && path.matches("/operativo(/(ventas(/nueva)?|pedidos(/[0-9]+)?|agenda|listos|finanzas|admin|avisos))?"))
        runOnUiThread(() -> showNC(path));
    }
    @JavascriptInterface public void browserNC() {
      if (origin.equals(OFFLINE)) return;
      runOnUiThread(() -> {
        try {
          startActivity(new android.content.Intent(android.content.Intent.ACTION_VIEW, Uri.parse(origin + "/operativo")));
        } catch (android.content.ActivityNotFoundException error) { message("No encontré un navegador."); }
      });
    }
    @JavascriptInterface public void exit() { runOnUiThread(() -> finish()); }
  }

  private void message(String msg) {
    runOnUiThread(() -> Toast.makeText(this, msg, Toast.LENGTH_LONG).show());
  }

  private void showNC(String path) {
    if (nc != null) return;
    String base = origin;
    panel = new LinearLayout(this);
    panel.setOrientation(LinearLayout.VERTICAL);
    Button close = new Button(this);
    close.setText("‹   Volver a Office 8-Bit Pocket");
    close.setAllCaps(false);
    close.setTextColor(Color.WHITE);
    close.setBackgroundColor(Color.rgb(57,43,36));
    close.setOnClickListener(v -> closeNC());
    panel.addView(close, -1, -2);
    nc = browser();
    nc.setWebViewClient(new WebViewClient() {
      @Override public boolean shouldOverrideUrlLoading(WebView w, WebResourceRequest r) {
        String target = r.getUrl().toString();
        if (target.startsWith(base + "/operativo")) return false;
        if (r.hasGesture() && target.startsWith("https://wa.me/")) {
          try { startActivity(new android.content.Intent(android.content.Intent.ACTION_VIEW, r.getUrl())); }
          catch (android.content.ActivityNotFoundException ignored) { message("Falta una app para abrir WhatsApp."); }
        } else message("Este enlace se abre desde el navegador de la oficina.");
        return true;
      }
      @Override public WebResourceResponse shouldInterceptRequest(WebView w, WebResourceRequest r) {
        String url = r.getUrl().toString();
        return url.startsWith(base + "/operativo") || url.startsWith(base + "/api/operativo/")
          || url.equals(base + "/icono.png") ? null : deny();
      }
      @Override public void onReceivedError(WebView w, WebResourceRequest r, WebResourceError err) {
        if (r.isForMainFrame()) message("Revisa la red privada y el certificado de la PC.");
      }
    });
    nc.setDownloadListener((u, a, c, m, l) -> message("Para descargar archivos abre NC Operativo en el navegador."));
    panel.addView(nc, -1, -1);
    pocket.setVisibility(View.GONE);
    root.addView(panel);
    nc.loadUrl(origin + path);
  }

  private void closeNC() {
    root.removeView(panel);
    panel.removeView(nc);
    nc.destroy();
    nc = null;
    panel = null;
    pocket.setVisibility(View.VISIBLE);
    pocket.evaluateJavascript("window.refreshPocket()", null);
  }
  private void back() {
    if (nc != null) {
      if (nc.canGoBack()) nc.goBack();
      else closeNC();
    } else pocket.evaluateJavascript("window.pocketBack()", null);
  }
  @Override public void onBackPressed() { back(); }
  @Override protected void onDestroy() {
    root.removeAllViews();
    if (nc != null) { panel.removeView(nc); nc.destroy(); }
    if (pocket != null) pocket.destroy();
    super.onDestroy();
  }
}
