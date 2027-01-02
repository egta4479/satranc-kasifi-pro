package org.satranckasifi.nativeapp

import android.os.Bundle
import android.content.Intent
import android.content.Context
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

internal val Green = Color(0xFF236B59)
private val Cream = KasifPaper
private val Dark = KasifInk
private val colors = lightColorScheme(primary=Green,onPrimary=Color.White,primaryContainer=KasifMint,onPrimaryContainer=KasifForest,
    secondary=Color(0xFF476D65),onSecondary=Color.White,secondaryContainer=Color(0xFFE4F0E8),onSecondaryContainer=KasifInk,
    tertiary=Color(0xFF845B20),tertiaryContainer=Color(0xFFF8E9CD),onTertiaryContainer=Color(0xFF51380D),
    background=Cream,surface=Color.White,onBackground=KasifInk,onSurface=KasifInk,
    surfaceVariant=Color(0xFFEDF2EE),onSurfaceVariant=KasifMuted,outline=Color(0xFF819791),outlineVariant=KasifLine,
    surfaceContainer=Color(0xFFF0F4F0),surfaceContainerLow=Color(0xFFF7F9F6),surfaceContainerHighest=Color(0xFFE7EEEA),
    error=Color(0xFFB33332))
private val kasifTypography=Typography(
    displaySmall=androidx.compose.ui.text.TextStyle(fontWeight=FontWeight.Bold,fontSize=34.sp,lineHeight=40.sp,letterSpacing=(-.7).sp),
    headlineMedium=androidx.compose.ui.text.TextStyle(fontWeight=FontWeight.Bold,fontSize=29.sp,lineHeight=35.sp,letterSpacing=(-.5).sp),
    headlineSmall=androidx.compose.ui.text.TextStyle(fontWeight=FontWeight.Bold,fontSize=24.sp,lineHeight=30.sp,letterSpacing=(-.3).sp),
    titleLarge=androidx.compose.ui.text.TextStyle(fontWeight=FontWeight.Bold,fontSize=20.sp,lineHeight=26.sp),
    titleMedium=androidx.compose.ui.text.TextStyle(fontWeight=FontWeight.SemiBold,fontSize=16.sp,lineHeight=22.sp),
    titleSmall=androidx.compose.ui.text.TextStyle(fontWeight=FontWeight.SemiBold,fontSize=14.sp,lineHeight=19.sp),
    bodyLarge=androidx.compose.ui.text.TextStyle(fontSize=16.sp,lineHeight=23.sp),
    bodyMedium=androidx.compose.ui.text.TextStyle(fontSize=15.sp,lineHeight=22.sp),
    bodySmall=androidx.compose.ui.text.TextStyle(fontSize=13.sp,lineHeight=19.sp),
    labelLarge=androidx.compose.ui.text.TextStyle(fontWeight=FontWeight.SemiBold,fontSize=14.sp,lineHeight=19.sp),
    labelMedium=androidx.compose.ui.text.TextStyle(fontWeight=FontWeight.Medium,fontSize=12.sp,lineHeight=16.sp),
    labelSmall=androidx.compose.ui.text.TextStyle(fontWeight=FontWeight.Medium,fontSize=11.sp,lineHeight=14.sp))
internal object NativeRuntime{
    private var instance:KasifModel?=null
    @Synchronized fun model(context:Context):KasifModel=instance?:KasifModel(context.applicationContext).also{instance=it}
}
class KasifModel(private val context:Context) : ViewModel() {
    val api = Api(BuildConfig.SERVER_ORIGIN,context)
    internal val calls=CallContinuity(context,api)
    var restoring by mutableStateOf(api.hasSession())
        private set
    fun restoreSession(){
        if(!api.hasSession()){restoring=false;return}
        viewModelScope.launch{
            restoring=true;error=""
            try{
                val response=api.request("/api/session")
                val role=response.optString("mode")
                if(response.optBoolean("logged")&&role in listOf("student","staff","parent")){
                    mode=role;handle=response.optString("handle");logged=true
                }else api.forget()
            }catch(e:CancellationException){throw e}
            catch(e:Exception){error="Oturum doğrulanamadı. Bağlantını kontrol edip yeniden dene."}
            finally{restoring=false}
        }
    }

    internal var messageCursor=MessageCursor()
        private set
    var backgroundAlerts by mutableStateOf(context.getSharedPreferences("call-alerts",Context.MODE_PRIVATE).getBoolean("background",true))
        private set
    fun changeBackgroundAlerts(enabled:Boolean){
        backgroundAlerts=enabled
        context.getSharedPreferences("call-alerts",Context.MODE_PRIVATE).edit().putBoolean("background",enabled).apply()
        if(!enabled)MatchCallWatch.stop(context,api)
    }
    var logged by mutableStateOf(false)
    var pieceTheme by mutableStateOf(CLASSIC_THEME)
    var mode by mutableStateOf("student")
    var assignment by mutableStateOf<JSONObject?>(null)
    var offline by mutableStateOf(false)
    var handle by mutableStateOf("")
    var recovery by mutableStateOf("")
    var liveGame by mutableStateOf<JSONObject?>(null)
    var onlineLobby by mutableStateOf<JSONObject?>(null)
    var onlineConnection by mutableStateOf("")
    var botMode by mutableStateOf(false)
    var historyGame by mutableStateOf<JSONObject?>(null)
    var fullAcademy by mutableStateOf(false)
    var notificationOpen by mutableIntStateOf(0)
    var notificationGameId by mutableStateOf("")
    var requestedCallId by mutableStateOf<String?>(null)
    var handledCallId by mutableStateOf<String?>(null)
    var currentStudy by mutableStateOf<JSONObject?>(null)
    var studyKind by mutableStateOf("lesson")
    var studyOffset by mutableIntStateOf(0)
    private var onlineSequence=0L
    fun activeGames():List<JSONObject> = onlineLobby?.let{it.activeGames()}.orEmpty()
    fun selectGame(id:String):Boolean{
        val game=activeGames().firstOrNull{it.optString("id")==id}?:return false
        onlineSequence++;liveGame=game;botMode=false;historyGame=null;return true
    }
    fun resetOnline(){
        calls.abort();MatchCallWatch.stop(context,api);messageCursor=MessageCursor();onlineSequence++;liveGame=null;onlineLobby=null;onlineConnection="";botMode=false;historyGame=null;fullAcademy=false
        requestedCallId=null;handledCallId=null;currentStudy=null;studyKind="lesson";studyOffset=0
    }
    suspend fun refreshOnline(poll:Boolean=false,preferLobby:Boolean=false){
        if(!logged||mode!="student")return
        val sequence=++onlineSequence
        val epoch=actionEpoch
        val id=liveGame?.optString("id")
        val data=api.play("lobby")
        val games=data.activeGames()
        // Keep the selected board fixed; a new invitation must not replace it.
        val next=if(id.isNullOrBlank())null else {games.firstOrNull{it.optString("id")==id}
            ?:api.play("game","game" to id).optJSONObject("game")}
        if(!logged||sequence!=onlineSequence||epoch!=actionEpoch||(poll&&busy))return
        onlineLobby=data
        if(id!=null&&liveGame?.optString("id")==id&&next!=null&&next.strings("moves").size>=(liveGame?.strings("moves")?.size?:0))liveGame=next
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
    init { if(api.hasSession())restoreSession() }
    fun signOut() = action {
        try{calls.hangUpBeforeLogout();api.request("/api/auth",json("op" to "logout"))}
        finally{api.forget(); logged=false; resetOnline(); recovery=""; handle="";assignment=null;mode="student"}
    }
}
class MainActivity : ComponentActivity() {
    private lateinit var model:KasifModel
    private fun handleNotification(intent:Intent?){
        if(intent?.action==MatchCallWatch.OPEN_MATCH){model.notificationGameId=intent.getStringExtra("gameId").orEmpty();model.notificationOpen++}
    }
    override fun onResume(){super.onResume();MatchCallWatch.foreground=true}
    override fun onPause(){MatchCallWatch.foreground=false;super.onPause()}
    override fun onNewIntent(intent:Intent){super.onNewIntent(intent);setIntent(intent);handleNotification(intent)}
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        model=NativeRuntime.model(applicationContext)
        handleNotification(intent)
        setContent { MaterialTheme(colorScheme=colors,typography=kasifTypography,shapes=Shapes(extraSmall=RoundedCornerShape(8.dp),small=RoundedCornerShape(12.dp),medium=RoundedCornerShape(16.dp),large=RoundedCornerShape(20.dp),extraLarge=RoundedCornerShape(28.dp))) { KasifApp(model) } }
    }
}
private val tabs=listOf("Ana Sayfa","Eğitimim","Maç Yap","Turnuvalar","Gelişimim","Ayarlar")
@Composable
fun KasifApp(m: KasifModel) {
    CompositionLocalProvider(LocalPieceTheme provides if(m.logged)m.pieceTheme else CLASSIC_THEME){ KasifAppContent(m) }
}
@Composable
private fun KasifAppContent(m:KasifModel){
    var tab by rememberSaveable(m.logged) { mutableIntStateOf(0) }
    LaunchedEffect(m.notificationOpen,m.logged){
        if(m.notificationOpen>0&&m.logged&&m.mode=="student"){
            m.botMode=false;m.historyGame=null;m.fullAcademy=false;tab=2
            try{m.refreshOnline(preferLobby=true);if(m.notificationGameId.isNotBlank())m.selectGame(m.notificationGameId)}catch(e:CancellationException){throw e}catch(e:Exception){m.onlineFailure(e)}
        }
    }
    val playTab=m.logged&&m.mode=="student"&&tab==2
    val inMatch=playTab&&(m.liveGame!=null||m.historyGame!=null)&&!m.botMode
    val academyVisible=m.logged&&m.mode=="student"&&tab==1&&m.fullAcademy
    // Refresh the shared account preference when switching areas, including after
    // returning from the embedded web academy. Never replace a newer local selection.
    LaunchedEffect(m.logged,m.handle,tab,academyVisible){
        if(m.logged&&!academyVisible){
            val before=m.pieceTheme
            try{
                val response=m.api.request("/api/piece-theme")
                if(response.optBoolean("logged")&&m.pieceTheme==before)m.pieceTheme=response.optString("theme",CLASSIC_THEME)
            }catch(e:CancellationException){throw e}catch(_:Exception){/* keep the last known theme */}
        }
    }
    val menu=if(m.mode=="student")tabs else listOf("Okullarım","İzinler","Ayarlar")
    val academySession=remember(m.logged,m.handle){AcademySession()}
    DisposableEffect(academySession){onDispose{academySession.close()}}
    LaunchedEffect(m.fullAcademy){if(!m.fullAcademy){delay(1000);academySession.close()}}
    val scroll=rememberScrollState()
    LaunchedEffect(tab,m.currentStudy?.optString("attempt"),m.currentStudy?.optBoolean("done")){scroll.scrollTo(0)}
    Scaffold(containerColor=Cream, bottomBar={
        if(m.logged&&!inMatch) KasifNavigation(menu,tab){tab=it;m.error="";if(it!=2)m.botMode=false}
    }) { insets ->
        if(academyVisible){
            Column(Modifier.fillMaxSize().padding(insets)){
                TextButton(onClick={m.fullAcademy=false}){Text("‹ Eğitimime dön")}
                FullAcademy(m,academySession,Modifier.weight(1f).fillMaxWidth()){destination->m.fullAcademy=false;tab=destination}
            }
        }else if(playTab){
            Box(Modifier.fillMaxSize().padding(insets)){Play(m){m.botMode=false;tab=0}}
        }else Box(Modifier.fillMaxSize().padding(insets),contentAlignment=Alignment.TopCenter){
            Column(Modifier.widthIn(max=840.dp).fillMaxWidth().fillMaxHeight().verticalScroll(scroll).padding(horizontal=18.dp,vertical=12.dp),
            verticalArrangement=Arrangement.spacedBy(14.dp)) {
            KasifBrand()
            Box(Modifier.fillMaxWidth().height(4.dp)){if(m.busy) LinearProgressIndicator(Modifier.fillMaxWidth())}
            if(m.error.isNotBlank()) Text(m.error,color=MaterialTheme.colorScheme.error,style=MaterialTheme.typography.bodyMedium)
            if(!m.logged) { if(m.restoring)Text("Oturum açılıyor…") else if(m.offline) OfflineStudy {m.offline=false} else {if(m.api.hasSession())Button(onClick={m.restoreSession()}){Text("Oturumu yeniden doğrula")};Login(m)} } else {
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
    }
    if(m.logged&&m.mode=="student"&&m.calls.gameId.isNotBlank()&&(!inMatch||m.liveGame?.optString("id")!=m.calls.gameId)){
        androidx.compose.ui.window.Popup(alignment=Alignment.TopCenter){
            Surface(color=KasifMint,shape=MaterialTheme.shapes.medium){
                Row{TextButton(onClick={m.selectGame(m.calls.gameId);m.notificationGameId=m.calls.gameId;m.notificationOpen++}){Text("Görüşmeye dön")};TextButton(onClick={m.calls.hangUp()}){Text("Bitir")}}
            }
        }
    }
    if(m.logged&&m.mode=="student") ForegroundCallMonitor(m,playTab&&!m.botMode){
        m.botMode=false;m.historyGame=null;tab=2
    }
}
@Composable
internal fun Headline(title:String, desc:String) {
    Column(verticalArrangement=Arrangement.spacedBy(5.dp)){
        Text(title,style=MaterialTheme.typography.headlineMedium)
        if(desc.isNotBlank())Text(desc,style=MaterialTheme.typography.bodyMedium,color=MaterialTheme.colorScheme.onSurfaceVariant)
    }
}
@Composable
internal fun Info(title:String,desc:String) { OutlinedCard(Modifier.fillMaxWidth(),colors=CardDefaults.outlinedCardColors(containerColor=MaterialTheme.colorScheme.surface)) { Column(Modifier.padding(16.dp),verticalArrangement=Arrangement.spacedBy(4.dp)) { Text(title,style=MaterialTheme.typography.titleMedium); Text(desc,color=MaterialTheme.colorScheme.onSurfaceVariant) } } }
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun Login(m:KasifModel) {
    var handle by remember { mutableStateOf("") }; var pass by remember { mutableStateOf("") }
    var register by remember { mutableStateOf(false) }; var showPassword by remember { mutableStateOf(false) }
    var mode by remember {mutableStateOf("student")}
    var consent by remember {mutableStateOf(false)}
    var role by remember {mutableStateOf("Oyuncu")}
    var code by remember {mutableStateOf("")}
    var nick by remember {mutableStateOf("")}
    var schoolName by remember {mutableStateOf("")}
    var admissionType by remember {mutableStateOf("personal")}
    var email by remember {mutableStateOf("")}
    var emailCode by remember {mutableStateOf("")}
    var verification by remember {mutableStateOf("")}
    var captchaToken by remember {mutableStateOf("")}
    var captchaRevision by remember {mutableIntStateOf(0)}
    var captchaRequired by remember {mutableStateOf(false)}
    var authSettings by remember {mutableStateOf<JSONObject?>(null)}
    fun renewCaptcha(){captchaToken="";captchaRevision++}
    fun resetVerification(){verification="";emailCode="";renewCaptcha()}
    LaunchedEffect(Unit){authSettings=runCatching{m.api.request("/api/auth/settings")}.getOrNull()}
    LaunchedEffect(register,mode,admissionType){resetVerification();captchaRequired=false}

    Box(Modifier.fillMaxWidth().clip(MaterialTheme.shapes.extraLarge).background(KasifForest)){
        Row(Modifier.padding(20.dp),verticalAlignment=Alignment.CenterVertically){
            Column(Modifier.weight(1f),verticalArrangement=Arrangement.spacedBy(6.dp)){
                Text(if(register)"Satrançla tanış" else "Hoş geldin!",style=MaterialTheme.typography.headlineMedium,color=Color.White)
                Text("Öğren, oyna ve geliş.",color=Color(0xFFDDECE6),style=MaterialTheme.typography.bodyMedium)
            }
            if(androidx.compose.ui.platform.LocalDensity.current.fontScale<=1.3f)KnightArtwork(Modifier.size(92.dp))
        }
    }
    KasifPanel{
    SectionTitle(if(register)"Hesap oluştur" else "Hesabına giriş yap")
    FlowRow(horizontalArrangement=Arrangement.spacedBy(6.dp)) { listOf("student" to "Öğrenci","staff" to "Personel","parent" to "Veli").forEach{ (id,label)-> FilterChip(selected=mode==id,enabled=!m.busy,onClick={mode=id;admissionType=if(id=="student")"personal" else "join";role=if(id=="student")"Oyuncu" else if(id=="staff")"Öğretmen" else "Veli"},label={Text(label)}) } }
    if(register){
        if(mode=="staff") FlowRow(horizontalArrangement=Arrangement.spacedBy(6.dp)) {FilterChip(selected=admissionType=="join",onClick={admissionType="join"},label={Text("Öğretmen daveti")});FilterChip(selected=admissionType=="create",onClick={admissionType="create"},label={Text("Okul kur")})}
        if(mode=="student") FlowRow(horizontalArrangement=Arrangement.spacedBy(6.dp)) {FilterChip(selected=admissionType=="personal",onClick={admissionType="personal"},label={Text("Bireysel")});FilterChip(selected=admissionType=="join",onClick={admissionType="join"},label={Text("Okul daveti")})}
        if(admissionType!="personal") OutlinedTextField(nick,{nick=it},label={Text("Takma ad")},modifier=Modifier.fillMaxWidth())
        if(admissionType=="join") OutlinedTextField(code,{code=it},label={Text("Davet kodu")},modifier=Modifier.fillMaxWidth())
        if(admissionType=="create") OutlinedTextField(schoolName,{schoolName=it},label={Text("Okul adı")},modifier=Modifier.fillMaxWidth())
        Row(verticalAlignment=Alignment.CenterVertically){Checkbox(consent,{consent=it});Text("Yetişkin onayı var / yetkiliyim")}
    }
    OutlinedTextField(handle,{handle=it;if(verification.isNotBlank())resetVerification()},label={Text("Kullanıcı adı")},singleLine=true,modifier=Modifier.fillMaxWidth())
    OutlinedTextField(pass,{pass=it},label={Text("Parola")},singleLine=true,visualTransformation=if(showPassword)androidx.compose.ui.text.input.VisualTransformation.None else PasswordVisualTransformation(),trailingIcon={TextButton(onClick={showPassword=!showPassword}){Text(if(showPassword)"Gizle" else "Göster")}},modifier=Modifier.fillMaxWidth())
    if(register) Text("Kullanıcı adı 4–32 karakter, parola en az 12 karakter. Kişisel bilgilerini kullanıcı adına yazma. Güvenli kullanıcı adın maçlarda görünebilir.")
    if(register){
        OutlinedTextField(email,{email=it;if(verification.isNotBlank())resetVerification()},label={Text("E-posta adresi")},singleLine=true,modifier=Modifier.fillMaxWidth(),keyboardOptions=androidx.compose.foundation.text.KeyboardOptions(keyboardType=androidx.compose.ui.text.input.KeyboardType.Email))
        Text("Veli e-postası kullanılabilir. Adres diğer oyunculara gösterilmez.",style=MaterialTheme.typography.bodySmall)
        if(verification.isBlank()){
            key(captchaRevision){AuthCaptcha(authSettings?.optString("captchaUrl").orEmpty(),"register"){captchaToken=it}}
            TextButton(onClick={renewCaptcha()},enabled=!m.busy){Text("Doğrulamayı yenile")}
            OutlinedButton(enabled=!m.busy&&captchaToken.isNotBlank()&&email.isNotBlank()&&handle.trim().matches(Regex("[A-Za-z0-9._-]{4,32}"))&&authSettings?.optBoolean("registrationAvailable")==true,onClick={
                m.action{
                    try{
                        val r=m.api.request("/api/auth",json("op" to "registerStart","handle" to handle.trim(),"email" to email.trim(),"captchaToken" to captchaToken))
                        verification=r.getString("verificationId")
                    }finally{renewCaptcha()}
                }
            },modifier=Modifier.fillMaxWidth()){Text("E-posta doğrulama kodu gönder")}
        }else{
            Text("Kod gönderildi. E-postanı ve spam klasörünü kontrol et. Kod 10 dakika geçerli.",style=MaterialTheme.typography.bodySmall)
            OutlinedTextField(emailCode,{emailCode=it.filter(Char::isDigit).take(6)},label={Text("6 haneli doğrulama kodu")},singleLine=true,modifier=Modifier.fillMaxWidth(),keyboardOptions=androidx.compose.foundation.text.KeyboardOptions(keyboardType=androidx.compose.ui.text.input.KeyboardType.Number))
            TextButton(onClick={resetVerification()},enabled=!m.busy){Text("Yeni kod iste")}
        }
        if(authSettings!=null&&authSettings?.optBoolean("registrationAvailable")!=true)Text("Kayıt hizmeti hazır değil. Yöneticinle iletişime geç.")
    }
    if(!register&&captchaRequired){
        Text("Güvenliğin için doğrulamayı tamamla.")
        key(captchaRevision){AuthCaptcha(authSettings?.optString("captchaUrl").orEmpty(),"login"){captchaToken=it}}
        TextButton(onClick={renewCaptcha()},enabled=!m.busy){Text("Doğrulamayı yenile")}
    }
    Button(enabled=!m.busy&&handle.isNotBlank()&&pass.length>=(if(register)12 else 1)&&(!register||(consent&&verification.isNotBlank()&&emailCode.length==6))&&(register||!captchaRequired||captchaToken.isNotBlank()),onClick={

        m.action {
            val body=json("op" to if(register)"register" else "login","handle" to handle.trim(),"password" to pass,"expectedMode" to mode,"rememberDevice" to true)
            if(register) body.put("admission",json("kind" to admissionType,"adultConfirmed" to consent,"name" to nick,"code" to code,"role" to role,"schoolName" to schoolName))
            if(register){
                body.put("email",email.trim());body.put("verificationId",verification);body.put("emailCode",emailCode)
            }else if(captchaRequired)body.put("captchaToken",captchaToken)
            val r=try{m.api.request("/api/auth",body)}catch(e:ApiError){
                if(!register){if(e.code=="CAPTCHA_REQUIRED")captchaRequired=true;renewCaptcha()}
                throw e
            }
            if(r.optString("mode")!=mode){m.api.request("/api/auth",json("op" to "logout"));m.api.forget();error("Hesap türü uyuşmuyor.")}
            m.mode=mode
            m.pieceTheme=CLASSIC_THEME
            m.handle=handle.trim();m.recovery=r.optString("recovery");pass="";m.logged=true
        }
    },modifier=Modifier.fillMaxWidth().heightIn(min=52.dp)) { Text(if(register)"Hesap oluştur" else "Giriş yap") }
    TextButton(onClick={register=!register;showPassword=false},modifier=Modifier.fillMaxWidth()) {Text(if(register)"Zaten hesabım var" else "Yeni hesap oluştur")}
    }
    FeatureRow("Çevrimdışı dersler","Giriş yapmadan alıştırma çöz.",1,{m.offline=true})
    Text("Sunucu: ${BuildConfig.SERVER_ORIGIN}",style=MaterialTheme.typography.bodySmall,color=KasifMuted)
}
@Composable
private fun Home(m:KasifModel,go:(Int)->Unit) {
    val ongoing=m.activeGames()
    Headline("Merhaba, "+m.handle+"!","Bugün hangi hamleyi keşfedeceksin?")
    if(ongoing.isNotEmpty()) FeatureRow("Devam eden maçlar (${ongoing.size})","Maçlarını aç ve sıradaki hamleni yap.",2,{m.liveGame=null;m.historyGame=null;go(2)})
    LearningHero("Satranç yolculuğun","Adım adım ilerle, yeni bir beceri kazan.",if(m.currentStudy!=null)"Eğitime devam et" else "Eğitime başla",{go(1)})
    SectionTitle("Keşfet")
    BoxWithConstraints(Modifier.fillMaxWidth()){
        val single=maxWidth<330.dp||androidx.compose.ui.platform.LocalDensity.current.fontScale>1.3f
        val entries=listOf(Triple("Eğitimim","Dersler ve bulmacalar",1),Triple("Maç yap","Arkadaş veya bilgisayar",2),Triple("Turnuvalar","Okul müsabakaları",3),Triple("Gelişimim","İlerleme ve ödevler",4))
        Column(verticalArrangement=Arrangement.spacedBy(10.dp)){
            if(single)entries.forEach{(title,desc,i)->FeatureRow(title,desc,i,{go(i)})}
            else entries.chunked(2).forEach{row->
                Row(horizontalArrangement=Arrangement.spacedBy(10.dp)){
                    row.forEach{(title,desc,i)->FeatureCard(title,desc,i,{go(i)},Modifier.weight(1f))}
                }
            }
        }
    }
    m.onlineLobby?.optJSONObject("me")?.let{me->
        SectionTitle("Oyun profilin")
        Row(horizontalArrangement=Arrangement.spacedBy(10.dp)){
            MetricCard("Derece",if(me.has("rating"))me.optInt("rating").toString() else "—",4,Modifier.weight(1f))
            MetricCard("Dereceli maç",me.optInt("games").toString(),3,Modifier.weight(1f))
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
    FeatureRow("Tüm eğitimler","Seviyeler, sesli dersler, açılışlar ve antrenmanlar",1,{m.fullAcademy=true})
    recommendations?.let { r ->
        val total=r.optInt("total")
        val completed=r.optInt("completed")
        Surface(color=MaterialTheme.colorScheme.primaryContainer,shape=MaterialTheme.shapes.large,modifier=Modifier.fillMaxWidth()){
            Column(Modifier.padding(16.dp),verticalArrangement=Arrangement.spacedBy(8.dp)){
                Text("Ders ilerlemen",style=MaterialTheme.typography.titleMedium,color=KasifForest)
                Row(verticalAlignment=Alignment.Bottom){Text("$completed",style=MaterialTheme.typography.displaySmall,color=KasifForest);Text(" / $total ders",style=MaterialTheme.typography.titleMedium,modifier=Modifier.padding(bottom=5.dp))}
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
                        if(p!=null) ThemedPiece(p,Modifier.fillMaxSize(.90f))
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
        Row(horizontalArrangement=Arrangement.spacedBy(10.dp)){
            MetricCard("Tamamlanan çalışmalar",it.optInt("attempts").toString(),1,Modifier.weight(1f))
            MetricCard("Doğru çalışmalar",it.optInt("correct").toString(),4,Modifier.weight(1f))
        }
        Row(horizontalArrangement=Arrangement.spacedBy(10.dp)){
            MetricCard("Başarı oranı",if(it.isNull("accuracy"))"—" else "%${it.optInt("accuracy")}",3,Modifier.weight(1f))
            MetricCard("Son 7 gün",it.optInt("weekly").toString(),0,Modifier.weight(1f))
        }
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
    PieceThemePicker(m)
    if(m.mode=="student") { StudentJoin(m); CallNotificationSettings(m); ReminderSettings() }
    Permissions(m)
    Info("Sunucu",BuildConfig.SERVER_ORIGIN)
    Info("Android uygulaması",BuildConfig.VERSION_NAME+" · Kotlin / Jetpack Compose")
    Button(onClick={m.signOut()},enabled=!m.busy){Text("Çıkış yap")}
}
@Composable
private fun Play(m:KasifModel,leave:()->Unit) {
    val connection=m.onlineConnection
    suspend fun refresh(){m.refreshOnline()}
    if(m.botMode&&m.liveGame==null){
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(12.dp),verticalArrangement=Arrangement.spacedBy(8.dp)){BotGame(m){m.botMode=false}}
        return
    }
    val g=m.liveGame?:m.historyGame
    if(g!=null){
        key(g.optString("id")){
            LiveMatchScreen(m,g,connection,{m.liveGame=null;m.historyGame=null;m.action{m.refreshOnline(preferLobby=true)}},
                backToLobby={m.liveGame=null;m.historyGame=null;m.action{m.refreshOnline(preferLobby=true)}},
                refresh={refresh()},
                send={op->m.action {
                    val args=when(op){
                        "block"->arrayOf("person" to (if(g.optString("side")=="w")g.optJSONObject("black") else g.optJSONObject("white"))?.optString("id"))
                        "rematch"->arrayOf("game" to g.optString("id"),"control" to g.optString("control"))
                        else->arrayOf("game" to g.optString("id"))
                    }
                    m.api.play(op,*args)
                    if(op=="rematch"){m.liveGame=null;m.historyGame=null;m.refreshOnline(preferLobby=true)}else refresh()
                }},
                move={u->m.action {
                    val next=m.api.play("move","game" to g.optString("id"),"ply" to g.strings("moves").size,"from" to u.take(2),"to" to u.substring(2,4),"promotion" to (u.getOrNull(4)?.toString()?:"q")).optJSONObject("game")
                    if(next!=null)m.liveGame=next
                }})
        }
        return
    }
    PlayLobby(m)
}
