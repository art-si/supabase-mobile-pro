package com.minshenglubiao.civicguide.debug;

import android.net.Uri;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeWebViewClient;
import java.io.ByteArrayInputStream;
import java.io.FilterInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.HashMap;
import java.util.Map;

/** Adapts the SDK's required root route to Civic's fixed HTTPS Edge Function. */
public class CivicMapWebViewClient extends BridgeWebViewClient {
    public CivicMapWebViewClient(Bridge bridge) { super(bridge); }

    @Override
    public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
        Uri uri = request.getUrl();
        String host = uri.getHost();
        String path = uri.getEncodedPath();
        if (!"https".equals(uri.getScheme()) || host == null || !host.matches("[a-z0-9]{20}\\.supabase\\.co")
                || uri.getPort() != -1 || path == null || !path.startsWith("/_AMapService/")) {
            return super.shouldInterceptRequest(view, request);
        }
        if (!"GET".equals(request.getMethod()) || !(path.equals("/_AMapService/health")
                || path.equals("/_AMapService/v3/log/init") || path.equals("/_AMapService/v4/map/styles"))) {
            return error(404, "Not Found");
        }
        String query = uri.getEncodedQuery();
        if (query != null && query.length() > 4096) return error(400, "Bad Request");
        HttpURLConnection connection = null;
        try {
            String target = "https://" + host + "/functions/v1/civic-amap" + path + (query == null ? "" : "?" + query);
            connection = (HttpURLConnection) new URL(target).openConnection();
            connection.setInstanceFollowRedirects(false);
            connection.setConnectTimeout(10000);
            connection.setReadTimeout(10000);
            connection.setRequestMethod("GET");
            connection.setRequestProperty("Origin", "https://localhost");
            int status = connection.getResponseCode();
            if (status < 200 || status >= 300) {
                connection.disconnect();
                return error(status >= 400 && status <= 599 ? status : 502, "Map Service Error");
            }
            String contentType = connection.getContentType();
            String mime = contentType == null ? "application/octet-stream" : contentType.split(";", 2)[0];
            Map<String, String> headers = new HashMap<>();
            headers.put("Access-Control-Allow-Origin", "https://localhost");
            headers.put("Cache-Control", "no-store");
            final HttpURLConnection active = connection;
            InputStream stream = status == 204 ? new ByteArrayInputStream(new byte[0]) : connection.getInputStream();
            InputStream body = new FilterInputStream(stream) {
                @Override public void close() throws IOException { try { super.close(); } finally { active.disconnect(); } }
            };
            return new WebResourceResponse(mime, "UTF-8", status, status == 204 ? "No Content" : "OK", headers, body);
        } catch (IOException | IllegalArgumentException exception) {
            if (connection != null) connection.disconnect();
            return error(502, "Map Service Unavailable");
        }
    }

    private WebResourceResponse error(int status, String message) {
        Map<String, String> headers = new HashMap<>();
        headers.put("Access-Control-Allow-Origin", "https://localhost");
        headers.put("Cache-Control", "no-store");
        return new WebResourceResponse("text/plain", "UTF-8", status, message, headers,
            new ByteArrayInputStream(new byte[0]));
    }
}
