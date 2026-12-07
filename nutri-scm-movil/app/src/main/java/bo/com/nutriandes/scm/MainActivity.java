package bo.com.nutriandes.scm;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.webkit.CookieManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

/**
 * NutriSCM móvil para Android.
 *
 * Contenedor nativo de la app web /m/ del servidor NutriSCM (recolector y transportista).
 * La app se carga desde el propio servidor, así la sesión (cookie) y el modo sin conexión
 * (service worker + cola local) funcionan igual que en el navegador. La dirección del
 * servidor se guarda en el teléfono y se cambia desde la pantalla de configuración.
 */
public class MainActivity extends Activity {

    static final String ACTION_CONFIG = "bo.com.nutriandes.scm.CONFIG";
    private static final String PREFS = "nscm";
    private static final String KEY_SERVER = "server";
    private static final String SETUP = "file:///android_asset/setup.html";
    private static final int NAVY = 0xFF0F2350;

    private WebView web;
    private SharedPreferences prefs;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        prefs = getSharedPreferences(PREFS, Context.MODE_PRIVATE);

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(NAVY);
        web = new WebView(this);
        web.setBackgroundColor(Color.WHITE);
        root.addView(web, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);
        applySystemBars(root);
        configureWebView();

        if (savedInstanceState != null) {
            web.restoreState(savedInstanceState);
            if (web.getUrl() != null) return;
        }
        route(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        route(intent);
    }

    /** Abre la configuración (atajo "Cambiar servidor" o primer uso) o la app del servidor. */
    private void route(Intent intent) {
        String server = prefs.getString(KEY_SERVER, null);
        if (server == null || (intent != null && ACTION_CONFIG.equals(intent.getAction()))) {
            showSetup(server, null);
        } else {
            openServer(server);
        }
    }

    private void openServer(String server) {
        web.getSettings().setCacheMode(isOnline()
                ? WebSettings.LOAD_DEFAULT : WebSettings.LOAD_CACHE_ELSE_NETWORK);
        web.loadUrl(server + "/m/");
    }

    private void showSetup(String server, String error) {
        StringBuilder url = new StringBuilder(SETUP).append("?v=1");
        if (server != null) url.append("&url=").append(Uri.encode(server));
        if (error != null) url.append("&err=").append(Uri.encode(error));
        web.loadUrl(url.toString());
    }

    private void configureWebView() {
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);          // m.js
        s.setDomStorageEnabled(true);          // cola sin conexión en localStorage
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(false);           // los assets propios no lo necesitan
        s.setAllowContentAccess(false);
        s.setMediaPlaybackRequiresUserGesture(true);
        s.setUserAgentString(s.getUserAgentString() + " NutriSCM-Android/" + BuildInfo.VERSION);

        CookieManager cookies = CookieManager.getInstance();
        cookies.setAcceptCookie(true);
        cookies.setAcceptThirdPartyCookies(web, false);

        web.setWebChromeClient(new WebChromeClient()); // alert/confirm nativos
        web.setWebViewClient(new Client());
    }

    private final class Client extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            String scheme = uri.getScheme() == null ? "" : uri.getScheme();

            // Órdenes de la pantalla de configuración. Solo se aceptan si vienen de ella.
            if (scheme.equals("nscm")) {
                String current = view.getUrl();
                if (current != null && current.startsWith(SETUP)) handleSetupCommand(uri);
                return true;
            }

            if (scheme.equals("http") || scheme.equals("https")) {
                String server = prefs.getString(KEY_SERVER, null);
                if (server != null && sameOrigin(uri, Uri.parse(server))) return false;
                openExternal(uri); // enlaces a otros sitios: navegador del sistema
                return true;
            }

            openExternal(uri); // tel:, mailto:, etc.
            return true;
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            if (!request.isForMainFrame()) return;
            String url = request.getUrl().toString();
            if (url.startsWith("file:")) return;
            String server = prefs.getString(KEY_SERVER, null);
            showSetup(server, "No se pudo abrir " + url + " (" + error.getDescription() + ")");
        }
    }

    private void handleSetupCommand(Uri uri) {
        String cmd = uri.getHost() == null ? "" : uri.getHost();
        if (cmd.equals("save")) {
            String server = normalize(uri.getQueryParameter("url"));
            if (server == null) {
                showSetup(uri.getQueryParameter("url"), "La dirección no es válida. Ejemplo: 192.168.1.20:8070");
                return;
            }
            prefs.edit().putString(KEY_SERVER, server).apply();
            web.clearHistory();
            openServer(server);
        } else if (cmd.equals("retry")) {
            String server = prefs.getString(KEY_SERVER, null);
            if (server != null) openServer(server); else showSetup(null, null);
        }
    }

    /** "192.168.1.20:8070" -> "http://192.168.1.20:8070" (sin barra final ni /m). */
    static String normalize(String raw) {
        if (raw == null) return null;
        String s = raw.trim();
        if (s.isEmpty()) return null;
        if (!s.matches("(?i)^https?://.*")) s = "http://" + s;
        while (s.endsWith("/")) s = s.substring(0, s.length() - 1);
        if (s.toLowerCase().endsWith("/m")) s = s.substring(0, s.length() - 2);
        Uri u = Uri.parse(s);
        if (u.getHost() == null || u.getHost().isEmpty()) return null;
        String path = u.getPath();
        if (path != null && !path.isEmpty() && !path.equals("/")) return null;
        String scheme = u.getScheme().toLowerCase();
        return scheme + "://" + u.getHost() + (u.getPort() > 0 ? ":" + u.getPort() : "");
    }

    private static boolean sameOrigin(Uri a, Uri b) {
        return eq(a.getScheme(), b.getScheme()) && eq(a.getHost(), b.getHost()) && port(a) == port(b);
    }

    private static boolean eq(String x, String y) {
        return x != null && x.equalsIgnoreCase(y);
    }

    private static int port(Uri u) {
        if (u.getPort() > 0) return u.getPort();
        return "https".equalsIgnoreCase(u.getScheme()) ? 443 : 80;
    }

    private void openExternal(Uri uri) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, uri));
        } catch (ActivityNotFoundException ignored) {
            // Ninguna app puede abrirlo: se ignora.
        }
    }

    private boolean isOnline() {
        ConnectivityManager cm = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
        if (cm == null) return true;
        Network n = cm.getActiveNetwork();
        if (n == null) return false;
        NetworkCapabilities c = cm.getNetworkCapabilities(n);
        return c != null && c.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET);
    }

    /** Barras del sistema azul marino. En Android 11+ la app dibuja bajo ellas y deja margen. */
    @SuppressWarnings("deprecation")
    private void applySystemBars(View root) {
        getWindow().setStatusBarColor(NAVY);
        getWindow().setNavigationBarColor(NAVY);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((v, insets) -> {
                android.graphics.Insets bars = insets.getInsets(WindowInsets.Type.systemBars());
                android.graphics.Insets ime = insets.getInsets(WindowInsets.Type.ime());
                v.setPadding(bars.left, bars.top, bars.right, Math.max(bars.bottom, ime.bottom));
                return WindowInsets.CONSUMED;
            });
        }
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        web.saveState(outState);
    }

    @Override
    protected void onPause() {
        super.onPause();
        CookieManager.getInstance().flush(); // conservar la sesión
        web.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
    }

    @Override
    protected void onDestroy() {
        if (web != null) {
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }
}
