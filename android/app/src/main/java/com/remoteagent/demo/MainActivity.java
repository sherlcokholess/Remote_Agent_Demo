package com.remoteagent.demo;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.View;
import android.view.Window;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.ImageButton;
import android.widget.LinearLayout;
import android.widget.Toast;

public class MainActivity extends Activity {
    private static final String PREFS = "remote_agent";
    private static final String KEY_URL = "base_url";
    private static final String DEFAULT_URL = "http://192.168.3.10:8765";

    private WebView webView;
    private EditText urlInput;
    private LinearLayout urlBar;
    private String baseUrl;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        Window window = getWindow();
        window.setStatusBarColor(Color.parseColor("#0b0f14"));
        window.setNavigationBarColor(Color.parseColor("#0b0f14"));

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#0b0f14"));

        urlBar = new LinearLayout(this);
        urlBar.setBackgroundColor(Color.parseColor("#121820"));
        urlBar.setOrientation(LinearLayout.HORIZONTAL);
        urlBar.setPadding(dp(8), dp(8), dp(8), dp(8));
        FrameLayout.LayoutParams barLp = new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.WRAP_CONTENT);
        barLp.gravity = android.view.Gravity.TOP;
        urlBar.setLayoutParams(barLp);

        urlInput = new EditText(this);
        urlInput.setSingleLine(true);
        urlInput.setHint("http://192.168.3.10:8765");
        urlInput.setTextColor(Color.parseColor("#e6edf3"));
        urlInput.setHintTextColor(Color.parseColor("#6b7280"));
        urlInput.setBackgroundColor(Color.parseColor("#0b0f14"));
        LinearLayout.LayoutParams inputLp = new LinearLayout.LayoutParams(
                0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
        inputLp.setMargins(0, 0, dp(8), 0);
        urlInput.setLayoutParams(inputLp);

        ImageButton goBtn = new ImageButton(this);
        goBtn.setImageResource(android.R.drawable.ic_menu_send);
        goBtn.setBackgroundColor(Color.TRANSPARENT);
        goBtn.setColorFilter(Color.parseColor("#e6edf3"));
        goBtn.setContentDescription("打开");
        goBtn.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                navigate(urlInput.getText().toString().trim());
            }
        });

        urlBar.addView(urlInput);
        urlBar.addView(goBtn);

        webView = new WebView(this);
        FrameLayout.LayoutParams webLp = new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT);
        webLp.topMargin = dp(56);
        webView.setLayoutParams(webLp);

        root.addView(urlBar);
        root.addView(webView);
        setContentView(root);

        SharedPreferences sp = getSharedPreferences(PREFS, MODE_PRIVATE);
        baseUrl = sp.getString(KEY_URL, DEFAULT_URL);
        urlInput.setText(baseUrl);

        WebSettings ws = webView.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        ws.setDatabaseEnabled(true);
        ws.setMediaPlaybackRequiresUserGesture(false);
        ws.setLoadWithOverviewMode(true);
        ws.setUseWideViewPort(true);
        ws.setSupportZoom(false);
        ws.setBuiltInZoomControls(false);
        ws.setCacheMode(WebSettings.LOAD_DEFAULT);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            ws.setSafeBrowsingEnabled(false);
        }

        webView.setWebViewClient(new WebViewClient());
        webView.setWebChromeClient(new WebChromeClient());

        navigate(baseUrl);
    }

    private void navigate(String raw) {
        if (raw == null || raw.isEmpty()) return;
        String url = raw;
        if (!url.startsWith("http://") && !url.startsWith("https://")) {
            url = "http://" + url;
        }
        // strip trailing slash for consistency
        if (url.endsWith("/") && url.length() > 8) {
            url = url.substring(0, url.length() - 1);
        }
        baseUrl = url;
        getSharedPreferences(PREFS, MODE_PRIVATE).edit().putString(KEY_URL, url).apply();
        urlInput.setText(url);
        webView.loadUrl(url);
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (keyCode == KeyEvent.KEYCODE_BACK && webView.canGoBack()) {
            webView.goBack();
            return true;
        }
        if (keyCode == KeyEvent.KEYCODE_BACK) {
            // double-back to exit
            if (System.currentTimeMillis() - lastBack < 2000) {
                finish();
            } else {
                lastBack = System.currentTimeMillis();
                Toast.makeText(this, "再按一次退出", Toast.LENGTH_SHORT).show();
            }
            return true;
        }
        return super.onKeyDown(keyCode, event);
    }

    private long lastBack;

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }
}
