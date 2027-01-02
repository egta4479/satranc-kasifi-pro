package org.satranckasifi.nativeapp

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.platform.LocalContext
import androidx.core.app.NotificationCompat
import androidx.work.*
import java.util.concurrent.TimeUnit

private const val REMINDER="kasif-review"
private fun reminderAllowed(c:Context)=Build.VERSION.SDK_INT<33||c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)==PackageManager.PERMISSION_GRANTED
class ReviewReminderWorker(c:Context,p:WorkerParameters):Worker(c,p){
    override fun doWork():Result{
        if(!reminderAllowed(applicationContext))return Result.success()
        val manager=applicationContext.getSystemService(NotificationManager::class.java)
        if(Build.VERSION.SDK_INT>=26)manager.createNotificationChannel(NotificationChannel(REMINDER,"Eğitim hatırlatmaları",NotificationManager.IMPORTANCE_DEFAULT))
        val intent=PendingIntent.getActivity(applicationContext,0,Intent(applicationContext,MainActivity::class.java),PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        manager.notify(301,NotificationCompat.Builder(applicationContext,REMINDER).setSmallIcon(android.R.drawable.ic_dialog_info).setContentTitle("Satranç zamanı!").setContentText("Bugünkü dersini veya tekrarını kaçırma.").setContentIntent(intent).setAutoCancel(true).setVisibility(NotificationCompat.VISIBILITY_PRIVATE).build())
        return Result.success()
    }
}
@Composable
internal fun ReminderSettings(){
    val c=LocalContext.current
    val prefs=remember{c.getSharedPreferences("reminders",Context.MODE_PRIVATE)}
    var enabled by remember{mutableStateOf(prefs.getBoolean("enabled",false)&&reminderAllowed(c))}
    fun save(value:Boolean){
        enabled=value;prefs.edit().putBoolean("enabled",value).apply()
        val work=WorkManager.getInstance(c)
        if(value)work.enqueueUniquePeriodicWork(REMINDER,ExistingPeriodicWorkPolicy.UPDATE,PeriodicWorkRequestBuilder<ReviewReminderWorker>(24,TimeUnit.HOURS).setInitialDelay(24,TimeUnit.HOURS).build())
        else work.cancelUniqueWork(REMINDER)
    }
    val permit=rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()){ok->save(ok)}
    Text("Günlük eğitim bildirimi",style=MaterialTheme.typography.titleMedium)
    Text("Uygulama kapalıyken de günlük hatırlatma al. Saat, Android pil optimizasyonuna göre değişebilir.")
    Switch(checked=enabled,onCheckedChange={if(it&&!reminderAllowed(c)&&Build.VERSION.SDK_INT>=33)permit.launch(Manifest.permission.POST_NOTIFICATIONS) else save(it)})
}

@Composable
internal fun CallNotificationSettings(m:KasifModel){
    val c=LocalContext.current
    Text("Arama ve mesaj bildirimleri",style=MaterialTheme.typography.titleMedium)
    Text("Arka planda arama ve maç mesajlarını al.")
    Switch(checked=m.backgroundAlerts,onCheckedChange=m::changeBackgroundAlerts)
    Text("Mikrofon veya kamera yalnız başlattığın ya da kabul ettiğin görüşmede kullanılır.")
    OutlinedButton(onClick={
        c.startActivity(Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(android.provider.Settings.EXTRA_APP_PACKAGE,c.packageName))
    }){Text("Bildirim izinlerini yönet")}
}
