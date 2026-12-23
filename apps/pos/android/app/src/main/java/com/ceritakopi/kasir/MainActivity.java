package com.ceritakopi.kasir;

import android.os.Bundle;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(ExportFilePlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        getOnBackPressedDispatcher().addCallback(this, new BackToPreviousPage());
    }

    /**
     * Android's back button goes to the page before, like in a browser. On the
     * first page, it leaves the app. Capacitor leaves this to a plugin.
     */
    private class BackToPreviousPage extends OnBackPressedCallback {

        BackToPreviousPage() {
            super(true);
        }

        @Override
        public void handleOnBackPressed() {
            WebView webView = getBridge().getWebView();
            if (webView.canGoBack()) {
                webView.goBack();
                return;
            }
            setEnabled(false);
            getOnBackPressedDispatcher().onBackPressed();
            setEnabled(true);
        }
    }
}
