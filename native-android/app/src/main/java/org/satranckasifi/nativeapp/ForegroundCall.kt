package org.satranckasifi.nativeapp

import android.Manifest
import android.media.AudioManager
import android.media.ToneGenerator
import android.content.Context
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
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

internal data class IncomingCall(val gameId:String,val callId:String,val kind:String,val caller:String,val remainingMs:Long)
internal fun incoming(g:JSONObject?):IncomingCall?{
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
        val observer=LifecycleEventObserver{_,_->foreground=lifecycle.currentState.isAtLeast(Lifecycle.State.RESUMED);MatchCallWatch.foreground=foreground}
        MatchCallWatch.foreground=foreground
        lifecycle.addObserver(observer)
        onDispose{lifecycle.removeObserver(observer)}
    }
    val games=m.activeGames()
    val hasActive=games.isNotEmpty()
    val prefs=remember{context.getSharedPreferences("call-alerts",Context.MODE_PRIVATE)}
    var notificationAllowed by remember{mutableStateOf(callNotificationsAllowed(context))}
    val permission=rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()){notificationAllowed=callNotificationsAllowed(context)}
    LaunchedEffect(hasActive,foreground){
        if(foreground){
            notificationAllowed=callNotificationsAllowed(context)
            if(hasActive&&Build.VERSION.SDK_INT>=33&&!notificationAllowed&&!prefs.getBoolean("asked",false)){
                prefs.edit().putBoolean("asked",true).apply()
                permission.launch(Manifest.permission.POST_NOTIFICATIONS)
            }
        }
    }
    LaunchedEffect(hasActive,foreground,notificationAllowed){
        if(foreground&&hasActive&&notificationAllowed)MatchCallWatch.begin(context,m.api,m.messageCursor)
    }
    DisposableEffect(hasActive){
        onDispose{if(hasActive)MatchCallWatch.stop(context,m.api)}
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
    var messageAlert by remember{mutableStateOf("")}
    var messageGameId by remember{mutableStateOf("")}
    LaunchedEffect(games,foreground){
        if(!foreground)return@LaunchedEffect
        val batches=games.map{it.optString("id") to m.messageCursor.observeGame(it)}.filter{it.second.isNotEmpty()}
        val items=batches.flatMap{it.second}
        if(items.isNotEmpty()){
            messageGameId=batches.last().first
            messageAlert=messageNoticeTitle(items)
            val audio=context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
            if(audio.ringerMode==AudioManager.RINGER_MODE_NORMAL)runCatching{
                RingtoneManager.getRingtone(context,RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)).play()
            }
            delay(3500);messageAlert=""
        }
    }
    LaunchedEffect(messageAlert){
        if(messageAlert.isNotBlank()){delay(4000);messageAlert=""}
    }
    if(foreground&&messageAlert.isNotBlank()){
        // This is non-modal so a lesson is never interrupted by a message.
        androidx.compose.ui.window.Popup(alignment=androidx.compose.ui.Alignment.TopCenter){
            Surface(color=MaterialTheme.colorScheme.primaryContainer,shape=MaterialTheme.shapes.medium){
                TextButton(onClick={messageAlert="";if(!matchArea||m.liveGame?.optString("id")!=messageGameId){m.selectGame(messageGameId);openMatch()}}){Text(messageAlert+if(matchArea&&m.liveGame?.optString("id")==messageGameId)"  ·  ×" else " · Maçı aç")}
            }
        }
    }
    val notice=remember(games){games.firstNotNullOfOrNull{incoming(it)}}
    val deadline=remember(games){SystemClock.elapsedRealtime()+(notice?.remainingMs?:0L)}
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
    val outgoing=game?.optJSONObject("communication")?.optJSONObject("call")?.takeIf {
        game?.optString("result")==""&&it.optString("caller")=="mine"&&it.optString("status")=="ringing"
    }
    val outgoingId=outgoing?.optString("id")
    val outgoingDeadline=remember(outgoingId,game){SystemClock.elapsedRealtime()+((outgoing?.optLong("expires")?:0L)-(game?.optLong("now")?:0L)).coerceIn(0L,45000L)}
    LaunchedEffect(outgoingId,foreground){
        if(outgoingId==null||!foreground)return@LaunchedEffect
        val audio=context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        if(audio.ringerMode!=AudioManager.RINGER_MODE_NORMAL)return@LaunchedEffect
        val tone=runCatching{ToneGenerator(AudioManager.STREAM_MUSIC,45)}.getOrNull()?:return@LaunchedEffect
        try{while(SystemClock.elapsedRealtime()<outgoingDeadline){tone.startTone(ToneGenerator.TONE_SUP_RINGTONE,1000);delay(3200)}}
        finally{tone.stopTone();tone.release()}
    }
    if(ringing&&notice!=null){
        AlertDialog(
            onDismissRequest={}, // Explicit answer or reject; never activate media on dismissal.
            title={Text(if(notice.kind=="video")"Görüntülü arama" else "Sesli arama")},
            text={Text("${notice.caller} seni arıyor. Yanıtlarsan maç ekranına geçeceksin.")},
            confirmButton={Button(enabled=!m.busy,onClick={
                if(SystemClock.elapsedRealtime()<deadline){
                    if(m.selectGame(notice.gameId)){m.handledCallId=notice.callId;m.requestedCallId=notice.callId;openMatch()}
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
    if(foreground&&!matchArea&&!ringing&&invite!=null&&invite.optString("id")!=ignoredInvite){
        val id=invite.optString("id")
        val name=invite.optJSONObject("person")?.optString("alias")?:"Arkadaşın"
        AlertDialog(onDismissRequest={ignoredInvite=id},title={Text("Maç daveti")},text={Text("$name seni maça davet ediyor. Eğitimine daha sonra devam edebilirsin.")},
            confirmButton={Button(enabled=!m.busy&&m.onlineLobby?.canStart(invite.optString("control"),false,invite.optJSONObject("person")?.optString("id"))==true,onClick={m.action{val response=m.api.play("accept","id" to id);m.refreshOnline(preferLobby=true);m.selectGame(response.optString("game"));openMatch()}}){Text("Maça başla")}},
            dismissButton={TextButton(enabled=!m.busy,onClick={ignoredInvite=id;m.action{m.api.play("decline","id" to id);m.refreshOnline(preferLobby=true)}}){Text("Reddet")}})
    }

}
