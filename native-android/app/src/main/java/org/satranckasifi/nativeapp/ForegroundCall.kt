package org.satranckasifi.nativeapp

import android.media.RingtoneManager
import android.os.Build
import android.os.SystemClock
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import org.json.JSONObject

/** Only server-authorized, unexpired, incoming requests can ring. */
internal fun shouldRing(caller:String,status:String,kind:String,allowed:Boolean,remainingMs:Long):Boolean =
    caller=="theirs"&&status=="ringing"&&(kind=="audio"||kind=="video")&&allowed&&remainingMs>0

private data class IncomingCall(val gameId:String,val callId:String,val kind:String,val caller:String,val remainingMs:Long)
private fun incoming(g:JSONObject?):IncomingCall?{
    if(g==null||g.optString("result").isNotBlank())return null
    val comm=g.optJSONObject("communication")?:return null
    val call=comm.optJSONObject("call")?:return null
    val kind=call.optString("kind")
    val remaining=(call.optLong("expires")-g.optLong("now")).coerceIn(0L,45000L)
    if(!shouldRing(call.optString("caller"),call.optString("status"),kind,comm.optJSONObject("allowed")?.optBoolean(kind)==true,remaining))return null
    val gameId=g.optString("id");val callId=call.optString("id")
    if(gameId.isBlank()||callId.isBlank())return null
    val opponent=if(g.optString("side")=="w")g.optJSONObject("black") else g.optJSONObject("white")
    return IncomingCall(gameId,callId,kind,opponent?.optString("alias")?.takeIf{it.isNotBlank()}?:"Rakibin",remaining)
}

@Composable
internal fun ForegroundCallMonitor(m:KasifModel,matchArea:Boolean,openMatch:()->Unit){
    val context=LocalContext.current
    val lifecycle=LocalLifecycleOwner.current.lifecycle
    var foreground by remember(lifecycle){mutableStateOf(lifecycle.currentState.isAtLeast(Lifecycle.State.RESUMED))}
    DisposableEffect(lifecycle){
        val observer=LifecycleEventObserver{_,_->foreground=lifecycle.currentState.isAtLeast(Lifecycle.State.RESUMED)}
        lifecycle.addObserver(observer)
        onDispose{lifecycle.removeObserver(observer)}
    }
    val matchVisible by rememberUpdatedState(matchArea)
    // One poller shared by every tab, including lessons and computer practice.
    LaunchedEffect(foreground){
        if(!foreground)return@LaunchedEffect
        while(m.logged&&m.mode=="student"){
            if(!m.busy)try{
                val closed=m.liveGame?.optString("result")?.isNotBlank()==true
                m.refreshOnline(poll=true,preferLobby=closed&&!matchVisible)
            }catch(e:CancellationException){throw e}catch(e:Exception){m.onlineFailure(e)}
            delay(1800)
        }
    }
    val game=m.liveGame
    val notice=remember(game){incoming(game)}
    val deadline=remember(game){SystemClock.elapsedRealtime()+(notice?.remainingMs?:0L)}
    var expired by remember(notice?.callId){mutableStateOf(false)}
    LaunchedEffect(notice?.callId,deadline){
        if(notice!=null){
            delay((deadline-SystemClock.elapsedRealtime()).coerceAtLeast(0L))
            expired=true
        }
    }
    val ringing=foreground&&notice!=null&&!expired&&m.handledCallId!=notice.callId
    DisposableEffect(if(ringing)notice?.callId else null){
        val ringtone=if(ringing)runCatching{
            RingtoneManager.getRingtone(context,RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE)).apply{
                if(Build.VERSION.SDK_INT>=28)isLooping=true
                play()
            }
        }.getOrNull() else null
        onDispose{ringtone?.stop()}
    }
    if(ringing&&notice!=null){
        AlertDialog(
            onDismissRequest={}, // Explicit answer or reject; never activate media on dismissal.
            title={Text(if(notice.kind=="video")"Görüntülü arama" else "Sesli arama")},
            text={Text("${notice.caller} seni arıyor. Yanıtlarsan maç ekranına geçeceksin.")},
            confirmButton={Button(enabled=!m.busy,onClick={
                if(SystemClock.elapsedRealtime()<deadline){
                    m.handledCallId=notice.callId;m.requestedCallId=notice.callId
                    openMatch()
                }
            }){Text("Yanıtla")}},
            dismissButton={OutlinedButton(enabled=!m.busy,onClick={
                m.handledCallId=notice.callId
                m.action{
                    try{m.api.play("chatEnd","game" to notice.gameId,"call" to notice.callId);m.refreshOnline()}
                    catch(e:Exception){m.handledCallId=null;throw e}
                }
            }){Text("Reddet")}}
        )
    }
    // A match invitation is also visible during study; the pupil chooses whether to leave the lesson.
    var ignoredInvite by remember{mutableStateOf("")}
    val invite=m.onlineLobby?.objects("invites")?.firstOrNull{it.optBoolean("incoming")}
    if(foreground&&!matchArea&&!ringing&&m.liveGame==null&&invite!=null&&invite.optString("id")!=ignoredInvite){
        val id=invite.optString("id")
        val name=invite.optJSONObject("person")?.optString("alias")?:"Arkadaşın"
        AlertDialog(onDismissRequest={ignoredInvite=id},title={Text("Maç daveti")},text={Text("$name seni maça davet ediyor. Eğitimine daha sonra devam edebilirsin.")},
            confirmButton={Button(enabled=!m.busy,onClick={m.action{m.api.play("accept","id" to id);m.refreshOnline(preferLobby=true);openMatch()}}){Text("Maça başla")}},
            dismissButton={TextButton(enabled=!m.busy,onClick={ignoredInvite=id;m.action{m.api.play("decline","id" to id);m.refreshOnline(preferLobby=true)}}){Text("Reddet")}})
    }

}
