package org.satranckasifi.nativeapp

import android.content.Context
import android.content.Intent
import android.os.SystemClock
import androidx.core.content.ContextCompat
import androidx.compose.runtime.*
import kotlinx.coroutines.*
import org.json.JSONObject
import org.json.JSONArray

internal fun retryDelayMs(failures:Int):Long=(2000L shl failures.coerceIn(0,4)).coerceAtMost(30000L)
internal fun sameAcceptedCall(callId:String,attempt:Int,remoteId:String?,remoteAttempt:Int,accepted:Boolean)=
    callId.isNotBlank()&&callId==remoteId&&attempt==remoteAttempt&&accepted

/** Process-local, explicit call consent. No media consent or device ownership is persisted.
 * The foreground service owns the lifetime, independent of a match/Activity composition. */
internal class CallContinuity(private val context:Context,private val api:Api){
    private val scope=CoroutineScope(SupervisorJob()+Dispatchers.Main.immediate)
    var gameId by mutableStateOf("")
        private set
    var callId by mutableStateOf("")
        private set
    var kind by mutableStateOf("")
        private set
    var rtc by mutableStateOf<NativeRtc?>(null)
        private set
    var status by mutableStateOf("")
        private set
    var mediaRoute by mutableStateOf("unknown")
        private set
    var mic by mutableStateOf(true)
        private set
    var camera by mutableStateOf(true)
        private set
    var serviceReady by mutableStateOf(false)
    private var running:Job?=null
    private var latest:JSONObject?=null
    private var lastVerified=0L
    private var heartbeatAt=0L
    private var routeAttempt=-1
    private var ending=false
    private var ticket=0L
    val generationKey get()=ticket
    fun owns(game:String,call:String)=gameId==game&&callId==call&&call.isNotBlank()&&!ending
    fun arm(game:String,type:String):Boolean{
        if(gameId.isNotBlank()||!callNotificationsAllowed(context))return false
        gameId=game;kind=type;mic=true;camera=true;ending=false;status="Görüşme hazırlanıyor";serviceReady=false
        val current=++ticket
        val ok=runCatching{ContextCompat.startForegroundService(context,Intent(context,CallMediaService::class.java).putExtra("generation",current));true}.getOrDefault(false)
        if(!ok){abort();return false}
        scope.launch{delay(30000);if(ticket==current&&callId.isBlank())abort()}
        return true
    }
    fun confirm(game:String,call:String){
        if(gameId!=game||ending){sendEnd(game,call);return}
        callId=call
        val serial=ticket
        running=scope.launch{
            try{
                withTimeout(10000){while(!serviceReady)delay(100)}
                // One independent permission/status poller even when a user switches tabs or apps.
                coroutineScope{
                    val poll=launch{poll(game,call,serial)}
                    try{supervise(game,call,serial)}finally{poll.cancelAndJoin()}
                }
            }catch(e:TimeoutCancellationException){status="Görüşme hizmeti başlatılamadı.";sendEnd(game,call)}
            catch(e:CancellationException){throw e}
            catch(_:Exception){status="Görüşme hizmeti başlatılamadı.";sendEnd(game,call)}
            finally{if(ticket==serial)clearLocal()}
        }
    }
    private fun fresh()=SystemClock.elapsedRealtime()-lastVerified<15000&&lastVerified>0
    private fun current(id:String,attempt:Int)=!ending&&sameAcceptedCall(id,attempt,latest?.optString("id"),latest?.optInt("attempt",0)?:-1,latest?.optString("status")=="accepted")
    private suspend fun poll(game:String,call:String,serial:Long){
        while(ticket==serial&&!ending){
            try{
                val g=api.play("game","game" to game).optJSONObject("game")?:error("Maç bulunamadı")
                val comm=g.optJSONObject("communication")
                val c=comm?.optJSONObject("call")
                if(g.optString("result").isNotBlank()||comm==null||c==null||c.optString("id")!=call||comm.optJSONObject("allowed")?.optBoolean(kind)!=true){ending=true;latest=null;return}
                latest=c;lastVerified=SystemClock.elapsedRealtime()
                if(c.optBoolean("reconnectCapable")&&c.optString("status")=="accepted"&&lastVerified-heartbeatAt>=30000){
                    api.play("chatHeartbeat","game" to game,"call" to call,"attempt" to c.optInt("attempt",0),"route" to if(status=="Görüşme açık"&&routeAttempt==c.optInt("attempt",0))mediaRoute else "unknown");heartbeatAt=lastVerified
                }
            }catch(e:CancellationException){throw e}
            catch(e:ApiError){if(e.status==401||e.status==403){ending=true;latest=null;return}}
            catch(_:Exception){/* watchdog closes unverified media; retry after network returns */}
            delay(1500)
        }
    }
    private suspend fun supervise(game:String,call:String,serial:Long){
        var failures=0
        while(ticket==serial&&!ending){
            val snapshot=latest
            if(snapshot==null||snapshot.optString("status")!="accepted"||!fresh()){
                status=if(snapshot?.optString("status")=="ringing")"Aranıyor…" else "Bağlantı bekleniyor…"
                delay(400);continue
            }
            if(!serviceReady){ending=true;break}
            val attempt=snapshot.optInt("attempt",0)
            var fault:String?=null
            var wasConnected=false
            // Cancel an old engine immediately on remote hang-up, permission loss, generation
            // change or loss of server verification, also during blocking SDP/ICE operations.
            coroutineScope{
                val work=launch{
                    try{negotiate(game,call,attempt){wasConnected=true}}
                    catch(e:TimeoutCancellationException){fault="Medya bağlantısı zaman aşımına uğradı."}
                    catch(e:CancellationException){throw e}
                    catch(e:Exception){fault=e.message?:"Medya bağlantısı kesildi."}
                }
                while(work.isActive&&current(call,attempt)&&fresh()&&serviceReady)delay(250)
                if(work.isActive){if(!fresh()&&current(call,attempt))fault="Ağ bağlantısı kesildi.";work.cancelAndJoin()}
            }
            if(ending||ticket!=serial)break
            if(latest?.optInt("attempt",0)!=attempt){failures=0;continue}
            if(!current(call,attempt))continue
            status="Görüşme yeniden bağlanıyor…"
            mediaRoute="unknown"
            val reconnect=snapshot.optBoolean("reconnectCapable")
            val legacy=mayRetryCall(attempt,snapshot.optBoolean("retryCapable"),snapshot.optString("mediaMode")=="hybrid")
            if(!reconnect&&!legacy){status=fault.orEmpty();sendEnd(game,call);ending=true;break}
            // Retry only the same accepted call. Backoff persists through temporary API failures.
            while(current(call,attempt)&&!ending&&ticket==serial){
                delay(retryDelayMs(failures++))
                if(!fresh())continue
                try{
                    val result=api.play(if(reconnect)"chatReconnect" else "chatRetry","game" to game,"call" to call,"attempt" to attempt,"reason" to "disconnect","wasConnected" to wasConnected)
                    if(result.optInt("attempt",attempt)>attempt){
                        withTimeoutOrNull(12000){while(current(call,attempt)&&!ending)delay(250)}
                    }
                }catch(e:CancellationException){throw e}
                catch(e:ApiError){if(e.status==401||e.status==403){ending=true;break}}
                catch(_:Exception){}
                if(!reconnect&&current(call,attempt)){sendEnd(game,call);ending=true;break}
            }
        }
    }
    fun toggleMic(){mic=!mic;rtc?.mic(mic)}
    fun toggleCamera(){camera=!camera;rtc?.camera(camera)}
    fun hangUp(){val g=gameId;val c=callId;abort();if(g.isNotBlank()&&c.isNotBlank())sendEnd(g,c)}
    suspend fun hangUpBeforeLogout(){
        val g=gameId;val c=callId;abort()
        if(g.isNotBlank()&&c.isNotBlank())try{api.play("chatEnd","game" to g,"call" to c)}catch(e:CancellationException){throw e}catch(_:Exception){}
    }
    fun abort(){ticket++;ending=true;running?.cancel();running=null;clearLocal()}
    fun serviceStopped(){if(gameId.isNotBlank()){val g=gameId;val c=callId;abort();if(c.isNotBlank())sendEnd(g,c)}}
    private fun clearLocal(){
        rtc?.close();rtc=null;latest=null;lastVerified=0L;heartbeatAt=0L
        gameId="";callId="";kind="";serviceReady=false;mediaRoute="unknown";routeAttempt=-1
        context.stopService(Intent(context,CallMediaService::class.java))
    }
    private fun sendEnd(game:String,call:String){
        // Explicit end is idempotent and targets the old call ID even after a reconnect.
        scope.launch{
            for(i in 0..7){
                try{api.play("chatEnd","game" to game,"call" to call);return@launch}
                catch(e:CancellationException){throw e}
                catch(e:ApiError){if(e.status==401||e.status==403||e.status==400)return@launch}
                catch(_:Exception){}
                delay(retryDelayMs(i))
            }
        }
    }

    private suspend fun negotiate(id:String,callId:String,attempt:Int,onConnected:()->Unit){
        val kind=this.kind
        var activeEngine:NativeRtc?=null
        var mayRetry=false
        var phase="gather"
        try{
            var credentials=api.play("chatRTC","game" to id,"call" to callId,"attempt" to attempt)
            mayRetry=mayRetryCall(attempt,latest?.optBoolean("retryCapable")==true,credentials.optString("iceTransportPolicy")=="all")||latest?.optBoolean("reconnectCapable")==true
            status=if(latest?.optBoolean("directOnly")==true)"Doğrudan bağlantı kuruluyor…" else "Medya sunucusu doğrulanıyor"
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
            val directOnly=negotiation?.optBoolean("directOnly")==true
            val remoteOffer=if(!makingOffer&&!trickle){
                status="Rakibin medya teklifi bekleniyor"
                withTimeout(65000){while(latest?.optString("offer").isNullOrBlank()){check(current(callId,attempt)&&fresh());delay(250)}}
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
                api.play("chatSDP","game" to id,"call" to callId,"attempt" to attempt,"type" to (if(offer)"offer" else "answer"),"sdp" to sdp)
                localPublished=true
            }
            if(trickle){
                if(makingOffer)publish(true,engine.localSdp(true))
            }else{
                publish(makingOffer,requireNotNull(prepared).second)
                if(makingOffer){
                    withTimeout(60000){while(latest?.optString("answer").isNullOrBlank()){check(current(callId,attempt)&&fresh());delay(250)}}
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
                val result=api.play("chatICE","game" to id,"call" to callId,"attempt" to attempt,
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
            var directReadyAt=0L
            phase="connect"
            while(true){
                if(!current(callId,attempt))return
                if(!fresh())throw IllegalStateException("Görüşme denetimi bağlantısı kesildi.")
                if(!serviceReady)throw IllegalStateException("Arka plan medya hizmeti durdu.")
                if(pumping&&android.os.SystemClock.elapsedRealtime()-startup>60000)pumping=false
                if(pumping){
                    phase="signaling"
                    try{exchangeIce()}
                    catch(e:CancellationException){throw e}
                    catch(e:Exception){if(engine.state=="Görüşme açık")pumping=false else throw e}
                    phase="connect"
                }
                if(directOnly&&!connectedOnce&&localPublished&&remoteReady){
                    val now=android.os.SystemClock.elapsedRealtime()
                    if(directReadyAt==0L)directReadyAt=now
                    if(now-directReadyAt>=12000&&engine.state!="Görüşme açık")throw IllegalStateException("Doğrudan bağlantı kurulamadı. TURN deneniyor.")
                }
                status=engine.state
                routeAttempt=attempt
                mediaRoute=if(status=="Görüşme açık")engine.route else "unknown"
                if(status=="Görüşme açık"){
                    if(!connectedOnce)onConnected();connectedOnce=true;disconnectedAt=0L;phase="connect"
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
        }finally{activeEngine?.close();if(rtc===activeEngine)rtc=null}
    }
}
