package org.satranckasifi.nativeapp

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat

/** Started only from a visible, explicitly consenting Activity. It does not
 * restart camera/mic after process death or Android's user-initiated Stop. */
class CallMediaService:Service(){
    private val calls get()=NativeRuntime.model(applicationContext).calls
    private var generation=-1L
    override fun onBind(intent:Intent?):IBinder?=null
    override fun onStartCommand(intent:Intent?,flags:Int,startId:Int):Int{
        if(intent?.action==END){
            if(intent.getLongExtra("generation",-1L)==calls.generationKey&&intent.getStringExtra("gameId")==calls.gameId&&calls.gameId.isNotBlank())calls.hangUp()
            return START_NOT_STICKY
        }
        if(intent?.getLongExtra("generation",-1L)!=calls.generationKey||calls.gameId.isBlank()){stopSelf();return START_NOT_STICKY}
        generation=calls.generationKey
        val manager=getSystemService(NotificationManager::class.java)
        if(Build.VERSION.SDK_INT>=26)manager.createNotificationChannel(NotificationChannel(CHANNEL,"Devam eden sesli ve görüntülü görüşme",NotificationManager.IMPORTANCE_LOW).apply{setSound(null,null);lockscreenVisibility=Notification.VISIBILITY_PRIVATE})
        val game=calls.gameId
        val open=PendingIntent.getActivity(this,741,Intent(this,MainActivity::class.java).setAction(MatchCallWatch.OPEN_MATCH)
            .putExtra("gameId",game).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP),PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val stop=PendingIntent.getService(this,742,Intent(this,CallMediaService::class.java).setAction(END).putExtra("gameId",game).putExtra("generation",generation),PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val n=NotificationCompat.Builder(this,CHANNEL).setSmallIcon(android.R.drawable.ic_menu_call).setContentTitle("Satranç Kaşifi Pro")
            .setContentText(if(calls.kind=="video")"Görüntülü görüşme devam ediyor" else "Sesli görüşme devam ediyor")
            .setContentIntent(open).setOngoing(true).setSilent(true).setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .addAction(android.R.drawable.ic_menu_close_clear_cancel,"Görüşmeyi bitir",stop).build()
        try{
            if(Build.VERSION.SDK_INT>=30)startForeground(740,n,ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE or (if(calls.kind=="video")ServiceInfo.FOREGROUND_SERVICE_TYPE_CAMERA else 0))
            else startForeground(740,n)
            calls.serviceReady=true
        }catch(_:Exception){calls.serviceStopped();stopSelf()}
        return START_NOT_STICKY
    }
    override fun onDestroy(){if(calls.serviceReady&&generation==calls.generationKey)calls.serviceStopped();stopForeground(STOP_FOREGROUND_REMOVE);super.onDestroy()}
    companion object{private const val CHANNEL="kasif-live-media-v1";private const val END="org.satranckasifi.nativeapp.END_MEDIA"}
}
