package org.satranckasifi.nativeapp

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import kotlinx.coroutines.*
import org.json.JSONObject
import org.json.JSONArray
import java.util.concurrent.ConcurrentLinkedQueue
import java.util.concurrent.atomic.AtomicInteger
import org.webrtc.*
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException

private fun incomingCallStillValid(call:JSONObject?,id:String)=call!=null&&call.optString("id")==id&&call.optString("caller")=="theirs"&&call.optString("status")=="ringing"

private fun turnUrls(credentials:JSONObject)=credentials.objects("iceServers").flatMap{s->
    s.strings("urls").ifEmpty{listOf(s.optString("urls"))}.filter{it.startsWith("turn:")||it.startsWith("turns:")}
}

internal fun retryMediaGather(code:Int):Boolean = code==0||code==701||code==408
internal fun mayRetryCall(attempt:Int,capable:Boolean,hybrid:Boolean):Boolean = attempt==0&&capable&&hybrid
private class GatherFailure(message:String,val code:Int):IllegalStateException(message)
private class NativeRtc(context:Context,private val video:Boolean,credentials:JSONObject,verifiedCertificates:List<ByteArray>,micOn:Boolean,cameraOn:Boolean,private val trickle:Boolean=false) {
    private val hybrid=credentials.optString("iceTransportPolicy")=="all"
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
    @Volatile private var closed=false
    private val peer:PeerConnection
    @Volatile var state="Bağlantı hazırlanıyor"
    @Volatile var route="unknown"
    @Volatile private var iceErrorCode=0
    @Volatile private var observedRelay=false
    @Volatile private var gatheringDone=false
    private val iceQueue=ConcurrentLinkedQueue<IceCandidate>()
    private val iceCount=AtomicInteger(0)
    fun drainIce():List<JSONObject>{
        val out=mutableListOf<JSONObject>()
        repeat(16){val c=iceQueue.poll()?:return out;out.add(json("candidate" to c.sdp,"sdpMid" to c.sdpMid,"sdpMLineIndex" to c.sdpMLineIndex))}
        return out
    }
    fun iceQueueCompleted():Boolean = gatheringDone&&iceQueue.isEmpty()
    fun addRemoteIce(v:JSONObject){
        val mid=if(v.isNull("sdpMid"))null else v.optString("sdpMid")
        runCatching{peer.addIceCandidate(IceCandidate(mid,v.getInt("sdpMLineIndex"),v.getString("candidate")))}
            .onFailure{android.util.Log.w("KasifRTC","Bir ICE adayı kullanılamadı.")}
    }
    init {
        PeerConnectionFactory.initialize(PeerConnectionFactory.InitializationOptions.builder(app).createInitializationOptions())
        factory=PeerConnectionFactory.builder()
            .setVideoEncoderFactory(DefaultVideoEncoderFactory(egl.eglBaseContext,true,true))
            .setVideoDecoderFactory(DefaultVideoDecoderFactory(egl.eglBaseContext)).createPeerConnectionFactory()
        local.init(egl.eglBaseContext,null);local.setMirror(true)
        remote.init(egl.eglBaseContext,null)
        val servers=credentials.objects("iceServers").flatMap{s->
            val urls=s.strings("urls").ifEmpty{listOf(s.optString("urls"))}.filter{it.startsWith("turn:")||it.startsWith("turns:")||(hybrid&&it.startsWith("stun:"))}
            urls.map{url->val builder=PeerConnection.IceServer.builder(url)
                if(!url.startsWith("stun:"))builder.setUsername(s.optString("username")).setPassword(s.optString("credential"))
                builder.createIceServer()}
        }
        require(servers.isNotEmpty()&&(hybrid||credentials.optString("iceTransportPolicy")=="relay")){"Medya bağlantı servisi gerekli."}
        val config=PeerConnection.RTCConfiguration(servers).apply {
            iceTransportsType=if(hybrid)PeerConnection.IceTransportsType.ALL else PeerConnection.IceTransportsType.RELAY
            sdpSemantics=PeerConnection.SdpSemantics.UNIFIED_PLAN
        }
        val observer=object:PeerConnection.Observer{
            override fun onSignalingChange(s:PeerConnection.SignalingState){}
            override fun onIceConnectionChange(s:PeerConnection.IceConnectionState){state=when(s){PeerConnection.IceConnectionState.CONNECTED,PeerConnection.IceConnectionState.COMPLETED->"Görüşme açık";PeerConnection.IceConnectionState.FAILED->"Medya bağlantısı başarısız";else->s.name}}
            override fun onIceConnectionReceivingChange(b:Boolean){}
            override fun onIceGatheringChange(s:PeerConnection.IceGatheringState){gatheringDone=s==PeerConnection.IceGatheringState.COMPLETE}
            override fun onIceCandidate(c:IceCandidate){if(c.sdp.contains(" typ relay "))observedRelay=true;if(trickle&&iceCount.getAndIncrement()<64)iceQueue.add(c)}
            override fun onIceCandidatesRemoved(c:Array<out IceCandidate>){}
            override fun onIceCandidateError(event:IceCandidateErrorEvent){iceErrorCode=event.errorCode;android.util.Log.w("KasifRTC","ICE aday hatası: "+event.errorCode)}
            override fun onAddStream(s:MediaStream){}
            override fun onRemoveStream(s:MediaStream){}
            override fun onDataChannel(d:DataChannel){}
            override fun onRenegotiationNeeded(){}
            override fun onAddTrack(r:RtpReceiver,streams:Array<out MediaStream>){(r.track() as? VideoTrack)?.addSink(remote)}
        }
        val deps=PeerConnectionDependencies.builder(observer)
        if(verifiedCertificates.isNotEmpty())deps.setSSLCertificateVerifier{certificate->
            val ok=matchesTurnCertificate(verifiedCertificates,certificate)
            if(!ok)android.util.Log.w("KasifRTC","TURN sertifikası doğrulanan sertifikayla eşleşmedi.")
            ok
        }
        peer=requireNotNull(factory.createPeerConnection(config,deps.createPeerConnectionDependencies()))
        audioSource=factory.createAudioSource(MediaConstraints())
        audioTrack=factory.createAudioTrack("audio",audioSource)
        audioTrack.setEnabled(micOn);peer.addTrack(audioTrack,listOf("kasif"))
        if(video){
            val cameras:CameraEnumerator=if(Camera2Enumerator.isSupported(app))Camera2Enumerator(app) else Camera1Enumerator(false)
            val name=cameras.deviceNames.firstOrNull{cameras.isFrontFacing(it)}?:cameras.deviceNames.firstOrNull()
            val camera=name?.let{cameras.createCapturer(it,null)}
            requireNotNull(camera){"Kamera bulunamadı."}
            capturer=camera
            texture=SurfaceTextureHelper.create("KasifCamera",egl.eglBaseContext)
            val source=factory.createVideoSource(false);videoSource=source
            camera.initialize(texture,app,source.capturerObserver)
            if(cameraOn)camera.startCapture(640,480,20)
            val track=factory.createVideoTrack("video",source);videoTrack=track;track.setEnabled(cameraOn);track.addSink(local)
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
        if(trickle)return requireNotNull(peer.localDescription).description.split(Regex("\\r?\\n")).filterNot{it.startsWith("a=candidate:")||it.startsWith("a=end-of-candidates")}.joinToString("\r\n")
        try{withTimeout(25000){while(peer.iceGatheringState()!=PeerConnection.IceGatheringState.COMPLETE)delay(150)}}
        catch(e:TimeoutCancellationException){android.util.Log.w("KasifRTC","ICE toplama süresi doldu; mevcut adaylar denetleniyor.")}
        val s=requireNotNull(peer.localDescription).description
        val lines=s.split(Regex("\\r?\\n"));val candidates=lines.filter{it.startsWith("a=candidate:")}
        if(candidates.isEmpty()){android.util.Log.w("KasifRTC","ICE tamamlandı; relay callback="+observedRelay+", kod="+iceErrorCode);throw GatherFailure((if(hybrid)"Medya adresi alınamadı" else "TURN medya adresi alınamadı")+(if(iceErrorCode!=0)" (ICE $iceErrorCode)." else "."),iceErrorCode)}
        require(candidates.all{if(hybrid)Regex(" typ (host|srflx|prflx|relay)( |$)").containsMatchIn(it) else Regex(" typ relay( |$)").containsMatchIn(it)}){"Geçersiz medya bağlantı adresi."}
        return s
    }
    suspend fun remoteSdp(s:String,offer:Boolean){set(SessionDescription(if(offer)SessionDescription.Type.OFFER else SessionDescription.Type.ANSWER,s),false)}
    fun sampleRoute(){
        if(closed)return
        runCatching{peer.getStats{report->
            if(!closed)route=selectedMediaPath(report.statsMap.values.map{MediaStat(it.id,it.type,it.members)})
        }}
    }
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
    val attempt=call?.optInt("attempt",0)?:0
    val latest by rememberUpdatedState(call)
    var rtc by remember(id){mutableStateOf<NativeRtc?>(null)}
    var consentedCall by remember(id){mutableStateOf("")}
    val consent=callId.isNotBlank()&&consentedCall==callId
    var present by remember(id){mutableStateOf(true)}
    var status by remember(id){mutableStateOf("")}
    var mediaRoute by remember(id,callId){mutableStateOf("unknown")}
    var pendingPermission by remember(id){mutableStateOf("")}
    var pendingPermissionCall by remember(id){mutableStateOf("")}
    var mic by remember(id){mutableStateOf(true)}
    var camera by remember(id){mutableStateOf(true)}
    fun end(explicit:Boolean=false,generation:Int=attempt){
        val target=if(explicit)callId else consentedCall
        if(target.isBlank())return
        consentedCall="";rtc?.close();rtc=null
        if(!explicit)m.finishCall(id,target,generation)
        else scope.launch{runCatching{m.api.play("chatEnd","game" to id,"call" to target);refresh()}}
    }
    fun begin(action:String){
        val video=action=="video"||action=="accept"&&kind=="video"||action=="join"&&kind=="video"
        val perms=if(video)arrayOf(Manifest.permission.RECORD_AUDIO,Manifest.permission.CAMERA) else arrayOf(Manifest.permission.RECORD_AUDIO)
        pendingPermission=if(perms.all{context.checkSelfPermission(it)==PackageManager.PERMISSION_GRANTED})"" else action
        if(pendingPermission.isNotEmpty()){pendingPermissionCall=if(action=="accept")callId else "";return}
        if(action=="accept"&&(!incomingCallStillValid(latest,callId))){status="Arama artık geçerli değil.";return}
        mic=true;camera=true;status=""
        if(action!="join")m.action {
            val result=if(action=="accept")m.api.play("chatAccept","game" to id,"call" to callId,"client" to "android","hybrid" to true,"retry" to true,"trickle" to true) else m.api.play("chatCall","game" to id,"kind" to action,"client" to "android","hybrid" to true,"retry" to true,"trickle" to true)
            val selected=result.optString("callId").ifBlank{if(action=="accept")callId else ""}
            require(selected.isNotBlank()){"Görüşme için sunucuyu güncelle."}
            if(present&&lifecycle.currentState.isAtLeast(Lifecycle.State.STARTED))consentedCall=selected
            else m.finishCall(id,selected)
            refresh()
        }
    }
    val launcher=rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()){result->
        val action=pendingPermission;val expected=pendingPermissionCall
        pendingPermission="";pendingPermissionCall=""
        if(action=="accept"&&!incomingCallStillValid(latest,expected)){status="Arama artık geçerli değil."}
        else if(result.values.all{it}&&action.isNotEmpty())begin(action)else status="Kamera/mikrofon izni verilmedi."
    }
    fun request(action:String){
        begin(action)
        if(pendingPermission.isNotEmpty())launcher.launch(if(action=="video"||(action=="accept"||action=="join")&&kind=="video")arrayOf(Manifest.permission.RECORD_AUDIO,Manifest.permission.CAMERA)else arrayOf(Manifest.permission.RECORD_AUDIO))
    }
    DisposableEffect(lifecycle,callId,attempt){
        val observer=LifecycleEventObserver{_,event->if(event==Lifecycle.Event.ON_STOP)end()}
        lifecycle.addObserver(observer)
        onDispose{lifecycle.removeObserver(observer)}
    }
    DisposableEffect(id){present=true;onDispose{
        present=false;rtc?.close();rtc=null
        consentedCall.takeIf{it.isNotBlank()}?.let{m.finishCall(id,it,latest?.optInt("attempt",0)?:0)}
        consentedCall=""
    }}
    LaunchedEffect(callId,accepted,consent,attempt){
        if(callId.isBlank()||!accepted||!consent){rtc?.close();rtc=null;return@LaunchedEffect}
        rtc?.close();rtc=null
        var activeEngine:NativeRtc?=null
        var mayRetry=mayRetryCall(attempt,call?.optBoolean("retryCapable")==true,call?.optString("mediaMode")=="hybrid")
        var phase="gather"
        suspend fun recover(message:String){
            if(latest?.optString("id")!=callId||latest?.optInt("attempt",0)!=attempt)return
            activeEngine?.close();if(rtc===activeEngine)rtc=null
            if(mayRetry&&phase in listOf("gather","connect","disconnect","signaling")){
                status="TURN üzerinden yeniden bağlanılıyor…"
                try{
                    m.api.play("chatRetry","game" to id,"call" to callId,"attempt" to attempt,"reason" to phase)
                    refresh()
                    withTimeoutOrNull(15000){while(latest?.optString("id")==callId&&latest?.optInt("attempt",0)==attempt)delay(250)}
                    if(latest?.optString("id")!=callId||latest?.optInt("attempt",0)!=attempt)return
                }catch(e:CancellationException){throw e}catch(e:Exception){android.util.Log.w("KasifRTC","TURN yeniden bağlantı isteği başarısız.")}
            }
            status=message;end(generation=attempt)
        }
        try {
            var credentials=m.api.play("chatRTC","game" to id,"call" to callId,"attempt" to attempt)
            mayRetry=mayRetryCall(attempt,latest?.optBoolean("retryCapable")==true,credentials.optString("iceTransportPolicy")=="all")
            status="Medya sunucusu doğrulanıyor"
            val verified=try{verifiedTurnCertificates(turnUrls(credentials))}catch(e:CancellationException){throw e}catch(e:Exception){
                android.util.Log.w("KasifRTC","TURN TLS doğrulama başarısız: "+e.javaClass.simpleName)
                // Never bypass TLS validation. An explicitly authorized hybrid call may try STUN alone.
                val stun=credentials.objects("iceServers").flatMap{it.strings("urls").ifEmpty{listOf(it.optString("urls"))}}.filter{it.startsWith("stun:")}
                if(credentials.optString("iceTransportPolicy")!="all"||stun.isEmpty())throw IllegalStateException("TURN güvenli bağlantısı doğrulanamadı. Sunucu sertifikasını ve ağı kontrol et.")
                credentials=json("iceTransportPolicy" to "all","iceServers" to org.json.JSONArray(listOf(json("urls" to org.json.JSONArray(stun)))))
                emptyList<ByteArray>()
            }
            val negotiation=latest
            val offerer=negotiation?.optString("offerer")?.takeIf{it=="mine"||it=="theirs"}?:negotiation?.optString("caller")
            val makingOffer=offerer=="mine"
            val trickle=attempt==0&&negotiation?.optBoolean("trickleCapable")==true
            val remoteOffer=if(!makingOffer&&!trickle){
                status="Rakibin medya teklifi bekleniyor"
                withTimeout(65000){while(latest?.optString("id")!=callId||latest?.optString("offer").isNullOrBlank())delay(250)}
                latest!!.optString("offer")
            }else null
            var prepared:Pair<NativeRtc,String>?=null
            var localPublished=false
            var remoteReady=false
            val engine=if(trickle){
                NativeRtc(context,kind=="video",credentials,verified,mic,camera,true).also{activeEngine=it;rtc=it}
            }else{
                // Retry only before publishing SDP; published negotiation cannot be replayed blindly.
                for(gatherTry in 1..2){
                    status=if(gatherTry==1)"Medya bağlantısı hazırlanıyor" else "Medya bağlantısı yeniden deneniyor (2/2)"
                    val trial=NativeRtc(context,kind=="video",credentials,verified,mic,camera)
                    var keep=false
                    try{
                        if(remoteOffer!=null)trial.remoteSdp(remoteOffer,true)
                        val sdp=trial.localSdp(makingOffer)
                        prepared=trial to sdp;keep=true
                        break
                    }catch(e:GatherFailure){
                        android.util.Log.w("KasifRTC","ICE toplama denemesi "+gatherTry+": "+e.code)
                        if(gatherTry==2||mayRetry||!retryMediaGather(e.code))throw e
                    }finally{if(!keep)trial.close()}
                    delay(900)
                }
                requireNotNull(prepared).first.also{activeEngine=it;rtc=it}
            }
            suspend fun publish(offer:Boolean,sdp:String){
                phase="signaling"
                status=if(offer)"Medya teklifi gönderiliyor" else "Medya yanıtı gönderiliyor"
                m.api.play("chatSDP","game" to id,"call" to callId,"attempt" to attempt,"type" to (if(offer)"offer" else "answer"),"sdp" to sdp)
                localPublished=true
            }
            if(trickle){
                if(makingOffer)publish(true,engine.localSdp(true))
            }else{
                publish(makingOffer,requireNotNull(prepared).second)
                if(makingOffer){
                    withTimeout(60000){while(latest?.optString("id")!=callId||latest?.optString("answer").isNullOrBlank())delay(250)}
                    engine.remoteSdp(latest!!.optString("answer"),false)
                }
                remoteReady=true
            }
            var iceAfter=0
            var completeSent=false
            var remoteComplete=false
            var pumping=trickle
            val remotePending=mutableListOf<JSONObject>()
            suspend fun exchangeIce(){
                val batch=if(localPublished)engine.drainIce()else emptyList()
                val complete=localPublished&&engine.iceQueueCompleted()&&!completeSent
                val result=m.api.play("chatICE","game" to id,"call" to callId,"attempt" to attempt,
                    "candidates" to JSONArray(batch),"after" to iceAfter,"complete" to complete,"wantSDP" to !remoteReady)
                if(complete)completeSent=true
                iceAfter=result.optInt("after",iceAfter)
                remoteComplete=result.optBoolean("remoteComplete")
                remotePending.addAll(result.objects("candidates"))
                if(!remoteReady&&!result.isNull("remoteSDP")){
                    val description=result.optString("remoteSDP")
                    if(description.isNotBlank()){
                        engine.remoteSdp(description,!makingOffer);remoteReady=true
                        if(!makingOffer)publish(false,engine.localSdp(false))
                    }
                }
                if(remoteReady){remotePending.forEach(engine::addRemoteIce);remotePending.clear()}
                pumping=!(completeSent&&remoteComplete&&remoteReady)
            }
            var tick=0
            val startup=android.os.SystemClock.elapsedRealtime()
            var disconnectedAt=0L
            var connectedOnce=false
            phase="connect"
            while(true){
                if(pumping&&android.os.SystemClock.elapsedRealtime()-startup>60000)pumping=false
                if(pumping){
                    phase="signaling"
                    try{exchangeIce()}
                    catch(e:CancellationException){throw e}
                    catch(e:Exception){if(engine.state=="Görüşme açık")pumping=false else throw e}
                    phase="connect"
                }
                status=engine.state
                mediaRoute=if(status=="Görüşme açık")engine.route else "unknown"
                if(status=="Görüşme açık"){
                    connectedOnce=true;disconnectedAt=0L;phase="connect"
                    if(tick++%4==0)engine.sampleRoute()
                }else if(!connectedOnce&&android.os.SystemClock.elapsedRealtime()-startup>35000)throw IllegalStateException("Medya bağlantısı zaman aşımına uğradı.")
                if(connectedOnce&&status=="DISCONNECTED"){
                    phase="disconnect"
                    if(disconnectedAt==0L)disconnectedAt=android.os.SystemClock.elapsedRealtime()
                    if(android.os.SystemClock.elapsedRealtime()-disconnectedAt>12000)throw IllegalStateException("Medya bağlantısı kesildi.")
                }
                if(status=="Medya bağlantısı başarısız")throw IllegalStateException("Medya bağlantısı kurulamadı. Ağını kontrol edip yeniden ara.")
                delay(if(pumping){if(connectedOnce)800 else 350}else 500)
            }
        }catch(e:TimeoutCancellationException){recover("Medya bağlantısı zaman aşımına uğradı. Yeniden ara.")}
        catch(e:CancellationException){throw e}catch(e:Exception){recover(e.message?:"Görüşme kurulamadı.")}
        finally{activeEngine?.close();if(rtc===activeEngine)rtc=null}
    }
    val incoming=call!=null&&!accepted&&call.optString("caller")=="theirs"
    LaunchedEffect(callId,incoming,m.requestedCallId,m.busy){
        val requested=m.requestedCallId
        if(requested!=null&&requested==callId&&incoming&&!m.busy){
            m.requestedCallId=null
            request("accept")
        }else if(requested!=null&&(!incoming||requested!=callId)){
            m.requestedCallId=null
        }
    }
    Row(Modifier.fillMaxWidth(),verticalAlignment=androidx.compose.ui.Alignment.CenterVertically){
        Text("Canlı görüşme",style=MaterialTheme.typography.titleMedium,modifier=Modifier.weight(1f))
        if(accepted&&consent)Surface(color=MaterialTheme.colorScheme.primaryContainer,shape=RoundedCornerShape(20.dp)){
            Text(if(status=="Görüşme açık")"● Bağlı" else "Bağlanıyor",color=Green,style=MaterialTheme.typography.labelSmall,modifier=Modifier.padding(horizontal=8.dp,vertical=4.dp))
        }
    }
    if(callId.isBlank()){

        FlowRow(horizontalArrangement=Arrangement.spacedBy(4.dp)) {OutlinedButton(enabled=!m.busy&&allowed.optBoolean("audio"),onClick={request("audio")}){Text("Sesli ara")}
            OutlinedButton(enabled=!m.busy&&allowed.optBoolean("video"),onClick={request("video")}){Text("Görüntülü ara")}}
        if(allowed.optBoolean("direct"))Text("Onaylı doğrudan bağlantıda ağ adresin rakibe görünebilir.",style=MaterialTheme.typography.bodySmall)
        if(!allowed.optBoolean("audio")&&!allowed.optBoolean("video"))Text("Görüşme izni veya TURN sunucusu yok.")
    }else{
        if(!accepted)Text(if(incoming)"Gelen ${if(kind=="video")"görüntülü" else "sesli"} arama" else "Aranıyor…",style=MaterialTheme.typography.bodyMedium)
        if(incoming)Button(enabled=!m.busy,onClick={request("accept")}){Text("Kabul et")}
        if(incoming&&allowed.optBoolean("direct"))Text("Onaylı doğrudan bağlantıda ağ adresin rakibe görünebilir.",style=MaterialTheme.typography.bodySmall)
        if(accepted&&!consent)Text("Görüşme bu cihazda başlatılmadı; başka cihazında açık olabilir.")
        rtc?.let{engine->
            key(engine){if(kind=="video")Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.spacedBy(4.dp)){
                Column(Modifier.weight(1f)){Text("Rakip",style=MaterialTheme.typography.labelMedium);AndroidView(factory={engine.remote},modifier=Modifier.fillMaxWidth().aspectRatio(1.5f))}
                Column(Modifier.weight(1f)){Text("Sen",style=MaterialTheme.typography.labelMedium);AndroidView(factory={engine.local},modifier=Modifier.fillMaxWidth().aspectRatio(1.5f))}
            }
            FlowRow(horizontalArrangement=Arrangement.spacedBy(6.dp)){OutlinedButton(onClick={mic=!mic;engine.mic(mic)}){Text(if(mic)"Mikrofonu kapat" else "Mikrofonu aç")}
                if(kind=="video")OutlinedButton(onClick={camera=!camera;engine.camera(camera)}){Text(if(camera)"Kamerayı kapat" else "Kamerayı aç")}}
            }
        }
        Button(onClick={end(true)},colors=ButtonDefaults.buttonColors(containerColor=MaterialTheme.colorScheme.error)){Text(if(incoming)"Reddet" else "Görüşmeyi bitir")}
    }
    if(status=="Görüşme açık"&&consent)Text(mediaPathLabel(mediaRoute),style=MaterialTheme.typography.labelMedium)
    if(status.isNotBlank()&&status!="Görüşme açık")Text(status,style=MaterialTheme.typography.bodySmall)
}
