package org.satranckasifi.nativeapp

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import org.json.JSONObject

internal val Green = Color(0xFF125849)
private val Cream = Color(0xFFF0F5F2)
private val Dark = Color(0xFF16392D)
private val colors = lightColorScheme(primary=Green,onPrimary=Color.White,primaryContainer=Color(0xFFD7EFE3),onPrimaryContainer=Dark,
    secondary=Color(0xFF526D60),secondaryContainer=Color(0xFFE2EDE5),background=Cream,surface=Color.White,onSurface=Dark,
    surfaceVariant=Color(0xFFE4ECE7),onSurfaceVariant=Color(0xFF455F53),outline=Color(0xFFA2B5AB),outlineVariant=Color(0xFFD7E2DB))
private val kasifTypography=Typography(
    headlineMedium=androidx.compose.ui.text.TextStyle(fontWeight=FontWeight.Bold,fontSize=26.sp,lineHeight=32.sp),
    titleLarge=androidx.compose.ui.text.TextStyle(fontWeight=FontWeight.Bold,fontSize=20.sp,lineHeight=26.sp),
    titleMedium=androidx.compose.ui.text.TextStyle(fontWeight=FontWeight.SemiBold,fontSize=16.sp,lineHeight=22.sp),
    titleSmall=androidx.compose.ui.text.TextStyle(fontWeight=FontWeight.SemiBold,fontSize=14.sp,lineHeight=20.sp),
    bodyMedium=androidx.compose.ui.text.TextStyle(fontSize=15.sp,lineHeight=21.sp),
    bodySmall=androidx.compose.ui.text.TextStyle(fontSize=13.sp,lineHeight=18.sp),
    labelLarge=androidx.compose.ui.text.TextStyle(fontWeight=FontWeight.SemiBold,fontSize=14.sp,lineHeight=20.sp))
class KasifModel : ViewModel() {
    val api = Api(BuildConfig.SERVER_ORIGIN)
    var logged by mutableStateOf(false)
    var mode by mutableStateOf("student")
    var assignment by mutableStateOf<JSONObject?>(null)
    var offline by mutableStateOf(false)
    var handle by mutableStateOf("")
    var recovery by mutableStateOf("")
    var liveGame by mutableStateOf<JSONObject?>(null)
    var onlineLobby by mutableStateOf<JSONObject?>(null)
    var onlineConnection by mutableStateOf("")
    var botMode by mutableStateOf(false)
    var requestedCallId by mutableStateOf<String?>(null)
    var handledCallId by mutableStateOf<String?>(null)
    var currentStudy by mutableStateOf<JSONObject?>(null)
    var studyKind by mutableStateOf("lesson")
    var studyOffset by mutableIntStateOf(0)
    private var onlineSequence=0L
    fun resetOnline(){
        onlineSequence++;liveGame=null;onlineLobby=null;onlineConnection="";botMode=false
        requestedCallId=null;handledCallId=null;currentStudy=null;studyKind="lesson";studyOffset=0
    }
    suspend fun refreshOnline(poll:Boolean=false,preferLobby:Boolean=false){
        if(!logged||mode!="student")return
        val sequence=++onlineSequence
        val epoch=actionEpoch
        val id=if(preferLobby)null else liveGame?.optString("id")
        val data=if(id.isNullOrEmpty())api.play("lobby") else api.play("game","game" to id)
        if(!logged||sequence!=onlineSequence||epoch!=actionEpoch||(poll&&busy))return
        if(id.isNullOrEmpty()){onlineLobby=data;liveGame=data.optJSONObject("active")}
        else data.optJSONObject("game")?.let{next->
            if(liveGame?.optString("id")==id&&next.strings("moves").size>=(liveGame?.strings("moves")?.size?:0))liveGame=next
        }
        onlineConnection=""
    }
    fun onlineFailure(e:Exception){
        if(e is ApiError&&e.status==401){logged=false;resetOnline();api.forget()}
        else onlineConnection="Bağlantı kesildi, yeniden deneniyor…"
    }
    var actionEpoch = 0L
        private set
    var busy by mutableStateOf(false)
    var error by mutableStateOf("")
    fun action(block: suspend () -> Unit) {
        if (busy) return
        viewModelScope.launch {
            actionEpoch++; busy=true; error=""
            try { block() }
            catch(e: CancellationException) { throw e }
            catch(e: Exception) {
                error = e.message ?: "Bağlantı kurulamadı."
                if(e is ApiError && e.status==401) { logged=false; resetOnline(); api.forget() }
            } finally { busy=false }
        }
    }
    fun finishCall(game:String,call:String) { viewModelScope.launch { runCatching { api.play("chatEnd","game" to game,"call" to call) } } }
    fun signOut() = action {
        api.request("/api/auth",json("op" to "logout"))
        api.forget(); logged=false; resetOnline(); recovery=""; handle="";assignment=null;mode="student"
    }
}
class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val model=ViewModelProvider(this)[KasifModel::class.java]
        setContent { MaterialTheme(colorScheme=colors,typography=kasifTypography,shapes=Shapes(small=RoundedCornerShape(10.dp),medium=RoundedCornerShape(16.dp),large=RoundedCornerShape(22.dp))) { KasifApp(model) } }
    }
}
private val tabs=listOf("Ana Sayfa","Eğitimim","Maç Yap","Turnuvalar","Gelişimim","Ayarlar")
@Composable
fun KasifApp(m: KasifModel) {
    var tab by rememberSaveable(m.logged) { mutableIntStateOf(0) }
    val playTab=m.logged&&m.mode=="student"&&tab==2
    val inMatch=playTab&&m.liveGame!=null&&!m.botMode
    val menu=if(m.mode=="student")tabs else listOf("Okullarım","İzinler","Ayarlar")
    val scroll=rememberScrollState()
    LaunchedEffect(tab,m.currentStudy?.optString("attempt"),m.currentStudy?.optBoolean("done")){scroll.scrollTo(0)}
    Scaffold(containerColor=Cream, bottomBar={
        if(m.logged&&!inMatch) KasifNavigation(menu,tab){tab=it;m.error="";if(it!=2)m.botMode=false}
    }) { insets ->
        if(playTab){
            Box(Modifier.fillMaxSize().padding(insets)){Play(m){m.botMode=false;tab=0}}
        }else Column(Modifier.fillMaxSize().padding(insets).verticalScroll(scroll).padding(16.dp),
            verticalArrangement=Arrangement.spacedBy(12.dp)) {
            KasifBrand()
            Box(Modifier.fillMaxWidth().height(4.dp)){if(m.busy) LinearProgressIndicator(Modifier.fillMaxWidth())}
            if(m.error.isNotBlank()) Text(m.error,color=MaterialTheme.colorScheme.error,style=MaterialTheme.typography.bodyMedium)
            if(!m.logged) { if(m.offline) OfflineStudy {m.offline=false} else Login(m) } else {
                if(m.recovery.isNotEmpty()) Card {
                    Column(Modifier.padding(16.dp),verticalArrangement=Arrangement.spacedBy(8.dp)) {
                        Text("Kurtarma kodun",style=MaterialTheme.typography.titleLarge)
                        Text(m.recovery); Text("Bunu güvenli bir yerde sakla. Tekrar gösterilmez.")
                        Button(onClick={m.recovery=""}) { Text("Kaydettim") }
                    }
                }
                if(m.mode!="student") when(tab){0->SchoolPanel(m);1->Permissions(m);2->Settings(m)} else when(tab){
                    0 -> Home(m){tab=it}
                    1 -> Study(m)
                    2 -> Unit
                    3 -> Tournaments(m)
                    4 -> Progress(m){tab=1}
                    5 -> Settings(m)
                }
            }
        }
    }
    if(m.logged&&m.mode=="student") ForegroundCallMonitor(m,playTab&&!m.botMode){
        m.botMode=false;tab=2
    }
}
@Composable
internal fun Headline(title:String, desc:String) {
    Text(title,style=MaterialTheme.typography.headlineMedium)
    Text(desc,style=MaterialTheme.typography.bodyMedium)
}
@Composable
internal fun Info(title:String,desc:String) { OutlinedCard(Modifier.fillMaxWidth(),colors=CardDefaults.outlinedCardColors(containerColor=MaterialTheme.colorScheme.surface)) { Column(Modifier.padding(16.dp),verticalArrangement=Arrangement.spacedBy(4.dp)) { Text(title,style=MaterialTheme.typography.titleMedium); Text(desc,color=MaterialTheme.colorScheme.onSurfaceVariant) } } }
@Composable
private fun Login(m:KasifModel) {
    var handle by remember { mutableStateOf("") }; var pass by remember { mutableStateOf("") }
    var register by remember { mutableStateOf(false) }
    var mode by remember {mutableStateOf("student")}
    var consent by remember {mutableStateOf(false)}
    var role by remember {mutableStateOf("Oyuncu")}
    var code by remember {mutableStateOf("")}
    var nick by remember {mutableStateOf("")}
    var schoolName by remember {mutableStateOf("")}
    var admissionType by remember {mutableStateOf("personal")}
    Headline(if(register) "Hesap oluştur" else "Hoş geldin!", "Satranç yolculuğuna başla.")
    Row { listOf("student" to "Öğrenci","staff" to "Personel","parent" to "Veli").forEach{ (id,label)-> FilterChip(selected=mode==id,enabled=!m.busy,onClick={mode=id;admissionType=if(id=="student")"personal" else "join";role=if(id=="student")"Oyuncu" else if(id=="staff")"Öğretmen" else "Veli"},label={Text(label)}) } }
    if(register){
        if(mode=="staff") Row {FilterChip(selected=admissionType=="join",onClick={admissionType="join"},label={Text("Öğretmen daveti")});FilterChip(selected=admissionType=="create",onClick={admissionType="create"},label={Text("Okul kur")})}
        if(mode=="student") Row {FilterChip(selected=admissionType=="personal",onClick={admissionType="personal"},label={Text("Bireysel")});FilterChip(selected=admissionType=="join",onClick={admissionType="join"},label={Text("Okul daveti")})}
        if(admissionType!="personal") OutlinedTextField(nick,{nick=it},label={Text("Takma ad")})
        if(admissionType=="join") OutlinedTextField(code,{code=it},label={Text("Davet kodu")})
        if(admissionType=="create") OutlinedTextField(schoolName,{schoolName=it},label={Text("Okul adı")})
        Row(verticalAlignment=Alignment.CenterVertically){Checkbox(consent,{consent=it});Text("Yetişkin onayı var / yetkiliyim")}
    }
    OutlinedTextField(handle,{handle=it},label={Text("Kullanıcı adı")},singleLine=true,modifier=Modifier.fillMaxWidth())
    OutlinedTextField(pass,{pass=it},label={Text("Parola")},singleLine=true,visualTransformation=PasswordVisualTransformation(),modifier=Modifier.fillMaxWidth())
    if(register) Text("Kullanıcı adı 4–32 karakter, parola en az 12 karakter. Kişisel bilgilerini kullanıcı adına yazma. Güvenli kullanıcı adın maçlarda görünebilir.")
    Button(enabled=!m.busy&&handle.isNotBlank()&&pass.length>=12&&(!register||consent),onClick={
        m.action {
            val body=json("op" to if(register)"register" else "login","handle" to handle.trim(),"password" to pass,"expectedMode" to mode)
            if(register) body.put("admission",json("kind" to admissionType,"adultConfirmed" to consent,"name" to nick,"code" to code,"role" to role,"schoolName" to schoolName))
            val r=m.api.request("/api/auth",body)
            if(r.optString("mode")!=mode){m.api.request("/api/auth",json("op" to "logout"));m.api.forget();error("Hesap türü uyuşmuyor.")}
            m.mode=mode
            m.handle=handle.trim();m.recovery=r.optString("recovery");pass="";m.logged=true
        }
    },modifier=Modifier.fillMaxWidth().heightIn(min=52.dp)) { Text(if(register)"Hesap oluştur" else "Giriş yap") }
    TextButton(onClick={register=!register}) {Text(if(register)"Zaten hesabım var" else "Yeni öğrenci hesabı oluştur")}
    OutlinedButton(onClick={m.offline=true}){Text("Çevrimdışı dersler")}
    Text("Sunucu: ${BuildConfig.SERVER_ORIGIN}",style=MaterialTheme.typography.bodySmall)
}
@Composable
private fun Home(m:KasifModel,go:(Int)->Unit) {
    Surface(color=Green,shape=MaterialTheme.shapes.large,modifier=Modifier.fillMaxWidth()){
        Row(Modifier.padding(20.dp),verticalAlignment=Alignment.CenterVertically){
            Column(Modifier.weight(1f),verticalArrangement=Arrangement.spacedBy(8.dp)){
                Text("Merhaba, ${m.handle}!",color=Color.White,style=MaterialTheme.typography.headlineMedium)
                Text("Bugün yeni bir şey öğren.",color=Color(0xFFD3EAE0))
                Button(onClick={go(1)},colors=ButtonDefaults.buttonColors(containerColor=Color.White,contentColor=Green)){Text(if(m.currentStudy!=null)"Eğitime devam et" else "Eğitimim")}
            }
            Surface(color=Color(0xFFDAE8D6),shape=RoundedCornerShape(18.dp),modifier=Modifier.size(86.dp)){
                ClassicPiece('N',Modifier.padding(10.dp))
            }
        }
    }
    Text("Keşfet",style=MaterialTheme.typography.titleLarge)
    listOf(Triple("Eğitimim","Dersler, macera ve bulmacalar",1),Triple("Maç yap","Arkadaşlarınla veya bilgisayarla",2),Triple("Turnuvalar","Okul müsabakaları",3),Triple("Gelişimim","Çalışmaların ve ödevlerin",4)).forEach { (title,desc,i) ->
        OutlinedCard(onClick={go(i)},modifier=Modifier.fillMaxWidth(),colors=CardDefaults.outlinedCardColors(containerColor=MaterialTheme.colorScheme.surface)) {
            Row(Modifier.padding(16.dp),verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(12.dp)){
                Surface(color=MaterialTheme.colorScheme.primaryContainer,shape=RoundedCornerShape(12.dp),modifier=Modifier.size(46.dp)){
                    Box(contentAlignment=Alignment.Center){KasifIcon(i,Green)}
                }
                Column(Modifier.weight(1f)){Text(title,style=MaterialTheme.typography.titleMedium);Text(desc,color=MaterialTheme.colorScheme.onSurfaceVariant,style=MaterialTheme.typography.bodySmall)}
                Text("›",fontSize=28.sp,color=Green)
            }
        }
    }
}
@Composable
private fun Study(m:KasifModel) {
    var area by remember {mutableStateOf("")}
    if(area=="adventure"){Adventure(m){area=""};return}
    if(area=="specialist"){AdvancedAcademy{area=""};return}
    var catalog by remember {mutableStateOf<JSONObject?>(null)}
    var recommendations by remember {mutableStateOf<JSONObject?>(null)}
    val kind=m.studyKind
    val offset=m.studyOffset
    suspend fun refreshCatalog(k:String=m.studyKind,o:Int=m.studyOffset) {
        val page=m.api.study("catalog","kind" to k,"offset" to o)
        val rec=m.api.study("recommend")
        catalog=page;recommendations=rec;m.studyKind=k;m.studyOffset=o
    }
    fun fetch(k:String=kind,o:Int=offset) = m.action { refreshCatalog(k,o) }
    fun open(id:String,resume:Boolean=true)=m.action {
        val next=m.api.study("start","id" to id,"resume" to resume)
        m.studyKind=if(id.startsWith("film-"))"lesson" else "puzzle"
        val number=next.optInt("number")
        if(number>0)m.studyOffset=((number-1)/40)*40
        m.currentStudy=next
    }
    fun backToList()=m.action{
        m.currentStudy=null
        refreshCatalog()
    }
    LaunchedEffect(Unit){m.action{
        val job=m.assignment
        if(job!=null){m.currentStudy=m.api.study("startAssignment","school" to job.optString("school"),"assignment" to job.optString("id"));m.assignment=null}
        else if(m.currentStudy==null)refreshCatalog()
    }}
    val exercise=m.currentStudy
    if(exercise!=null) {
        val done=exercise.optBoolean("done")
        val lesson=exercise.optString("id").startsWith("film-")
        val assignment=exercise.optBoolean("assignment")
        TextButton(onClick={backToList()},enabled=!m.busy){Text("‹ Çalışmalarıma dön")}
        val number=exercise.optInt("number")
        if(number>0&&!assignment) Text((if(lesson)"Ders" else "Bulmaca")+" $number / "+exercise.optInt("count"),style=MaterialTheme.typography.labelLarge,color=Green)
        exercise.optString("topic").takeIf{it.isNotBlank()}?.let{Text(it,style=MaterialTheme.typography.bodySmall)}
        Headline(exercise.optString("title"),if(done)"Çalışmayı tamamladın." else exercise.optString("instruction"))
        if(done){
            val helped=exercise.optInt("mistakes")>0
            Info("✓ "+(if(lesson)"Ders tamamlandı!" else "Çalışma tamamlandı!"),if(helped)"Sonucun kaydedildi. İstersen daha sonra yardımsız tekrar et." else "Tebrikler, yardımsız tamamladın! Sonucun kaydedildi.")
            val next=exercise.optJSONObject("next")
            if(!assignment&&next!=null){
                Button(onClick={open(next.optString("id"),false)},enabled=!m.busy,modifier=Modifier.fillMaxWidth()){
                    Column(horizontalAlignment=Alignment.CenterHorizontally,modifier=Modifier.padding(vertical=4.dp)){
                        Text(if(lesson)"Sonraki derse geç →" else "Sonraki bulmacaya geç →")
                        Text(next.optString("title"),style=MaterialTheme.typography.bodySmall)
                    }
                }
            }
            if(!assignment) OutlinedButton(onClick={open(exercise.optString("id"),false)},enabled=!m.busy,modifier=Modifier.fillMaxWidth()){Text("Tekrar çalış")}
            OutlinedButton(onClick={backToList()},enabled=!m.busy,modifier=Modifier.fillMaxWidth()){Text(if(assignment)"Eğitimime dön" else if(next==null)"Çalışma listesine dön" else "Ders listesine dön")}
        }else{
            SpeakText(exercise.optString("instruction"))
            Text("Adım ${exercise.optInt("cursor")} / ${exercise.optInt("total")}  ·  Yardım / hata: ${exercise.optInt("mistakes")}")
            LinearProgressIndicator(progress={exercise.optInt("cursor").toFloat()/exercise.optInt("total",1).coerceAtLeast(1)},modifier=Modifier.fillMaxWidth())
        }
        Board(exercise.optString("fen"),exercise.optString("side")=="b",exercise.strings("legalMoves"),!m.busy&&!done) { move ->
            m.action { m.currentStudy=m.api.study("move","attempt" to exercise.optString("attempt"),"cursor" to exercise.optInt("cursor"),"move" to move) }
        }
        if(!done) {
            if(exercise.has("correct")&&!exercise.optBoolean("correct")) Text("Bir daha düşün. Başka bir hamle dene.",color=Green)
            if(exercise.has("hint")) Text("İpucu: ${exercise.optString("hint").take(2)} karesindeki taşı ${exercise.optString("hint").drop(2).take(2)} karesine götür.")
            OutlinedButton(enabled=!m.busy,onClick={m.action {
                m.currentStudy=m.api.study("hint","attempt" to exercise.optString("attempt"),"cursor" to exercise.optInt("cursor"))
            }}){Text("İpucu al")}
            TextButton(enabled=!m.busy,onClick={m.action {m.currentStudy=m.api.study("resume","attempt" to exercise.optString("attempt"))}}){Text("Pozisyonu yenile")}
        }
        return
    }
    Headline("Eğitimim","Temelden ileriye, adım adım öğren.")
    recommendations?.let { r ->
        val total=r.optInt("total")
        val completed=r.optInt("completed")
        Surface(color=MaterialTheme.colorScheme.primaryContainer,shape=MaterialTheme.shapes.large,modifier=Modifier.fillMaxWidth()){
            Column(Modifier.padding(16.dp),verticalArrangement=Arrangement.spacedBy(8.dp)){
                Text("Ders ilerlemen",style=MaterialTheme.typography.titleMedium)
                Text("$completed / $total ders tamamlandı",style=MaterialTheme.typography.titleLarge)
                LinearProgressIndicator(progress={completed.toFloat()/total.coerceAtLeast(1)},modifier=Modifier.fillMaxWidth())
                Text("${r.optInt("mastered")} ders yardımsız tamamlandı",style=MaterialTheme.typography.bodySmall)
                val next=r.objects("items").firstOrNull{it.optString("reason") in listOf("Sıradaki ders","Kaldığın ders")}
                if(next!=null){
                    Text(next.optString("title"),style=MaterialTheme.typography.titleMedium)
                    Button(onClick={open(next.optString("id"))},enabled=!m.busy,modifier=Modifier.fillMaxWidth()){Text(if(next.optBoolean("inProgress"))"Kaldığın yerden devam et" else if(completed==0)"İlk derse başla" else "Sıradaki derse geç")}
                }else if(total>0&&completed==total) Text("Tüm dersleri tamamladın!")
            }
        }
        r.objects("items").filter{it.optString("reason") !in listOf("Sıradaki ders","Kaldığın ders")}.forEach{item->
            OutlinedCard(onClick={open(item.optString("id"))},enabled=!m.busy,modifier=Modifier.fillMaxWidth()){
                Column(Modifier.padding(12.dp)){Text(item.optString("reason"),style=MaterialTheme.typography.labelLarge,color=Green);Text(item.optString("title"))}
            }
        }
    }
    Row(horizontalArrangement=Arrangement.spacedBy(8.dp)){
        OutlinedButton(onClick={area="adventure"},modifier=Modifier.weight(1f)){Text("Satranç macerası")}
        OutlinedButton(onClick={area="specialist"},modifier=Modifier.weight(1f)){Text("Uzmanlık eğitimi")}
    }
    Text("Ders kütüphanesi",style=MaterialTheme.typography.titleLarge)
    Row(horizontalArrangement=Arrangement.spacedBy(8.dp)){
        listOf("lesson" to "Dersler","puzzle" to "Bulmacalar").forEach { (id,label) ->
            FilterChip(selected=kind==id,onClick={if(!m.busy&&kind!=id)fetch(id,0)},label={Text(label)})
        }
    }
    val total=catalog?.optInt("total")?:0
    if(catalog!=null)Text("${catalog?.optInt("completed")} / $total tamamlandı · ${offset+1}–${minOf(offset+40,total)}",style=MaterialTheme.typography.bodySmall)
    var previousTopic=""
    catalog?.objects("items")?.forEach { item ->
        val topic=item.optString("topic")
        if(topic.isNotBlank()&&topic!=previousTopic){Text(topic,style=MaterialTheme.typography.titleSmall);previousTopic=topic}
        val completed=item.optBoolean("completed")
        val mastered=item.optBoolean("mastered")
        val inProgress=item.optBoolean("inProgress")
        val status=when{inProgress&&completed->"Tekrar sürüyor";inProgress->"Devam ediyor";mastered->"✓ Yardımsız tamamlandı";completed->"✓ Tamamlandı · Tekrar önerilir";else->"Henüz başlanmadı"}
        OutlinedCard(onClick={open(item.optString("id"))},enabled=!m.busy,modifier=Modifier.fillMaxWidth()) {
            Row(Modifier.padding(14.dp).fillMaxWidth(),verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(12.dp)) {
                Surface(shape=MaterialTheme.shapes.medium,color=if(completed)MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surfaceVariant,modifier=Modifier.size(40.dp)){
                    Box(contentAlignment=Alignment.Center){Text(if(completed)"✓" else if(inProgress)"▶" else item.optInt("number").takeIf{it>0}?.toString()?:"○",color=Green)}
                }
                Column(Modifier.weight(1f)){Text(item.optString("title"),style=MaterialTheme.typography.titleMedium);Text(status,style=MaterialTheme.typography.bodySmall,color=MaterialTheme.colorScheme.onSurfaceVariant)}
                Text("›",color=Green,fontSize=24.sp)
            }
        }
    }
    Row(horizontalArrangement=Arrangement.spacedBy(8.dp)) {
        OutlinedButton(enabled=offset>0&&!m.busy,onClick={fetch(kind,(offset-40).coerceAtLeast(0))}){Text("Önceki")}
        OutlinedButton(enabled=offset+40<total&&!m.busy,onClick={fetch(kind,offset+40)}){Text("Sonraki")}
        TextButton(enabled=!m.busy,onClick={fetch()}){Text("Yenile")}
    }
}
@Composable
internal fun Board(fen:String,black:Boolean,legal:List<String>,enabled:Boolean,
    maxSize:Dp=520.dp,showContrast:Boolean=true,highContrast:Boolean=false,recent:Set<String> = emptySet(),onMove:(String)->Unit) {
    val pieces=remember(fen){runCatching{ChessModel.squares(fen)}.getOrDefault(emptyMap())}
    val squares=remember(black){ChessModel.coordinates(black)}
    val labels=remember(black){List(64){ChessModel.edgeLabels(it,black)}}
    var selected by remember(fen){mutableStateOf("")}
    var promotion by remember(fen){mutableStateOf<List<String>>(emptyList())}
    var contrast by rememberSaveable {mutableStateOf(false)}
    val useContrast=if(showContrast)contrast else highContrast
    if(showContrast) Row(verticalAlignment=Alignment.CenterVertically){Checkbox(contrast,{contrast=it});Text("Yüksek kontrast")}
    val config=LocalConfiguration.current
    val limit=if(showContrast&&config.orientation==android.content.res.Configuration.ORIENTATION_LANDSCAPE)
        minOf(maxSize,(config.screenHeightDp-96).coerceAtLeast(80).dp) else maxSize
    BoxWithConstraints(Modifier.widthIn(max=limit).fillMaxWidth()) {
    val coordinateSize=(maxWidth.value/8f*.19f).coerceIn(6f,12f).sp
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(6.dp)).background(Color(0xFF416B58)).padding(2.dp)) {
        squares.chunked(8).forEachIndexed { rank,row ->
            Row(Modifier.fillMaxWidth()) {
                row.forEachIndexed { file,sq ->
                    val light=(sq[0]-'a'+sq[1].digitToInt())%2==0
                    val p=pieces[sq];val target=selected.isNotEmpty()&&legal.any{it.startsWith(selected+sq)}
                    Box(Modifier.weight(1f).aspectRatio(1f)
                        .background(if(sq==selected) Color(0xFFF5CA67) else if(target) Color(0xFFD5C16D) else if(useContrast&&light)Color.White else if(useContrast)Color(0xFF8B8B8B) else if(light)Color(0xFFEDF2D4) else Color(0xFF80A98E))
                        .then(if(sq==selected||sq in recent)Modifier.border(2.dp,if(useContrast)Color(0xFF1643BE) else Color(0xFFBD972C)) else Modifier)
                        .semantics { contentDescription=ChessModel.label(sq,p) }
                        .clickable(enabled=enabled&&legal.isNotEmpty()) {
                            val options=legal.filter{it.startsWith(selected+sq)&&selected.length==2}
                            when {
                                options.size>1 -> promotion=options
                                options.size==1 -> {selected="";onMove(options.single())}
                                legal.any{it.startsWith(sq)} -> selected=sq
                                else -> selected=""
                            }
                        },contentAlignment=Alignment.Center) {
                        if(p!=null) ClassicPiece(p,Modifier.fillMaxSize(.90f))
                        if(target&&p==null)Box(Modifier.fillMaxSize(.24f).clip(androidx.compose.foundation.shape.CircleShape).background(Green.copy(alpha=.55f)))
                        val (rankLabel,fileLabel)=labels[rank*8+file]
                        val edgeColor=if(light||useContrast)Dark else Color(0xFFF7FBEF)
                        rankLabel?.let{Text(it,fontSize=coordinateSize,lineHeight=coordinateSize,fontWeight=FontWeight.SemiBold,modifier=Modifier.align(Alignment.TopStart).padding(2.dp).clearAndSetSemantics{},color=edgeColor)}
                        fileLabel?.let{Text(it,fontSize=coordinateSize,lineHeight=coordinateSize,fontWeight=FontWeight.SemiBold,modifier=Modifier.align(Alignment.BottomEnd).padding(2.dp).clearAndSetSemantics{},color=edgeColor)}
                    }
                }
            }
        }
    }
    }
    if(promotion.isNotEmpty()) AlertDialog(onDismissRequest={promotion=emptyList()},title={Text("Terfi taşı seç")},text={
        Column { promotion.forEach { u -> TextButton(onClick={promotion=emptyList();selected="";onMove(u)}){Text(ChessModel.name(u.last()).replaceFirstChar{it.uppercase()})} } }
    },confirmButton={},dismissButton={TextButton(onClick={promotion=emptyList()}){Text("Vazgeç")}})
}
@Composable
private fun Progress(m:KasifModel,onStudy:()->Unit) {
    var data by remember {mutableStateOf<JSONObject?>(null)}
    var assignments by remember {mutableStateOf<JSONObject?>(null)}
    fun refresh()=m.action{
        data=m.api.request("/api/pro/report",json("scope" to "personal")).optJSONObject("summary")
        assignments=m.api.request("/api/student/assignments")
    }
    LaunchedEffect(Unit){refresh()}
    Headline("Gelişimim","Kişisel eğitim kayıtların")
    data?.let {
        Info("Tamamlanan çalışmalar",it.optInt("attempts").toString())
        Info("Doğru çalışmalar",it.optInt("correct").toString())
        Info("Başarı oranı",if(it.isNull("accuracy"))"Henüz çalışma yok" else "%${it.optInt("accuracy")}")
        Info("Son 7 gün",it.optInt("weekly").toString()+" çalışma")
    }
    Text("Okul ödevlerim",style=MaterialTheme.typography.titleLarge)
    assignments?.let {
        if(it.objects("assignments").isEmpty()) Text("Henüz ödev yok.")
        it.objects("assignments").forEach { a -> Info(a.optString("title"),a.optString("schoolName")+" · "+a.optString("due")+" · "+if(a.optBoolean("completed"))"Tamamlandı" else "Bekliyor")
            if(!a.optBoolean("completed")) Button(onClick={m.assignment=a;onStudy()}){Text("Ödevi çöz")}
        }
    }
    OutlinedButton(onClick={refresh()},enabled=!m.busy){Text("Yenile")}
}
@Composable
private fun Settings(m:KasifModel) {
    Headline("Ayarlar","Hesabın ve bağlantın")
    Info("Hesap",m.handle)
    if(m.mode=="student") { StudentJoin(m); ReminderSettings() }
    Permissions(m)
    Info("Sunucu",BuildConfig.SERVER_ORIGIN)
    Info("Android uygulaması","Native önizleme 0.3.3 · Kotlin / Jetpack Compose")
    Button(onClick={m.signOut()},enabled=!m.busy){Text("Çıkış yap")}
}
@Composable
private fun Play(m:KasifModel,leave:()->Unit) {
    val lobby=m.onlineLobby
    var code by rememberSaveable {mutableStateOf("")}
    var notice by remember {mutableStateOf("")}
    val connection=m.onlineConnection
    suspend fun refresh(){m.refreshOnline()}
    fun send(op:String,vararg args:Pair<String,Any?>) = m.action {
        m.api.play(op,*args);notice="İşlem tamamlandı.";refresh()
    }
    if(m.botMode){
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(12.dp),verticalArrangement=Arrangement.spacedBy(8.dp)){BotGame(m){m.botMode=false}}
        return
    }
    val g=m.liveGame
    if(g!=null){
        key(g.optString("id")){
            LiveMatchScreen(m,g,connection,leave,
                backToLobby={m.liveGame=null;m.action{refresh()}},
                refresh={refresh()},
                send={op->send(op,"game" to g.optString("id"))},
                move={u->m.action {
                    val next=m.api.play("move","game" to g.optString("id"),"ply" to g.strings("moves").size,"from" to u.take(2),"to" to u.substring(2,4),"promotion" to (u.getOrNull(4)?.toString()?:"q")).optJSONObject("game")
                    if(next!=null)m.liveGame=next
                }})
        }
        return
    }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),verticalArrangement=Arrangement.spacedBy(12.dp)){
    KasifBrand()
    if(connection.isNotBlank()) Text(connection,color=MaterialTheme.colorScheme.error)
    if(m.error.isNotBlank())Text(m.error,color=MaterialTheme.colorScheme.error)
    Headline("Maç yap","Onaylı arkadaşlarınla dostluk maçı oyna.")
    Button(onClick={m.botMode=true},enabled=!m.busy){Text("Bilgisayara karşı oyna")}
    if(notice.isNotBlank())Text(notice,color=Green)
    lobby?.optJSONObject("me")?.let {
        Info("Arkadaş kodun",it.optString("code"))
        if(it.optJSONObject("effective")?.optBoolean("enabled")==false)Info("Oyun izni kapalı","Yetkili yetişkinin oyun tercihlerini kontrol et.")
    }
    OutlinedTextField(code,{code=it},modifier=Modifier.fillMaxWidth(),label={Text("Arkadaşının kodu")},singleLine=true)
    Button(enabled=!m.busy&&code.trim().length==32,onClick={send("friendRequest","code" to code.trim())}){Text("Arkadaşlık isteği gönder")}
    Text("Arkadaşlar",style=MaterialTheme.typography.titleLarge)
    lobby?.objects("friends")?.forEach { f ->
        Card(Modifier.fillMaxWidth()) { Column(Modifier.padding(12.dp)) {
            Text(f.optString("alias"),style=MaterialTheme.typography.titleMedium)
            when(f.optString("status")){
                "received" -> Button(enabled=!m.busy,onClick={send("friendAccept","person" to f.optString("id"))}){Text("Kabul et")}
                "sent" -> Text("İstek gönderildi.")
                "friend" -> Button(enabled=!m.busy&&f.optBoolean("mayPlay"),onClick={send("challenge","person" to f.optString("id"),"control" to "free")}){Text("Maç daveti gönder")}
            }
            TextButton(enabled=!m.busy,onClick={send("block","person" to f.optString("id"))}){Text("Engelle")}
            TextButton(enabled=!m.busy,onClick={send("friendRemove","person" to f.optString("id"))}){Text("Arkadaşlıktan çıkar / isteği sil")}
        } }
    }
    Text("Maç davetleri",style=MaterialTheme.typography.titleLarge)
    lobby?.objects("invites")?.forEach { invite ->
        Info(invite.optJSONObject("person")?.optString("alias")?:"Arkadaş",if(invite.optBoolean("incoming"))"Gelen maç daveti" else "Yanıt bekleniyor")
        Row {
            if(invite.optBoolean("incoming"))Button(enabled=!m.busy,onClick={send("accept","id" to invite.optString("id"))}){Text("Maça başla")}
            TextButton(enabled=!m.busy,onClick={send("decline","id" to invite.optString("id"))}){Text("İptal et")}
        }
    }
    OutlinedButton(enabled=!m.busy,onClick={m.action{refresh()}}){Text("Yenile")}
}
}
