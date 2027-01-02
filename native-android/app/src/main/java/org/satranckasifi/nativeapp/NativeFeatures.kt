package org.satranckasifi.nativeapp

import android.Manifest
import android.content.pm.PackageManager
import android.media.MediaPlayer
import android.media.MediaRecorder
import android.os.Build
import android.speech.tts.TextToSpeech
import android.util.Base64
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.Locale

@Composable
internal fun SpeakText(text:String) {
    val context=LocalContext.current
    var ready by remember {mutableStateOf(false)}
    val tts=remember {TextToSpeech(context){ready=it==TextToSpeech.SUCCESS}}
    DisposableEffect(tts){onDispose{tts.stop();tts.shutdown()}}
    TextButton(enabled=ready&&text.isNotBlank(),onClick={
        if(tts.setLanguage(Locale.forLanguageTag("tr-TR"))>=0)tts.speak(text,TextToSpeech.QUEUE_FLUSH,null,"lesson")
        else ready=false
    }){Text(if(ready)"Türkçe dinle" else "Ses motoru hazırlanıyor / Türkçe ses gerekli")}
}

@Composable
internal fun OfflineStudy(back:()->Unit) {
    var advanced by remember{mutableStateOf(false)}
    if(advanced){AdvancedAcademy{advanced=false};return}
    val context=LocalContext.current
    val rows=remember {runCatching{JSONArray(context.assets.open("offline-lessons.json").bufferedReader().use{it.readText()})}.getOrNull()}
    var selected by remember {mutableStateOf<JSONObject?>(null)}
    var step by remember {mutableIntStateOf(0)}
    var feedback by remember {mutableStateOf("")}
    TextButton(onClick={if(selected!=null){selected=null;step=0}else back()}){Text("← Geri")}
    val lesson=selected
    if(lesson==null){
        Headline("Çevrimdışı eğitim","İnternet olmadan dersleri çalış. Bu alıştırmalar okul veya hesap puanına yazılmaz.")
        OutlinedButton(onClick={advanced=true}){Text("Uzmanlık kütüphanesi")}
        if(rows==null){Text("Ders paketi bulunamadı.");return}
        repeat(rows.length()){i->val t=rows.getJSONObject(i);Card(onClick={selected=t;step=0;feedback=""},modifier=Modifier.fillMaxWidth()){Text(t.optString("title"),Modifier.padding(14.dp))}}
    }else{
        val frames=lesson.optJSONArray("frames")?:return
        val frame=frames.getJSONObject(step)
        Headline(lesson.optString("title"),frame.optString("instruction"))
        SpeakText(frame.optString("instruction"))
        Board(frame.optString("fen"),lesson.optString("side")=="b",frame.strings("legalMoves"),step<frames.length()-1){u->
            if(u==frame.optString("move")){step=(step+1).coerceAtMost(frames.length()-1);feedback="Doğru hamle!"}
            else feedback="Tekrar dene."
        }
        Text(feedback)
        Row{
            OutlinedButton(enabled=step>0,onClick={step--}){Text("Önceki")}
            OutlinedButton(enabled=step<frames.length()-1,onClick={step++;feedback=""}){Text("Hamleyi göster")}
        }
    }
}

@Composable
internal fun BotGame(m:KasifModel,back:()->Unit) {
    var game by remember {mutableStateOf<JSONObject?>(null)}
    var level by remember {mutableStateOf("easy")}
    var preview by remember {mutableStateOf<String?>(null)}
    var recent by remember {mutableStateOf<Set<String>>(emptySet())}
    fun start()=m.action{
        game=m.api.study("bot","moves" to JSONArray(),"level" to level)
        preview=null;recent=emptySet()
    }
    LaunchedEffect(Unit){start()}
    TextButton(onClick=back){Text("← Oyun merkezi")}
    Headline("Bilgisayara karşı","Stockfish 17.1 Lite · derecesiz")
    PieceThemePicker(m)
    listOf("easy" to "Başlangıç","medium" to "Orta","advanced" to "İleri","expert" to "Usta").chunked(2).forEach{row->Row{row.forEach{(id,label)->FilterChip(selected=level==id,onClick={level=id},enabled=!m.busy,label={Text(label)})}}}
    game?.let{g->
        val fen=g.optString("fen")
        val legal=g.strings("legalMoves")
        val pending=preview
        val result=g.optString("result")
        Text(when {
            pending!=null -> "Bilgisayar düşünüyor…"
            result.isNotBlank() -> "Sonuç: $result"
            else -> "Sıra sende."
        })
        Board(pending?:fen,false,if(pending==null)legal else emptyList(),!m.busy&&pending==null&&result.isBlank(),
            recent=if(pending!=null)ChessModel.changedSquares(fen,pending) else recent){u->
            if(!m.busy&&preview==null&&u in legal)m.action{
                val shown=ChessModel.previewMove(fen,u,legal)
                preview=shown
                try {
                    val response=m.api.study("bot","moves" to g.optJSONArray("moves"),"move" to u,"level" to level)
                    recent=ChessModel.changedSquares(shown,response.optString("fen"))
                    game=response
                } finally {
                    // On error keep the confirmed position and allow the same move again.
                    preview=null
                }
            }
        }
    }
    Button(enabled=!m.busy&&preview==null,onClick={start()}){Text("Yeni oyun")}
}

private suspend fun KasifModel.school(op:String,vararg args:Pair<String,Any?>)=api.request("/api/school",json("op" to op,*args))

@Composable
internal fun SchoolPanel(m:KasifModel){
    var schools by remember {mutableStateOf<List<JSONObject>>(emptyList())}
    var current by remember {mutableStateOf<JSONObject?>(null)}
    var report by remember {mutableStateOf<JSONObject?>(null)}
    var group by remember {mutableStateOf("")}
    var name by remember {mutableStateOf("")}
    var task by remember {mutableStateOf("film-0")}
    var due by remember {mutableStateOf("")}
    var event by remember {mutableStateOf("")}
    var invite by remember {mutableStateOf("")}
    var studentIds by remember {mutableStateOf(setOf<String>())}
    var communityName by remember {mutableStateOf("")}
    var communityNick by remember {mutableStateOf("")}
    fun open(id:String)=m.action{current=m.school("read","school" to id);report=m.api.request("/api/pro/report",json("scope" to id));studentIds=emptySet()}
    fun list()=m.action{schools=m.school("list").objects("list")}
    LaunchedEffect(Unit){list()}
    val s=current
    if(s==null){
        Headline("Topluluklarım","Tek hesabınla kulüplere katıl veya kendi topluluğunu yönet.")
        OutlinedTextField(communityName,{communityName=it},label={Text("Yeni topluluk adı")},modifier=Modifier.fillMaxWidth())
        OutlinedTextField(communityNick,{communityNick=it},label={Text("Toplulukta görünen takma ad")},modifier=Modifier.fillMaxWidth())
        Button(enabled=!m.busy&&communityName.trim().length>=2&&communityNick.trim().length>=2,onClick={m.action{current=m.school("create","name" to communityName.trim(),"nick" to communityNick.trim());report=null;communityName="";communityNick=""}}){Text("Topluluk oluştur")}
        schools.forEach{ item->Card(onClick={open(item.optString("id"))},modifier=Modifier.fillMaxWidth()){Text(item.optString("name")+" · "+(if(item.optString("role")=="Oyuncu")"Oyuncu" else "Topluluk yöneticisi"),Modifier.padding(16.dp))}}
        OutlinedTextField(invite,{invite=it},label={Text("Davet kodu")});OutlinedTextField(name,{name=it},label={Text("Takma ad")})
        Button(enabled=!m.busy&&invite.isNotBlank()&&name.isNotBlank(),onClick={m.action{m.school("join","code" to invite.trim(),"name" to name);schools=m.school("list").objects("list")}}){Text("Davetle topluluğa katıl")}
        return
    }
    val id=s.optString("id")
    val role=s.optJSONObject("me")?.optString("role")?:""
    val staff=role=="Yönetici"||role=="Öğretmen"
    fun act(op:String,vararg args:Pair<String,Any?>)=m.action{
        current=m.school(op,"school" to id,"rev" to s.optInt("rev"),*args)
        report=m.api.request("/api/pro/report",json("scope" to id))
    }
    TextButton(onClick={current=null;report=null;list()}){Text("← Topluluklar")}
    Headline(s.optString("name"),if(staff)"Topluluk yöneticisi" else "Oyuncu")
    report?.objects("students")?.forEach{r->val summary=r.optJSONObject("summary")?:JSONObject();Info(r.optString("name"),"Çalışma: "+summary.optInt("attempts")+" · Doğru: "+summary.optInt("correct"))}
    if(staff){
        Text("Gruplar ve oyuncular",style=MaterialTheme.typography.titleLarge)
        Button(enabled=!m.busy,onClick={act("quickInvite","group" to (s.strings("groups").firstOrNull()?:"Genel"))}){Text("Hızlı oyuncu daveti")}
        if(role=="Yönetici")OutlinedButton(enabled=!m.busy,onClick={act("invite","role" to "Öğretmen")}){Text("Topluluk yöneticisi daveti")}
        OutlinedTextField(group,{group=it},label={Text("Grup adı")})
        OutlinedTextField(name,{name=it},label={Text("Oyuncu adı / her satıra bir oyuncu")})
        Button(enabled=!m.busy&&name.isNotBlank()&&group.isNotBlank(),onClick={act("enroll","name" to name,"group" to group,"newGroup" to !s.strings("groups").contains(group))}){Text("Oyuncu daveti oluştur")}
        s.objects("invites").forEach{v->androidx.compose.foundation.text.selection.SelectionContainer{Info(if(v.optString("role")=="Oyuncu")"Oyuncu daveti" else "Topluluk yöneticisi daveti",v.optString("code"))}}
        Text("Ödev hazırla",style=MaterialTheme.typography.titleLarge)
        OutlinedTextField(task,{task=it},label={Text("Ders kimliği (örn. film-0)")})
        OutlinedTextField(due,{due=it},label={Text("Teslim tarihi YYYY-AA-GG")})
        Button(enabled=!m.busy&&due.length==10,onClick={act("assign","task" to task,"group" to group,"due" to due)}){Text("Ödevi ver")}
        Text("Turnuva oluştur",style=MaterialTheme.typography.titleLarge)
        s.objects("kids").forEach{k->val kid=k.optString("id");Row(verticalAlignment=Alignment.CenterVertically){Checkbox(kid in studentIds,{checked->studentIds=if(checked)studentIds+kid else studentIds-kid});Text(k.optString("name"))}}
        OutlinedTextField(event,{event=it},label={Text("Turnuva adı")})
        Button(enabled=!m.busy&&studentIds.size>=2&&event.isNotBlank(),onClick={act("event","name" to event,"ids" to JSONArray(studentIds.toList()),"type" to "İsviçre","online" to true,"minutes" to 10,"increment" to 5,"limit" to 3)}){Text("Çevrimiçi turnuva oluştur")}
        s.objects("events").forEach{e->Info(e.optString("name"),"Tur: "+(e.optJSONArray("rounds")?.length()?:0)+" / "+e.optInt("limit"))
            if(e.optLong("closed")==0L)OutlinedButton(enabled=!m.busy,onClick={act("start","event" to e.optString("id"))}){Text("Sonraki turu başlat")}
        }
    }
    OutlinedButton(enabled=!m.busy,onClick={open(id)}){Text("Yenile")}
}

@Composable
internal fun Permissions(m:KasifModel){
    var lobby by remember {mutableStateOf<JSONObject?>(null)}
    fun refresh()=m.action{lobby=m.api.play("lobby")}
    LaunchedEffect(Unit){refresh()}
    Text("İletişim izinleri",style=MaterialTheme.typography.titleLarge)
    val me=lobby?.optJSONObject("me")
    val channels=listOf("text" to "Yazışma","voice" to "Sesli mesaj","audio" to "Sesli görüşme","video" to "Görüntülü görüşme")
    if(m.mode=="student"&&me!=null){
        Text("Güvenli oyun ayarları",style=MaterialTheme.typography.titleLarge)
        val storedEnabled=me.optBoolean("enabled")
        val storedCross=me.optBoolean("cross")
        val storedKnown=me.optBoolean("personalFriends")
        var enabled by remember(storedEnabled){mutableStateOf(storedEnabled)}
        var cross by remember(storedCross){mutableStateOf(storedCross)}
        var known by remember(storedKnown){mutableStateOf(storedKnown)}
        var adult by remember{mutableStateOf(false)}
        Row(verticalAlignment=Alignment.CenterVertically){Checkbox(enabled,{enabled=it});Text("Çevrimiçi maç ve arkadaşlık")}
        Row(verticalAlignment=Alignment.CenterVertically){Checkbox(known,{known=it});Text("Tanıdığım bireysel arkadaşlarla kodla oyna")}
        Row(verticalAlignment=Alignment.CenterVertically){Checkbox(cross,{cross=it});Text("Okul dışı / genel eşleşme")}
        if(cross&&!storedCross)Row(verticalAlignment=Alignment.CenterVertically){Checkbox(adult,{adult=it});Text("Yetişkinim veya velimle birlikte bu tercihi yapıyorum")}
        Button(enabled=!m.busy&&(!cross||storedCross||adult),onClick={m.action{
            m.api.play("settings","enabled" to enabled,"cross" to cross,"personalFriends" to known,"adultConfirmed" to adult)
            lobby=m.api.play("lobby");m.refreshOnline(preferLobby=true)
        }},modifier=Modifier.fillMaxWidth()){Text("Oyun izinlerini kaydet")}
        val effective=me.optJSONObject("effective")
        Text("Etkin izin: "+if(effective?.optBoolean("enabled")==true)"Oyun açık" else "Oyun kapalı")
        if(me.optBoolean("canShowUsername"))OutlinedButton(enabled=!m.busy,onClick={m.action{
            m.api.play("playerName","show" to !me.optBoolean("showUsername"));lobby=m.api.play("lobby")
        }}){Text(if(me.optBoolean("showUsername"))"Kullanıcı adımı gizle" else "Güvenli kullanıcı adımı göster")}
        Text("Maç iletişimi",style=MaterialTheme.typography.titleMedium)
        val prefs=me.optJSONObject("channels")?:JSONObject()
        channels.forEach{(id,label)->Row(verticalAlignment=Alignment.CenterVertically){Checkbox(prefs.optBoolean(id),{checked->m.action{
            val next=json(*channels.map{(k,_)->k to if(k==id)checked else prefs.optBoolean(k)}.toTypedArray())
            m.api.play("chatPrefs","channels" to next);lobby=m.api.play("lobby")
        }},enabled=!m.busy);Text(label)}}
        if(me.has("directMedia"))Row(verticalAlignment=Alignment.CenterVertically){Checkbox(me.optBoolean("directMedia"),{checked->m.action{
            m.api.play("chatPrefs","channels" to prefs,"directMedia" to checked);lobby=m.api.play("lobby")
        }},enabled=!m.busy);Text("Onaylı arkadaşlarla P2P (ağ adresi görülebilir)")}
    }
    lobby?.objects("rules")?.forEach{r->
        Info(r.optString("name"),r.optString("role")+" "+r.optString("group"))
        val role=r.optString("role")
        Row(verticalAlignment=Alignment.CenterVertically){Checkbox(r.optBoolean("enabled"),{checked->m.action{
            m.api.play("schoolPolicy","school" to r.optString("school"),"group" to r.optString("group"),"enabled" to checked,"cross" to r.optBoolean("cross"));lobby=m.api.play("lobby")
        }},enabled=!m.busy);Text("Serbest maç ve arkadaşlık izni")}
        if(role!="Öğretmen")Row(verticalAlignment=Alignment.CenterVertically){Checkbox(r.optBoolean("cross"),{checked->m.action{
            m.api.play("schoolPolicy","school" to r.optString("school"),"enabled" to r.optBoolean("enabled"),"cross" to checked);lobby=m.api.play("lobby")
        }},enabled=!m.busy);Text("Okul dışı oyun izni")}
        val prefs=r.optJSONObject("channels")?:JSONObject()
        channels.forEach{(id,label)->Row(verticalAlignment=Alignment.CenterVertically){Checkbox(prefs.optBoolean(id),{checked->m.action{
            val next=json(*channels.map{(k,_)->k to if(k==id)checked else prefs.optBoolean(k)}.toTypedArray())
            m.api.play("chatPolicy","school" to r.optString("school"),"group" to r.optString("group"),"channels" to next);lobby=m.api.play("lobby")
        }},enabled=!m.busy);Text(label)}}
        if(r.has("directMedia"))Row(verticalAlignment=Alignment.CenterVertically){Checkbox(r.optBoolean("directMedia"),{checked->m.action{
            m.api.play("chatPolicy","school" to r.optString("school"),"group" to r.optString("group"),"channels" to prefs,"directMedia" to checked);lobby=m.api.play("lobby")
        }},enabled=!m.busy);Text("Onaylı arkadaşlarla P2P izni (ağ adresi görülebilir)")}
    }
    if(m.mode=="student"){
        var blocked by remember{mutableStateOf<List<JSONObject>>(emptyList())}
        OutlinedButton(enabled=!m.busy,onClick={m.action{blocked=m.api.play("blocks").objects("rows")}}){Text("Engellenen oyuncuları göster")}
        blocked.forEach{b->Row(verticalAlignment=Alignment.CenterVertically){Text(b.optString("alias"),Modifier.weight(1f));TextButton(enabled=!m.busy,onClick={m.action{m.api.play("unblock","person" to b.optString("id"));blocked=m.api.play("blocks").objects("rows")}}){Text("Engeli kaldır")}}}
    }
    OutlinedButton(enabled=!m.busy,onClick={refresh()}){Text("İzinleri yenile")}
}

@Composable
internal fun Tournaments(m:KasifModel){
    var schools by remember {mutableStateOf<List<JSONObject>>(emptyList())}
    var selected by remember {mutableStateOf<Pair<String,String>?>(null)}
    var board by remember {mutableStateOf<JSONObject?>(null)}
    suspend fun refresh(){
        val p=selected
        if(p==null) schools=m.school("list").objects("list").map{m.school("read","school" to it.optString("id"))}
        else board=m.api.study("tournament","school" to p.first,"event" to p.second)
    }
    LaunchedEffect(selected){while(true){if(!m.busy)m.action{refresh()};delay(5000)}}
    Headline("Turnuvalar","Topluluk turnuvaları ve canlı masalar")
    val g=board;val p=selected
    if(p!=null){
        TextButton(onClick={selected=null;board=null}){Text("← Turnuvalar")}
        if(g!=null){
            Info(g.optString("title"),"Tur "+g.optInt("round")+" · "+g.optString("result").ifBlank{"Maç devam ediyor"})
            Board(g.optString("fen"),g.optString("side")=="b",g.strings("legalMoves"),!m.busy){u->m.action{
                m.school("move","school" to p.first,"event" to p.second,"index" to g.optInt("index"),"game" to g.optString("id"),"round" to g.optInt("round"),"ply" to g.strings("moves").size,"replay" to g.optInt("replay"),"previous" to g.opt("previous"),"from" to u.take(2),"to" to u.substring(2,4),"promotion" to (u.getOrNull(4)?.toString()?:"q"))
                refresh()
            }}
            Text(g.strings("moves").joinToString(" "))
        }
    }else schools.forEach{s->Text(s.optString("name"),style=MaterialTheme.typography.titleLarge);s.objects("events").forEach{e->
        Info(e.optString("name"),"Tur "+(e.optJSONArray("rounds")?.length()?:0)+" / "+e.optInt("limit"))
        if(s.optJSONObject("me")?.optString("role")=="Oyuncu"&&e.optBoolean("online")&&(e.optJSONArray("rounds")?.length()?:0)>0)Button(enabled=!m.busy,onClick={selected=s.optString("id") to e.optString("id")}){Text("Masamı aç")}
    }}
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun MatchChat(m:KasifModel,g:JSONObject,refresh:suspend ()->Unit){
    val comm=g.optJSONObject("communication")?:return
    val allowed=comm.optJSONObject("allowed")?:return
    val id=g.optString("id")
    var message by rememberSaveable(id){mutableStateOf("")}
    val messages=(comm.objects("messages")+g.objects("messages").map{legacy->
        json("id" to ("preset-"+legacy.optLong("at")+"-"+legacy.optString("side")),"side" to legacy.optString("side"),"text" to legacy.optString("text"),"at" to legacy.optLong("at"),"kind" to "preset")
    }).sortedBy{it.optLong("at")}
    val scroll=rememberScrollState()
    LaunchedEffect(messages.lastOrNull()?.optString("id")){withFrameNanos{};scroll.scrollTo(scroll.maxValue)}
    fun send(op:String,vararg args:Pair<String,Any?>)=m.action{m.api.play(op,"game" to id,*args);refresh()}
    Column(Modifier.fillMaxWidth().heightIn(min=64.dp,max=180.dp).verticalScroll(scroll)){
        if(messages.isEmpty())Text("Henüz mesaj yok.",style=MaterialTheme.typography.bodySmall)
        messages.forEach{msg->key(msg.optString("id")){
            val mine=msg.optString("side")=="mine"
            Surface(color=if(mine)MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surfaceVariant,
                shape=MaterialTheme.shapes.medium,modifier=Modifier.align(if(mine)Alignment.End else Alignment.Start).padding(vertical=3.dp)){
                Column(Modifier.padding(horizontal=10.dp,vertical=6.dp)){
                    Text(if(mine)"Sen" else "Rakip",style=MaterialTheme.typography.labelSmall)
                    Text(if(msg.optString("kind")=="voice")"Sesli mesaj" else msg.optString("text"))
                    if(msg.optString("kind")=="voice"&&allowed.optBoolean("voice"))VoicePlayback(m,id,msg.optString("id"))
                }
            }
        }}
    }
    if(allowed.optBoolean("preset")){
        FlowRow{listOf("İyi oyunlar!","Güzel hamle!","Teşekkürler!","Tebrikler!").forEach{text->TextButton(onClick={send("message","message" to text)},enabled=!m.busy){Text(text)}}}
        FlowRow{listOf("👍","👏","🙂","🤝","🎉","♟️","❤️","😮").forEach{emoji->TextButton(enabled=!m.busy,onClick={send("chatSend","kind" to "emoji","text" to emoji)}){Text(emoji)}}}}
    if(allowed.optBoolean("text")){
        OutlinedTextField(message,{message=it.take(240)},label={Text("Mesaj yaz")},modifier=Modifier.fillMaxWidth(),maxLines=2)
        Button(enabled=!m.busy&&message.isNotBlank(),onClick={val text=message;m.action{m.api.play("chatSend","game" to id,"kind" to "text","text" to text);message="";refresh()}}){Text("Gönder")}
    }
    if(!allowed.optBoolean("text"))Text("Yazışma izni kapalı. Oyun ve iletişim izinlerini kontrol et.",style=MaterialTheme.typography.bodySmall)
    if(allowed.optBoolean("voice"))VoiceRecord(m,id,refresh)
    Text("Kişisel bilgilerini, adresini veya telefonunu paylaşma.",style=MaterialTheme.typography.bodySmall)
    var report by remember {mutableStateOf(false)}
    TextButton(onClick={report=true}){Text("Oyuncuyu bildir")}
    if(report)AlertDialog(onDismissRequest={report=false},title={Text("Bildirim nedeni")},text={Column{listOf("Uygunsuz mesaj","Rahatsız etme","Kişisel bilgi isteme","Uygunsuz ses veya görüntü","Diğer").forEach{reason->TextButton(onClick={report=false;send("chatReport","reason" to reason)}){Text(reason)}}}},confirmButton={},dismissButton={TextButton(onClick={report=false}){Text("Vazgeç")}})
}
@Composable
private fun VoiceRecord(m:KasifModel,game:String,refresh:suspend ()->Unit){
    val context=LocalContext.current
    var recorder by remember {mutableStateOf<MediaRecorder?>(null)}
    var file by remember {mutableStateOf<File?>(null)}
    var permission by remember {mutableStateOf(context.checkSelfPermission(Manifest.permission.RECORD_AUDIO)==PackageManager.PERMISSION_GRANTED)}
    val request=rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()){permission=it}
    fun discard(){val r=recorder;recorder=null;runCatching{r?.stop()};r?.release();file?.delete();file=null}
    DisposableEffect(game){onDispose{discard()}}
    LaunchedEffect(recorder){if(recorder!=null){delay(12000);runCatching{recorder?.stop()};recorder?.release();recorder=null}}
    Row{
        if(recorder==null&&file==null)OutlinedButton(enabled=!m.busy,onClick={
            if(!permission)request.launch(Manifest.permission.RECORD_AUDIO)
            else runCatching{
                val f=File.createTempFile("voice-",".m4a",context.cacheDir);file=f
                val r=if(Build.VERSION.SDK_INT>=31)MediaRecorder(context) else MediaRecorder()
                r.setAudioSource(MediaRecorder.AudioSource.MIC);r.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4);r.setAudioEncoder(MediaRecorder.AudioEncoder.AAC);r.setAudioEncodingBitRate(48000);r.setOutputFile(f.absolutePath);r.prepare();r.start();recorder=r
            }.onFailure{discard();m.error="Mikrofon başlatılamadı."}
        }){Text("Ses kaydet")}
        if(recorder!=null)OutlinedButton(onClick={runCatching{recorder?.stop()};recorder?.release();recorder=null}){Text("Kaydı durdur")}
        if(recorder==null&&file!=null)Button(enabled=!m.busy,onClick={val f=file?:return@Button;m.action{
            require(f.length() in 17L..196608L){"Ses kaydı geçersiz veya çok büyük."}
            m.api.play("chatSend","game" to game,"kind" to "voice","mime" to "audio/mp4","audio" to Base64.encodeToString(f.readBytes(),Base64.NO_WRAP));f.delete();file=null;refresh()
        }}){Text("Ses gönder")}
        if(file!=null)TextButton(onClick={discard()}){Text("Sil")}
    }
}
@Composable
private fun VoicePlayback(m:KasifModel,game:String,id:String){
    val context=LocalContext.current
    var player by remember {mutableStateOf<MediaPlayer?>(null)}
    var file by remember {mutableStateOf<File?>(null)}
    fun stop(){player?.release();player=null;file?.delete();file=null}
    DisposableEffect(id){onDispose{stop()}}
    TextButton(enabled=!m.busy,onClick={m.action{
        stop();val r=m.api.play("chatVoice","game" to game,"id" to id)
        val f=File.createTempFile("message-",".audio",context.cacheDir);file=f;f.writeBytes(Base64.decode(r.optString("audio"),Base64.DEFAULT))
        val p=MediaPlayer();player=p;p.setDataSource(f.absolutePath);p.setOnCompletionListener{stop()};p.prepare();p.start()
    }}){Text("Dinle")}
}

@Composable
internal fun StudentJoin(m:KasifModel){
    var code by remember {mutableStateOf("")}
    var nick by remember {mutableStateOf("")}
    var result by remember {mutableStateOf("")}
    Text("Okula katıl",style=MaterialTheme.typography.titleLarge)
    OutlinedTextField(code,{code=it},label={Text("Öğretmenin verdiği davet kodu")},modifier=Modifier.fillMaxWidth())
    OutlinedTextField(nick,{nick=it},label={Text("Takma ad")},modifier=Modifier.fillMaxWidth())
    Button(enabled=!m.busy&&code.isNotBlank()&&nick.isNotBlank(),onClick={m.action{val s=m.school("join","code" to code.trim(),"name" to nick);result=s.optString("name")+" okuluna katıldın.";code=""}}){Text("Katıl")}
    if(result.isNotBlank())Text(result)
}
