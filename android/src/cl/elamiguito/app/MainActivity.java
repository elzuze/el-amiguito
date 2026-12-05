package cl.elamiguito.app;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.InputType;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.view.inputmethod.EditorInfo;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.ScrollView;
import android.widget.TextView;

import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.net.URL;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

/**
 * App de El Amiguito para tablets y celulares Android.
 * Abre el sistema que corre en la computadora del local (http://192.168.x.x:3000) a pantalla completa.
 * La primera vez busca sola el servidor en el WiFi; si la dirección cambia, lo vuelve a buscar.
 * Si se compiló con una dirección en la nube (res/values/config.xml), abre esa dirección directamente.
 */
public class MainActivity extends Activity {

    private static final int PUERTO = 3000;
    private static final int PAPEL = Color.rgb(0xFB, 0xF4, 0xE6);
    private static final int TINTA = Color.rgb(0x2B, 0x1A, 0x10);
    private static final int TINTA_2 = Color.rgb(0x76, 0x5A, 0x43);
    private static final int MADERA = Color.rgb(0x22, 0x13, 0x0A);
    private static final int ROJO = Color.rgb(0xB5, 0x46, 0x2A);

    private final Handler principal = new Handler(Looper.getMainLooper());
    private SharedPreferences prefs;
    private FrameLayout raiz;
    private WebView web;
    private boolean buscando = false;
    private boolean webCargada = false;

    @Override
    protected void onCreate(Bundle estado) {
        super.onCreate(estado);
        prefs = getSharedPreferences("el_amiguito", MODE_PRIVATE);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); // la cocina y la caja no se apagan
        raiz = new FrameLayout(this);
        raiz.setBackgroundColor(PAPEL);
        setContentView(raiz);
        pantallaCompleta();

        String nube = getString(R.string.servidor_predeterminado).trim();
        String guardado = prefs.getString("servidor", null);
        if (guardado == null && !nube.isEmpty()) {
            guardado = normalizar(nube);
            prefs.edit().putString("servidor", guardado).apply();
        }
        if (guardado != null) abrir(guardado);
        else buscarServidor(true);
    }

    @Override
    public void onWindowFocusChanged(boolean foco) {
        super.onWindowFocusChanged(foco);
        if (foco) pantallaCompleta();
    }

    @SuppressWarnings("deprecation")
    private void pantallaCompleta() {
        getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                        | View.SYSTEM_UI_FLAG_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                        | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN);
    }

    // ---------------------------------------------------------------- web

    private void abrir(String servidor) {
        if (web == null) crearWeb();
        raiz.removeAllViews();
        raiz.addView(web);
        webCargada = false;
        web.loadUrl(servidor + "/");
    }

    private void crearWeb() {
        web = new WebView(this);
        web.setBackgroundColor(PAPEL);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);          // la sesión del trabajador se guarda en localStorage
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setUserAgentString(s.getUserAgentString() + " ElAmiguitoApp/1.0");
        web.addJavascriptInterface(new Puente(), "ElAmiguitoApp");
        // la cookie identifica a este dispositivo ante el servidor (dispositivos autorizados)
        CookieManager.getInstance().setAcceptCookie(true);
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) {
                Uri u = req.getUrl();
                String servidor = prefs.getString("servidor", "");
                if (u.toString().startsWith(servidor)) return false;
                // enlaces externos (por ejemplo, fuentes o ayuda) se abren en el navegador
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception ignorado) { }
                return true;
            }

            @Override
            public void onPageFinished(WebView v, String url) {
                webCargada = true;
            }

            @Override
            public void onReceivedError(WebView v, WebResourceRequest req, WebResourceError err) {
                if (!req.isForMainFrame()) return;
                String servidor = prefs.getString("servidor", "");
                if (servidor.startsWith("https://")) {
                    // servidor en la nube: no hay nada que buscar en el WiFi, solo esperar a que vuelva internet
                    pantallaSinInternet(servidor);
                } else {
                    // la computadora del local pudo cambiar de dirección: buscarla de nuevo antes de mostrar el error
                    buscarServidor(false);
                }
            }
        });
    }

    /** Lo que la página puede pedirle a la app. */
    private class Puente {
        @JavascriptInterface
        public void cambiarServidor() {
            principal.post(new Runnable() {
                @Override public void run() { pantallaServidor(null); }
            });
        }

        @JavascriptInterface
        public String version() { return "1.0.0"; }
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (web != null && web.getParent() != null && web.canGoBack()) web.goBack();
        else moveTaskToBack(true); // no cerrar la app por accidente
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) web.onResume();
    }

    @Override
    protected void onPause() {
        CookieManager.getInstance().flush();
        if (web != null) web.onPause();
        super.onPause();
    }

    // ---------------------------------------------------------------- búsqueda del servidor

    private void buscarServidor(final boolean primeraVez) {
        if (buscando) return;
        buscando = true;
        pantallaBuscando(primeraVez ? "Buscando el sistema del restaurante en el WiFi…" : "Reconectando con el restaurante…");
        final String anterior = prefs.getString("servidor", null);
        new Thread(new Runnable() {
            @Override public void run() {
                String encontrado = null;
                if (anterior != null && esServidor(anterior, 2500)) encontrado = anterior;
                if (encontrado == null) encontrado = escanearRed();
                final String resultado = encontrado;
                principal.post(new Runnable() {
                    @Override public void run() {
                        buscando = false;
                        if (resultado != null) {
                            prefs.edit().putString("servidor", resultado).apply();
                            abrir(resultado);
                        } else {
                            pantallaServidor(primeraVez ? null : "No se encontró el sistema. ¿La computadora del local está encendida y esta tablet está en el WiFi del restaurante?");
                        }
                    }
                });
            }
        }).start();
    }

    /** Revisa todas las direcciones de la red local (x.x.x.1 a x.x.x.254) buscando El Amiguito. */
    private String escanearRed() {
        List<String> prefijos = new ArrayList<>();
        try {
            for (NetworkInterface ni : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!ni.isUp() || ni.isLoopback()) continue;
                for (InetAddress a : Collections.list(ni.getInetAddresses())) {
                    if (a instanceof Inet4Address && a.isSiteLocalAddress()) {
                        String ip = a.getHostAddress();
                        prefijos.add(ip.substring(0, ip.lastIndexOf('.') + 1));
                    }
                }
            }
        } catch (Exception ignorado) { }
        if (prefijos.isEmpty()) return null;

        final AtomicReference<String> hallado = new AtomicReference<>(null);
        ExecutorService hilos = Executors.newFixedThreadPool(48);
        for (String prefijo : prefijos) {
            for (int i = 1; i <= 254; i++) {
                final String url = "http://" + prefijo + i + ":" + PUERTO;
                hilos.execute(new Runnable() {
                    @Override public void run() {
                        if (hallado.get() == null && esServidor(url, 900)) hallado.compareAndSet(null, url);
                    }
                });
            }
        }
        hilos.shutdown();
        try { hilos.awaitTermination(25, TimeUnit.SECONDS); } catch (InterruptedException ignorado) { }
        hilos.shutdownNow();
        return hallado.get();
    }

    /** ¿En esa dirección responde El Amiguito? (pregunta /api/inicio, que no requiere sesión) */
    private static boolean esServidor(String base, int espera) {
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(base + "/api/inicio").openConnection();
            c.setConnectTimeout(espera);
            c.setReadTimeout(espera);
            c.setUseCaches(false);
            if (c.getResponseCode() != 200) return false;
            InputStream in = c.getInputStream();
            byte[] buf = new byte[512];
            int n = in.read(buf);
            in.close();
            return n > 0 && new String(buf, 0, n, "UTF-8").contains("necesitaDueno");
        } catch (Exception e) {
            return false;
        } finally {
            if (c != null) c.disconnect();
        }
    }

    /** "192.168.1.20" → http://192.168.1.20:3000 · "mirestaurante.up.railway.app" → https://mirestaurante.up.railway.app */
    private static String normalizar(String texto) {
        String t = texto.trim().replace(" ", "");
        if (t.isEmpty()) return null;
        while (t.endsWith("/")) t = t.substring(0, t.length() - 1);
        if (!t.startsWith("http://") && !t.startsWith("https://")) {
            boolean local = t.matches("^(\\d{1,3}\\.){3}\\d{1,3}(:\\d+)?$") || t.startsWith("localhost");
            t = (local ? "http://" : "https://") + t;
        }
        if (t.startsWith("http://") && !t.matches("^http://[^/]+:\\d+$")) t = t + ":" + PUERTO;
        return t;
    }

    // ---------------------------------------------------------------- pantallas nativas

    private int dp(float v) {
        return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics());
    }

    private LinearLayout tarjeta() {
        LinearLayout caja = new LinearLayout(this);
        caja.setOrientation(LinearLayout.VERTICAL);
        caja.setPadding(dp(28), dp(28), dp(28), dp(28));
        GradientDrawable fondo = new GradientDrawable();
        fondo.setColor(Color.WHITE);
        fondo.setCornerRadius(dp(8));
        fondo.setStroke(dp(1), Color.rgb(0xE4, 0xD3, 0xB5));
        caja.setBackground(fondo);
        return caja;
    }

    private void mostrar(View contenido) {
        if (web != null) web.stopLoading();
        raiz.removeAllViews();
        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        LinearLayout centro = new LinearLayout(this);
        centro.setGravity(Gravity.CENTER);
        centro.setPadding(dp(20), dp(20), dp(20), dp(20));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(Math.min(dp(520), getResources().getDisplayMetrics().widthPixels - dp(40)), LinearLayout.LayoutParams.WRAP_CONTENT);
        centro.addView(contenido, lp);
        scroll.addView(centro);
        raiz.addView(scroll);
    }

    private TextView texto(String t, float tam, int color, boolean negrita) {
        TextView v = new TextView(this);
        v.setText(t);
        v.setTextSize(TypedValue.COMPLEX_UNIT_SP, tam);
        v.setTextColor(color);
        if (negrita) v.setTypeface(Typeface.create(Typeface.SERIF, Typeface.BOLD));
        v.setLineSpacing(0, 1.15f);
        return v;
    }

    private Button boton(String t, boolean principal) {
        Button b = new Button(this);
        b.setText(t);
        b.setAllCaps(false);
        b.setTextSize(TypedValue.COMPLEX_UNIT_SP, 18);
        b.setTextColor(principal ? Color.WHITE : TINTA);
        b.setMinHeight(dp(56));
        GradientDrawable f = new GradientDrawable();
        f.setCornerRadius(dp(6));
        if (principal) f.setColor(ROJO);
        else { f.setColor(Color.WHITE); f.setStroke(dp(2), Color.rgb(0xD9, 0xC4, 0xA0)); }
        b.setBackground(f);
        return b;
    }

    private void pantallaBuscando(String mensaje) {
        LinearLayout c = tarjeta();
        c.setGravity(Gravity.CENTER_HORIZONTAL);
        c.addView(texto("El Amiguito", 34, MADERA, true));
        ProgressBar p = new ProgressBar(this);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(dp(56), dp(56));
        lp.setMargins(0, dp(24), 0, dp(16));
        c.addView(p, lp);
        TextView m = texto(mensaje, 18, TINTA_2, false);
        m.setGravity(Gravity.CENTER);
        c.addView(m);
        mostrar(c);
    }

    private void pantallaServidor(String error) {
        LinearLayout c = tarjeta();
        c.addView(texto("Conectar con el restaurante", 28, MADERA, true));
        TextView ayuda = texto("Escribe la dirección que aparece en la app del dueño, en Seguridad → Conectar tablets (por ejemplo 192.168.1.20 o mirestaurante.up.railway.app).", 17, TINTA_2, false);
        ayuda.setPadding(0, dp(10), 0, dp(18));
        c.addView(ayuda);

        if (error != null) {
            TextView e = texto(error, 16, Color.rgb(0x8A, 0x2A, 0x14), false);
            e.setPadding(dp(12), dp(10), dp(12), dp(10));
            GradientDrawable f = new GradientDrawable();
            f.setColor(Color.rgb(0xFB, 0xE6, 0xDE));
            f.setCornerRadius(dp(6));
            e.setBackground(f);
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, -2);
            lp.setMargins(0, 0, 0, dp(16));
            c.addView(e, lp);
        }

        final EditText campo = new EditText(this);
        campo.setHint("192.168.1.20");
        campo.setTextSize(TypedValue.COMPLEX_UNIT_SP, 24);
        campo.setSingleLine(true);
        campo.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        campo.setImeOptions(EditorInfo.IME_ACTION_GO);
        String actual = prefs.getString("servidor", null);
        if (actual != null) campo.setText(actual.replace("https://", "").replace("http://", "").replace(":" + PUERTO, ""));
        c.addView(campo, new LinearLayout.LayoutParams(-1, -2));

        Button conectar = boton("Conectar", true);
        LinearLayout.LayoutParams lpb = new LinearLayout.LayoutParams(-1, -2);
        lpb.setMargins(0, dp(18), 0, dp(10));
        c.addView(conectar, lpb);
        Button buscar = boton("Buscar solo en el WiFi", false);
        c.addView(buscar, new LinearLayout.LayoutParams(-1, -2));

        conectar.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { probarYAbrir(campo.getText().toString()); }
        });
        campo.setOnEditorActionListener(new TextView.OnEditorActionListener() {
            @Override public boolean onEditorAction(TextView v, int id, android.view.KeyEvent e) {
                probarYAbrir(campo.getText().toString());
                return true;
            }
        });
        buscar.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { buscarServidor(false); }
        });
        mostrar(c);
    }

    private void pantallaSinInternet(final String servidor) {
        LinearLayout c = tarjeta();
        c.setGravity(Gravity.CENTER_HORIZONTAL);
        c.addView(texto("Sin conexión", 30, MADERA, true));
        TextView m = texto("No se puede llegar al sistema. Revisa el WiFi o los datos móviles. Se reintenta solo cada 5 segundos.", 18, TINTA_2, false);
        m.setGravity(Gravity.CENTER);
        m.setPadding(0, dp(12), 0, dp(18));
        c.addView(m);
        Button reintentar = boton("Reintentar ahora", true);
        c.addView(reintentar, new LinearLayout.LayoutParams(-1, -2));
        Button cambiar = boton("Cambiar de servidor", false);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, -2);
        lp.setMargins(0, dp(10), 0, 0);
        c.addView(cambiar, lp);
        final Runnable intento = new Runnable() {
            @Override public void run() {
                if (web != null && web.getParent() == null && !buscando) probarYAbrirSilencioso(servidor, this);
            }
        };
        reintentar.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { principal.removeCallbacks(intento); abrir(servidor); }
        });
        cambiar.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { principal.removeCallbacks(intento); pantallaServidor(null); }
        });
        mostrar(c);
        principal.postDelayed(intento, 5000);
    }

    private void probarYAbrirSilencioso(final String servidor, final Runnable reintento) {
        new Thread(new Runnable() {
            @Override public void run() {
                final boolean ok = respondeAlgo(servidor);
                principal.post(new Runnable() {
                    @Override public void run() {
                        if (ok) abrir(servidor); else principal.postDelayed(reintento, 5000);
                    }
                });
            }
        }).start();
    }

    /** En la nube, un dispositivo sin autorizar recibe 403 en la API: igual cuenta como "hay conexión". */
    private static boolean respondeAlgo(String base) {
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(base + "/api/salud").openConnection();
            c.setConnectTimeout(4000);
            c.setReadTimeout(4000);
            return c.getResponseCode() > 0;
        } catch (Exception e) {
            return false;
        } finally {
            if (c != null) c.disconnect();
        }
    }

    private void probarYAbrir(String escrito) {
        final String url = normalizar(escrito);
        if (url == null) return;
        pantallaBuscando("Conectando con " + url.replace("http://", "") + "…");
        new Thread(new Runnable() {
            @Override public void run() {
                final boolean ok = url.startsWith("https://") ? respondeAlgo(url) : esServidor(url, 4000);
                principal.post(new Runnable() {
                    @Override public void run() {
                        if (ok) {
                            prefs.edit().putString("servidor", url).apply();
                            abrir(url);
                        } else {
                            pantallaServidor("No responde " + url.replace("http://", "") + ". Revisa la dirección y que la computadora del local esté encendida.");
                        }
                    }
                });
            }
        }).start();
    }
}
