package org.satranckasifi.nativeapp

import android.annotation.SuppressLint
import android.net.Uri
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView

// Hosted challenge only; no Javascript bridge, credentials or app session are exposed.
@SuppressLint("SetJavaScriptEnabled")
@Composable
internal fun AuthCaptcha(url:String,action:String,onToken:(String)->Unit){
    val base=Uri.parse(url)
    if(base.scheme!="https"||base.host.isNullOrBlank()||base.path!="/auth-captcha"){
        Text("Güvenlik doğrulama hizmeti henüz hazır değil.")
        return
    }
    val callback=rememberUpdatedState(onToken)
    AndroidView(
        factory={ctx->
            WebView(ctx).apply{
                settings.javaScriptEnabled=true
                settings.domStorageEnabled=true
                settings.allowFileAccess=false
                settings.allowContentAccess=false
                settings.mixedContentMode=android.webkit.WebSettings.MIXED_CONTENT_NEVER_ALLOW
                contentDescription="Güvenlik doğrulaması"
                webViewClient=object:WebViewClient(){
                    override fun shouldOverrideUrlLoading(view:WebView,request:WebResourceRequest):Boolean{
                        if(!request.isForMainFrame)return false
                        val target=request.url
                        if(target.scheme==base.scheme&&target.host==base.host&&target.port==base.port&&target.path=="/auth-captcha-done"){
                            val token=target.fragment.orEmpty()
                            if(token.isNotBlank()&&token.length<=2048)callback.value(token)
                            return true
                        }
                        return !(target.scheme==base.scheme&&target.host==base.host&&target.port==base.port&&target.path==base.path)
                    }
                }
                loadUrl(base.buildUpon().appendQueryParameter("action",action).build().toString())
            }
        },
        modifier=Modifier.fillMaxWidth().height(205.dp),
        onReset=null,
        onRelease={it.stopLoading();it.destroy()}
    )
}
