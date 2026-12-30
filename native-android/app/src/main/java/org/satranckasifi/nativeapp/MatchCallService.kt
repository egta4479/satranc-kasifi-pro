package org.satranckasifi.nativeapp

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.media.AudioAttributes
import android.media.RingtoneManager
import android.os.Build
import android.os.IBinder
import android.os.SystemClock
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import kotlinx.coroutines.*

// Credentials never leave the process, are not persisted or put in a notification/Intent.
internal object MatchCallWatch {
    data class Match(val api:Api,val gameId:String,val messages:MessageCursor)
    @Volatile var match:Match?=null
    @Volatile var foreground=true
    const val OPEN_MATCH="org.satranckasifi.nativeapp.OPEN_MATCH"
    fun begin(context:Context,api:Api,gameId:String,messages:MessageCursor):Boolean{
        if(!callNotificationsAllowed(context))return false
        // Start only from a visible activity, and only during an active online game.
        if(match?.let{it.api===api&&it.gameId==gameId}==true)return true
        val current=Match(api,gameId,messages);match=current
        return runCatching{
            ContextCompat.startForegroundService(context,Intent(context,MatchCallService::class.java))
            true
        }.getOrElse{if(match===current)match=null;false}
    }
    fun stop(context:Context,api:Api,gameId:String?=null){
        val old=match?:return
        if(old.api!==api||(gameId!=null&&old.gameId!=gameId))return
        match=null;context.stopService(Intent(context,MatchCallService::class.java))
    }
}
internal fun callNotificationsAllowed(context:Context):Boolean{
    val manager=context.getSystemService(NotificationManager::class.java)
    return (Build.VERSION.SDK_INT<33||context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)==PackageManager.PERMISSION_GRANTED)&&manager.areNotificationsEnabled()
}

class MatchCallService:Service(){
    private val scope=CoroutineScope(SupervisorJob()+Dispatchers.Main.immediate)
    private var poll:Job?=null
    private var current:MatchCallWatch.Match?=null
    private var shownId:String?=null
    private var expiresAt=0L
    private var messageShown=false
    private val manager get()=getSystemService(NotificationManager::class.java)
    private fun matchIntent():PendingIntent=PendingIntent.getActivity(this,728,
        Intent(this,MainActivity::class.java).setAction(MatchCallWatch.OPEN_MATCH).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    private fun channels(){
        if(Build.VERSION.SDK_INT>=26){
            manager.createNotificationChannel(NotificationChannel(MATCH_CHANNEL,"Devam eden çevrimiçi maç",NotificationManager.IMPORTANCE_LOW).apply{setSound(null,null)})
            manager.createNotificationChannel(NotificationChannel(MESSAGE_CHANNEL,"Maç mesajları",NotificationManager.IMPORTANCE_HIGH).apply{
                description="Aktif maçtaki yeni mesajlar"
                enableVibration(true)
                setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION),AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).build())
                lockscreenVisibility=Notification.VISIBILITY_PRIVATE
            })
            manager.createNotificationChannel(NotificationChannel(CALL_CHANNEL,"Gelen sesli ve görüntülü aramalar",NotificationManager.IMPORTANCE_HIGH).apply{
                description="Aktif maçtaki gelen aramalar"
                enableVibration(true)
                setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE),AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE).build())
                lockscreenVisibility=Notification.VISIBILITY_PRIVATE
            })
        }
    }
    private fun ongoing()=NotificationCompat.Builder(this,MATCH_CHANNEL)
        .setSmallIcon(android.R.drawable.ic_dialog_info).setContentTitle("Satranç Kaşifi Pro")
        .setContentText("Çevrimiçi maç devam ediyor · Arama ve mesajlar izleniyor").setOngoing(true).setSilent(true)
        .setContentIntent(matchIntent()).setVisibility(NotificationCompat.VISIBILITY_PRIVATE).build()
    override fun onBind(intent:Intent?):IBinder?=null
    override fun onStartCommand(intent:Intent?,flags:Int,startId:Int):Int{
        channels()
        if(Build.VERSION.SDK_INT>=34)startForeground(MATCH_NOTIFICATION,ongoing(),ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
        else startForeground(MATCH_NOTIFICATION,ongoing())
        val next=MatchCallWatch.match
        if(next==null){stopSelf();return START_NOT_STICKY}
        if(current===next&&poll?.isActive==true)return START_NOT_STICKY
        current=next;poll?.cancel();clearCall()
        poll=scope.launch{
            try{
                while(isActive&&MatchCallWatch.match===next){
                    if(!callNotificationsAllowed(this@MatchCallService))break
                    if(MatchCallWatch.foreground){
                        if(shownId!=null)clearCall()
                        if(messageShown){manager.cancel(MESSAGE_NOTIFICATION);messageShown=false}
                        delay(350);continue
                    }
                    if(shownId!=null&&SystemClock.elapsedRealtime()>=expiresAt)clearCall()
                    try{
                        val game=next.api.play("game","game" to next.gameId).optJSONObject("game")
                        if(MatchCallWatch.match!==next)break
                        if(game==null||game.optString("result").isNotBlank())break
                        if(!MatchCallWatch.foreground){
                            val messages=next.messages.observeGame(game)
                            if(messages.isNotEmpty())showMessage(messages)
                        }
                        val notice=incoming(game)
                        if(MatchCallWatch.foreground||notice==null)clearCall()
                        else if(notice.callId!=shownId){
                            clearCall();showCall(notice)
                        }
                    }catch(e:CancellationException){throw e}
                    catch(e:ApiError){if(e.status==401||e.status==403)break}
                    catch(_:Exception){/* transient network failure; existing notification expires on its own */}
                    delay(1800)
                }
            }finally{
                if(current===next){
                    clearCall()
                    if(MatchCallWatch.match===next)MatchCallWatch.match=null
                    stopSelf()
                }
            }
        }
        return START_NOT_STICKY
    }
    private fun showCall(notice:IncomingCall){
        if(!callNotificationsAllowed(this))return
        val kind=if(notice.kind=="video")"Görüntülü arama" else "Sesli arama"
        val publicView=NotificationCompat.Builder(this,CALL_CHANNEL).setSmallIcon(android.R.drawable.ic_menu_call)
            .setContentTitle("Satranç Kaşifi Pro").setContentText("Gelen arama").build()
        val n=NotificationCompat.Builder(this,CALL_CHANNEL).setSmallIcon(android.R.drawable.ic_menu_call)
            .setContentTitle(kind).setContentText(notice.caller+" seni arıyor. Açmak için dokun.")
            .setPriority(NotificationCompat.PRIORITY_HIGH).setCategory(NotificationCompat.CATEGORY_CALL)
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE).setPublicVersion(publicView)
            .setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE))
            .setVibrate(longArrayOf(0,300,250,300)).setTimeoutAfter(notice.remainingMs)
            .setContentIntent(matchIntent()).setAutoCancel(true).setOnlyAlertOnce(true)
            .addAction(android.R.drawable.ic_menu_call,"Aramayı aç",matchIntent()).build()
        n.flags=n.flags or Notification.FLAG_INSISTENT
        manager.notify(CALL_NOTIFICATION,n)
        shownId=notice.callId;expiresAt=SystemClock.elapsedRealtime()+notice.remainingMs
    }
    private fun showMessage(items:List<IncomingMessage>){
        if(!callNotificationsAllowed(this))return
        val publicView=NotificationCompat.Builder(this,MESSAGE_CHANNEL).setSmallIcon(android.R.drawable.ic_dialog_email)
            .setContentTitle("Satranç Kaşifi Pro").setContentText("Yeni mesaj").build()
        val alert=NotificationCompat.Builder(this,MESSAGE_CHANNEL).setSmallIcon(android.R.drawable.ic_dialog_email)
            .setContentTitle(messageNoticeTitle(items)).setContentText("Rakibinden mesaj geldi. Maçı açmak için dokun.")
            .setCategory(NotificationCompat.CATEGORY_MESSAGE).setPriority(NotificationCompat.PRIORITY_HIGH)
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE).setPublicVersion(publicView)
            .setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)).setVibrate(longArrayOf(0,150))
            .setContentIntent(matchIntent()).setAutoCancel(true).build()
        manager.notify(MESSAGE_NOTIFICATION,alert);messageShown=true
    }
    private fun clearCall(){manager.cancel(CALL_NOTIFICATION);shownId=null;expiresAt=0L}
    override fun onDestroy(){
        val previous=current;current=null;scope.cancel();clearCall();manager.cancel(MESSAGE_NOTIFICATION)
        if(MatchCallWatch.match===previous)MatchCallWatch.match=null
        stopForeground(STOP_FOREGROUND_REMOVE)
        super.onDestroy()
    }
    companion object{
        private const val MATCH_CHANNEL="kasif-active-match-v1"
        private const val CALL_CHANNEL="kasif-incoming-call-v1"
        private const val MESSAGE_CHANNEL="kasif-incoming-message-v1"
        private const val MESSAGE_NOTIFICATION=730
        private const val MATCH_NOTIFICATION=728
        private const val CALL_NOTIFICATION=729
    }
}
