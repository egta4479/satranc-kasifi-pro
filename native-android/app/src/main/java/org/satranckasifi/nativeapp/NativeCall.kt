package org.satranckasifi.nativeapp

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.media.RingtoneManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import kotlinx.coroutines.*
import org.json.JSONObject
import org.webrtc.*
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException

private class NativeRtc(context:Context,private val video:Boolean,credentials:JSONObject) {
    private val app=context.applicationContext
    private val egl=EglBase.create()
    private val factory:PeerConnectionFactory
    val local=SurfaceViewRenderer(context)
    val remote=SurfaceViewRenderer(context)
    private val audioSource:AudioSource
    private val audioTrack:AudioTrack
    private var videoSource:VideoSource?=null
    private var videoTrack:VideoTrack?=null
    private var capturer:VideoCapturer?=null
    private var texture:SurfaceTextureHelper?=null
    private var closed=false
    private val peer:PeerConnection
    @Volatile var state="Bağlantı hazırlanıyor"
    init {
        PeerConnectionFactory.initialize(PeerConnectionFactory.InitializationOptions.builder(app).createInitializationOptions())
        factory=PeerConnectionFactory.builder()
            .setVideoEncoderFactory(DefaultVideoEncoderFactory(egl.eglBaseContext,true,true))
            .setVideoDecoderFactory(DefaultVideoDecoderFactory(egl.eglBaseContext)).createPeerConnectionFactory()
        local.init(egl.eglBaseContext,null);local.setMirror(true)
        remote.init(egl.eglBaseContext,null)
        val servers=credentials.objects("iceServers").flatMap{s->
            val urls=s.strings("urls").ifEmpty{listOf(s.optString("urls"))}.filter{it.startsWith("turn:")||it.startsWith("turns:")}
            urls.map{url->PeerConnection.IceServer.builder(url).setUsername(s.optString("username")).setPassword(s.optString("credential")).createIceServer()}
        }
        require(servers.isNotEmpty()&&credentials.optString("iceTransportPolicy")=="relay"){"TURN aktarma servisi gerekli."}
        val config=PeerConnection.RTCConfiguration(servers).apply {
            iceTransportsType=PeerConnection.IceTransportsType.RELAY
            sdpSemantics=PeerConnection.SdpSemantics.UNIFIED_PLAN
        }
        peer=requireNotNull(factory.createPeerConnection(config,object:PeerConnection.Observer{
            override fun onSignalingChange(s:PeerConnection.SignalingState){}
            override fun onIceConnectionChange(s:PeerConnection.IceConnectionState){state=when(s){PeerConnection.IceConnectionState.CONNECTED,PeerConnection.IceConnectionState.COMPLETED->"Görüşme açık";PeerConnection.IceConnectionState.FAILED->"Medya bağlantısı başarısız";else->s.name}}
            override fun onIceConnectionReceivingChange(b:Boolean){}
            override fun onIceGatheringChange(s:PeerConnection.IceGatheringState){}
            override fun onIceCandidate(c:IceCandidate){}
            override fun onIceCandidatesRemoved(c:Array<out IceCandidate>){}
            override fun onAddStream(s:MediaStream){}
            override fun onRemoveStream(s:MediaStream){}
            override fun onDataChannel(d:DataChannel){}
            override fun onRenegotiationNeeded(){}
            override fun onAddTrack(r:RtpReceiver,streams:Array<out MediaStream>){(r.track() as? VideoTrack)?.addSink(remote)}
        }))
        audioSource=factory.createAudioSource(MediaConstraints())
        audioTrack=factory.createAudioTrack("audio",audioSource)
        peer.addTrack(audioTrack,listOf("kasif"))
        if(video){
            val cameras:CameraEnumerator=if(Camera2Enumerator.isSupported(app))Camera2Enumerator(app) else Camera1Enumerator(false)
            val name=cameras.deviceNames.firstOrNull{cameras.isFrontFacing(it)}?:cameras.deviceNames.firstOrNull()
            val camera=name?.let{cameras.createCapturer(it,null)}
            requireNotNull(camera){"Kamera bulunamadı."}
            capturer=camera
            texture=SurfaceTextureHelper.create("KasifCamera",egl.eglBaseContext)
            val source=factory.createVideoSource(false);videoSource=source
            camera.initialize(texture,app,source.capturerObserver)
            camera.startCapture(640,480,20)
            val track=factory.createVideoTrack("video",source);videoTrack=track;track.addSink(local)
            peer.addTrack(track,listOf("kasif"))
        }
    }
    private suspend fun create(offer:Boolean):SessionDescription=suspendCancellableCoroutine{c->
        val observer=object:SdpObserver{
            override fun onCreateSuccess(s:SessionDescription){if(c.isActive)c.resume(s)}
            override fun onCreateFailure(s:String){if(c.isActive)c.resumeWithException(IllegalStateException(s))}
            override fun onSetSuccess(){}
            override fun onSetFailure(s:String){}
        }
        if(offer)peer.createOffer(observer,MediaConstraints())else peer.createAnswer(observer,MediaConstraints())
    }
    private suspend fun set(s:SessionDescription,local:Boolean)=suspendCancellableCoroutine<Unit>{c->
        val observer=object:SdpObserver{
            override fun onCreateSuccess(s:SessionDescription){}
            override fun onCreateFailure(s:String){}
            override fun onSetSuccess(){if(c.isActive)c.resume(Unit)}
            override fun onSetFailure(s:String){if(c.isActive)c.resumeWithException(IllegalStateException(s))}
        }
        if(local)peer.setLocalDescription(observer,s)else peer.setRemoteDescription(observer,s)
    }
    suspend fun localSdp(offer:Boolean):String{
        set(create(offer),true)
        withTimeout(20000){while(peer.iceGatheringState()!=PeerConnection.IceGatheringState.COMPLETE)delay(150)}
        val s=requireNotNull(peer.localDescription).description
        val lines=s.split(Regex("\\r?\\n"));val candidates=lines.filter{it.startsWith("a=candidate:")}
        require(candidates.isNotEmpty()&&candidates.all{it.contains(" typ relay ")||it.endsWith(" typ relay")}){"Yalnız TURN aktarmasıyla görüşme yapılabilir."}
        return s
    }
    suspend fun remoteSdp(s:String,offer:Boolean){set(SessionDescription(if(offer)SessionDescription.Type.OFFER else SessionDescription.Type.ANSWER,s),false)}
    fun mic(on:Boolean){audioTrack.setEnabled(on)}
    fun camera(on:Boolean){
        videoTrack?.setEnabled(on)
        runCatching{if(on)capturer?.startCapture(640,480,20) else capturer?.stopCapture()}
    }
    fun close(){
        if(closed)return;closed=true
        runCatching{capturer?.stopCapture()};runCatching{capturer?.dispose()}
        runCatching{peer.close();peer.dispose()}
        runCatching{videoTrack?.dispose();videoSource?.dispose();audioTrack.dispose();audioSource.dispose()}
        runCatching{texture?.dispose();local.release();remote.release();factory.dispose();egl.release()}
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun NativeCallPanel(m:KasifModel,g:JSONObject,refresh:suspend()->Unit){
    val context=LocalContext.current
    val lifecycle=LocalLifecycleOwner.current.lifecycle
    val scope=rememberCoroutineScope()
    val id=g.optString("id")
    val comm=g.optJSONObject("communication")?:return
    val allowed=comm.optJSONObject("allowed")?:return
    val call=comm.optJSONObject("call")
    val callId=call?.optString("id").orEmpty()
    val kind=call?.optString("kind").orEmpty()
    val accepted=call?.optString("status")=="accepted"
    val latest by rememberUpdatedState(call)
    var rtc by remember(id){mutableStateOf<NativeRtc?>(null)}
    var consent by remember(id){mutableStateOf(false)}
    var status by remember(id){mutableStateOf("")}
    var pendingPermission by remember(id){mutableStateOf("")}
    var mic by remember(id){mutableStateOf(true)}
    var camera by remember(id){mutableStateOf(true)}
    fun end(){
        consent=false;rtc?.close();rtc=null
        if(callId.isNotBlank())scope.launch{runCatching{m.api.play("chatEnd","game" to id,"call" to callId);refresh()}}
    }
    fun begin(action:String){
        val video=action=="video"||action=="accept"&&kind=="video"||action=="join"&&kind=="video"
        val perms=if(video)arrayOf(Manifest.permission.RECORD_AUDIO,Manifest.permission.CAMERA) else arrayOf(Manifest.permission.RECORD_AUDIO)
        pendingPermission=if(perms.all{context.checkSelfPermission(it)==PackageManager.PERMISSION_GRANTED})"" else action
        if(pendingPermission.isNotEmpty())return
        consent=true;mic=true;camera=true
        if(action!="join")m.action {if(action=="accept")m.api.play("chatAccept","game" to id,"call" to callId) else m.api.play("chatCall","game" to id,"kind" to action);refresh()}
    }
    val launcher=rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()){result->
        val action=pendingPermission;pendingPermission=""
        if(result.values.all{it}&&action.isNotEmpty())begin(action)else status="Kamera/mikrofon izni verilmedi."
    }
    fun request(action:String){
        begin(action)
        if(pendingPermission.isNotEmpty())launcher.launch(if(action=="video"||(action=="accept"||action=="join")&&kind=="video")arrayOf(Manifest.permission.RECORD_AUDIO,Manifest.permission.CAMERA)else arrayOf(Manifest.permission.RECORD_AUDIO))
    }
    DisposableEffect(lifecycle,callId){
        val observer=LifecycleEventObserver{_,event->if(event==Lifecycle.Event.ON_STOP)end()}
        lifecycle.addObserver(observer)
        onDispose{lifecycle.removeObserver(observer)}
    }
    DisposableEffect(id){onDispose{
        rtc?.close();rtc=null
        latest?.optString("id")?.takeIf{it.isNotBlank()&&consent}?.let{m.finishCall(id,it)}
    }}
    LaunchedEffect(callId,accepted,consent){
        if(callId.isBlank()||!accepted||!consent){rtc?.close();rtc=null;return@LaunchedEffect}
        if(rtc!=null)return@LaunchedEffect
        try {
            val credentials=m.api.play("chatRTC","game" to id,"call" to callId)
            val engine=NativeRtc(context,kind=="video",credentials);rtc=engine
            val caller=latest?.optString("caller")=="mine"
            if(caller){
                val offer=engine.localSdp(true)
                m.api.play("chatSDP","game" to id,"call" to callId,"type" to "offer","sdp" to offer)
                withTimeout(45000){while(latest?.optString("answer").isNullOrBlank())delay(250)}
                engine.remoteSdp(latest!!.optString("answer"),false)
            }else{
                withTimeout(45000){while(latest?.optString("offer").isNullOrBlank())delay(250)}
                engine.remoteSdp(latest!!.optString("offer"),true)
                val answer=engine.localSdp(false)
                m.api.play("chatSDP","game" to id,"call" to callId,"type" to "answer","sdp" to answer)
            }
            while(true){status=engine.state;delay(500)}
        }catch(e:CancellationException){throw e}catch(e:Exception){status=e.message?:"Görüşme kurulamadı.";end()}
    }
    val incoming=call!=null&&!accepted&&call.optString("caller")=="theirs"
    DisposableEffect(callId,incoming){
        val ringtone=if(incoming)runCatching{RingtoneManager.getRingtone(context,RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE)).apply{if(android.os.Build.VERSION.SDK_INT>=28)isLooping=true;play()}}.getOrNull()else null
        onDispose{ringtone?.stop()}
    }
    Text("Canlı görüşme",style=MaterialTheme.typography.titleMedium)
    if(callId.isBlank()){
        if(consent)LaunchedEffect(Unit){delay(6000);consent=false}
        FlowRow(horizontalArrangement=Arrangement.spacedBy(4.dp)) {OutlinedButton(enabled=!m.busy&&allowed.optBoolean("audio"),onClick={request("audio")}){Text("Sesli ara")}
            OutlinedButton(enabled=!m.busy&&allowed.optBoolean("video"),onClick={request("video")}){Text("Görüntülü ara")}}
        if(!allowed.optBoolean("audio")&&!allowed.optBoolean("video"))Text("Görüşme izni veya TURN sunucusu yok.")
    }else{
        Text(if(incoming)"Gelen ${if(kind=="video")"görüntülü" else "sesli"} arama" else if(accepted)"Görüşme kabul edildi" else "Aranıyor…")
        if(incoming)Button(enabled=!m.busy,onClick={request("accept")}){Text("Kabul et")}
        if(accepted&&!consent)Text("Bu cihazda görüşme başlatılmadı. Yeni arama için görüşmeyi bitir.")
        rtc?.let{engine->
            if(kind=="video")Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.spacedBy(4.dp)){
                Column(Modifier.weight(1f)){Text("Rakip");AndroidView(factory={engine.remote},modifier=Modifier.fillMaxWidth().aspectRatio(1.25f))}
                Column(Modifier.weight(1f)){Text("Sen");AndroidView(factory={engine.local},modifier=Modifier.fillMaxWidth().aspectRatio(1.25f))}
            }
            FlowRow{TextButton(onClick={mic=!mic;engine.mic(mic)}){Text(if(mic)"Mikrofonu kapat" else "Mikrofonu aç")}
                if(kind=="video")TextButton(onClick={camera=!camera;engine.camera(camera)}){Text(if(camera)"Kamerayı kapat" else "Kamerayı aç")}}
        }
        Button(onClick={end()}){Text("Görüşmeyi bitir / reddet")}
    }
    if(status.isNotBlank())Text(status)
}
