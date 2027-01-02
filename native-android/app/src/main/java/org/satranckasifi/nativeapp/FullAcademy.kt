package org.satranckasifi.nativeapp

import android.annotation.SuppressLint
import android.net.Uri
import android.webkit.CookieManager
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.webkit.PermissionRequest
import android.webkit.WebSettings
import android.view.ViewGroup
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import java.io.ByteArrayInputStream
import java.net.URI

internal fun sameAcademyOrigin(url:String,origin:String):Boolean=runCatching{
    val u=URI(url);val o=URI(origin)
    u.scheme=="https"&&u.host.equals(o.host,ignoreCase=true)&&u.rawUserInfo==null&&
        (if(u.port==-1)443 else u.port)==(if(o.port==-1)443 else o.port)
}.getOrDefault(false)

internal fun academyDocument(url:String,origin:String):Boolean=runCatching{
    if(!sameAcademyOrigin(url,origin))false else {
        val u=URI(url)
        val path=u.path.orEmpty()
        path.matches(Regex("/learn/personal/[A-Za-z0-9_-]+\\.html"))||path=="/learn/personal/"
    }
}.getOrDefault(false)

/** One retained education view while moving to an incoming match; no JS bridge or TLS bypass. */
internal class AcademySession {
    var view:WebView?=null
    fun close(){
        val old=view?:return
        view=null
        (old.parent as? ViewGroup)?.removeView(old)
        old.stopLoading();old.destroy()
    }
}

@SuppressLint("SetJavaScriptEnabled")
@Composable
internal fun FullAcademy(m:KasifModel,session:AcademySession,modifier:Modifier=Modifier,exit:(Int)->Unit){
    val origin=BuildConfig.SERVER_ORIGIN
    val context=LocalContext.current
    var ready by remember(session){mutableStateOf(session.view!=null)}
    var fault by remember(session){mutableStateOf("")}
    var loading by remember(session){mutableStateOf(session.view==null)}
    val navigate by rememberUpdatedState(exit)
    LaunchedEffect(session){
        if(session.view==null)m.api.attachAcademySession{ok->ready=ok;if(!ok){loading=false;fault="Eğitim oturumu açılamadı. Tekrar giriş yap."}}
    }
    fun flush(){session.view?.evaluateJavascript("window.proTraining?.sync(true);",null)}
    DisposableEffect(session){onDispose{flush();session.view?.onPause()}}
    BackHandler{
        val w=session.view
        if(w?.canGoBack()==true)w.goBack() else {flush();m.fullAcademy=false}
    }
    Column(modifier){
        if(loading)LinearProgressIndicator(Modifier.fillMaxWidth())
        if(fault.isNotBlank()){
            Text(fault,Modifier.padding(8.dp),color=MaterialTheme.colorScheme.error)
            TextButton(onClick={fault="";session.view?.reload()}){Text("Yeniden yükle")}
        }
        if(ready)AndroidView(
            modifier=Modifier.fillMaxSize(),
            factory={
                session.view?.let{w->(w.parent as? ViewGroup)?.removeView(w);w.onResume();return@AndroidView w}
                WebView(context).apply{
                    session.view=this
                    settings.javaScriptEnabled=true
                    settings.domStorageEnabled=true
                    settings.allowFileAccess=false
                    settings.allowContentAccess=false
                    settings.javaScriptCanOpenWindowsAutomatically=false
                    settings.setSupportMultipleWindows(false)
                    settings.mixedContentMode=WebSettings.MIXED_CONTENT_NEVER_ALLOW
                    settings.setGeolocationEnabled(false)
                    settings.mediaPlaybackRequiresUserGesture=true
                    CookieManager.getInstance().setAcceptThirdPartyCookies(this,false)
                    webChromeClient=object:WebChromeClient(){
                        override fun onPermissionRequest(request:PermissionRequest){request.deny()}
                    }
                    webViewClient=object:WebViewClient(){
                        override fun shouldOverrideUrlLoading(view:WebView,request:WebResourceRequest):Boolean{
                            val url=request.url.toString()
                            if(academyDocument(url,origin))return false
                            if(request.isForMainFrame&&sameAcademyOrigin(url,origin)&&request.url.path=="/"){
                                flush()
                                val tab=when(request.url.getQueryParameter("view")){"play"->2;"school"->if(request.url.getQueryParameter("section")=="tournaments")3 else 6;else->0}
                                navigate(tab)
                            }else if(request.isForMainFrame){fault="Bu bağlantı eğitim alanının dışında."}
                            return true
                        }
                        override fun shouldInterceptRequest(view:WebView,request:WebResourceRequest):WebResourceResponse?{
                            val url=request.url.toString()
                            if(sameAcademyOrigin(url,origin)||request.url.scheme in listOf("blob","data"))return null
                            return WebResourceResponse("text/plain","UTF-8",403,"Forbidden",emptyMap(),ByteArrayInputStream(ByteArray(0)))
                        }
                        override fun onPageStarted(view:WebView,url:String,icon:android.graphics.Bitmap?){loading=true}
                        override fun onPageFinished(view:WebView,url:String){
                            loading=false
                            // Native bottom bar is the single app navigation; lesson navigation stays intact.
                            view.evaluateJavascript("document.querySelector('kasif-navigation')?.style.setProperty('display','none','important');",null)
                        }
                        override fun onReceivedError(view:WebView,request:WebResourceRequest,error:android.webkit.WebResourceError){
                            if(request.isForMainFrame){loading=false;fault="Eğitim ekranı yüklenemedi. Sunucu bağlantısını kontrol et."}
                        }
                    }
                    setDownloadListener{_,_,_,_,_->fault="Dosya indirme ve yedek aktarımı için web tarayıcısını kullan."}
                    loadUrl(origin+"/learn/personal/coach6.html#learn")
                }
            },
            update={it.onResume()}
        )
    }
}
