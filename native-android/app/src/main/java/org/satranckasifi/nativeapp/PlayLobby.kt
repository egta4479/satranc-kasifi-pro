package org.satranckasifi.nativeapp

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.Alignment
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.unit.dp
import org.json.JSONObject

internal val playControls=linkedMapOf("bullet" to "1 dk + 2 sn","blitz" to "3 dk + 2 sn","blitz5" to "5 dk","rapid" to "10 dk + 5 sn","rapid15" to "15 dk + 10 sn","free" to "Süresiz")
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun ControlOptions(selected:String,rated:Boolean=false,change:(String)->Unit){
    FlowRow(horizontalArrangement=Arrangement.spacedBy(6.dp)){
        playControls.filterKeys{!rated||it!="free"}.forEach{(id,title)->FilterChip(selected==id,{change(id)},label={Text(title)})}
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun PlayLobby(m:KasifModel){
    var page by rememberSaveable{mutableStateOf("online")}
    var code by rememberSaveable{mutableStateOf("")}
    var notice by remember{mutableStateOf("")}
    var control by rememberSaveable{mutableStateOf("rapid")}
    var friendControl by rememberSaveable{mutableStateOf("free")}
    var rated by rememberSaveable{mutableStateOf(false)}
    var rankKind by rememberSaveable{mutableStateOf("class")}
    var ranking by remember{mutableStateOf<List<JSONObject>>(emptyList())}
    var confirmBlock by remember{mutableStateOf<JSONObject?>(null)}
    val lobby=m.onlineLobby
    val me=lobby?.optJSONObject("me")
    val effective=me?.optJSONObject("effective")
    val enabled=effective?.optBoolean("enabled")==true
    val clipboard=LocalClipboardManager.current
    fun send(op:String,vararg args:Pair<String,Any?>)=m.action{
        val r=m.api.play(op,*args)
        if(op=="leaderboard")ranking=r.objects("rows")
        if(op=="friendRequest")code=""
        notice=when(op){"friendRequest"->"Arkadaşlık isteği gönderildi.";"challenge"->"Maç daveti gönderildi.";"leaderboard"->"";else->"İşlem tamamlandı."}
        m.refreshOnline(preferLobby=true)
    }
    LaunchedEffect(Unit){if(m.onlineLobby==null)m.action{m.refreshOnline(preferLobby=true)}}
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),verticalArrangement=Arrangement.spacedBy(12.dp)){
        KasifBrand()
        Headline("Maç yap","Rakibini seç ve tahtada oyna.")
        FlowRow(horizontalArrangement=Arrangement.spacedBy(6.dp)){
            listOf("online" to "Çevrimiçi","computer" to "Bilgisayar","history" to "Maçlarım","rank" to "Sıralama","safety" to "Güvenlik").forEach{(id,label)->
                FilterChip(page==id,{if(id=="computer")m.botMode=true else page=id},label={Text(label)})
            }
        }
        if(m.onlineConnection.isNotBlank())Text(m.onlineConnection,color=MaterialTheme.colorScheme.error)
        if(m.error.isNotBlank())Text(m.error,color=MaterialTheme.colorScheme.error)
        if(notice.isNotBlank())Text(notice,color=Green)
        when(page){
            "safety"->Permissions(m)
            "history"->{
                Text("Maç geçmişi",style=MaterialTheme.typography.titleLarge)
                val history=lobby?.objects("history").orEmpty()
                if(history.isEmpty())Text("Henüz tamamlanmış maç yok.")
                history.forEach{g->
                    OutlinedCard(onClick={m.action{m.historyGame=m.api.play("game","game" to g.optString("id")).optJSONObject("game")}},enabled=!m.busy,modifier=Modifier.fillMaxWidth()){
                        Row(Modifier.padding(14.dp),verticalAlignment=Alignment.CenterVertically){
                            Column(Modifier.weight(1f)){Text(g.optString("opponent"),style=MaterialTheme.typography.titleMedium);Text((playControls[g.optString("control")]?:"")+" · "+if(g.optBoolean("rated"))"Dereceli" else "Dostluk")}
                            Text(g.optString("result"),style=MaterialTheme.typography.titleLarge)
                        }
                    }
                }
            }
            "rank"->{
                Text("Başarı sıralaması",style=MaterialTheme.typography.titleLarge)
                FlowRow(horizontalArrangement=Arrangement.spacedBy(6.dp)){
                    listOf("class" to "Sınıf","school" to "Okul","global" to "Genel").forEach{(id,label)->FilterChip(rankKind==id,{rankKind=id;ranking=emptyList()},enabled=id!="global"||effective?.optBoolean("cross")==true,label={Text(label)})}
                }
                Button(enabled=!m.busy,onClick={send("leaderboard","kind" to rankKind)}){Text("Sıralamayı göster")}
                if(ranking.isEmpty())Text("Bu kapsamda gösterilecek sonuç yok.")
                ranking.forEachIndexed{i,r->Info("${i+1}. ${r.optString("alias")}"+if(r.optBoolean("self"))" (Sen)" else "","${r.optInt("rating")} puan · ${r.optInt("games")} maç")}
            }
            else->{
                if(me==null||lobby==null){Text("Oyun merkezi yükleniyor…");OutlinedButton(enabled=!m.busy,onClick={m.action{m.refreshOnline(preferLobby=true)}}){Text("Yenile")};return@Column}
                if(!enabled)Info("Oyun izni kapalı","Güvenlik ayarlarını ya da okul/veli izinlerini kontrol et.")
                Card(Modifier.fillMaxWidth()){
                    Column(Modifier.padding(14.dp),verticalArrangement=Arrangement.spacedBy(8.dp)){
                        Text("Hızlı maç",style=MaterialTheme.typography.titleLarge)
                        Text(me.optString("alias")+" · "+me.optInt("rating")+" puan")
                        Row(verticalAlignment=Alignment.CenterVertically){Checkbox(rated,{rated=it;if(it&&control=="free")control="rapid"});Text("Dereceli maç")}
                        ControlOptions(control,rated){control=it}
                        val queue=lobby.optJSONObject("queue")
                        if(queue!=null){Text("Rakip aranıyor · "+(playControls[queue.optString("control")]?:""));OutlinedButton(enabled=!m.busy,onClick={send("unqueue")}){Text("Aramayı iptal et")}}
                        else Button(enabled=!m.busy&&enabled,onClick={send("queue","control" to control,"rated" to rated)},modifier=Modifier.fillMaxWidth()){Text("Rakip bul")}
                        if(effective?.optBoolean("cross")!=true&&effective?.objects("regions").orEmpty().isEmpty())Text("Rastgele eşleşme için genel oyun izni gerekir. Tanıdığın arkadaşlarınla kodla oynayabilirsin.",style=MaterialTheme.typography.bodySmall)
                    }
                }
                OutlinedCard(Modifier.fillMaxWidth()){
                    Column(Modifier.padding(14.dp),verticalArrangement=Arrangement.spacedBy(8.dp)){
                        Text("Arkadaşlarımla oyna",style=MaterialTheme.typography.titleLarge)
                        Text("Arkadaş kodum",style=MaterialTheme.typography.labelLarge)
                        Text(me.optString("code"),style=MaterialTheme.typography.bodyMedium)
                        FlowRow(horizontalArrangement=Arrangement.spacedBy(6.dp)){
                            OutlinedButton(onClick={clipboard.setText(AnnotatedString(me.optString("code")));notice="Arkadaş kodu kopyalandı."}){Text("Kopyala")}
                            TextButton(enabled=!m.busy,onClick={send("rotateCode")}){Text("Kodu yenile")}
                        }
                        OutlinedTextField(code,{code=it.trim().take(32)},modifier=Modifier.fillMaxWidth(),label={Text("Arkadaşının kodu")},singleLine=true)
                        Button(enabled=!m.busy&&enabled&&code.matches(Regex("[a-fA-F0-9]{32}")),onClick={send("friendRequest","code" to code)},modifier=Modifier.fillMaxWidth()){Text("Arkadaşlık isteği gönder")}
                        Text("Arkadaş maçının süresi",style=MaterialTheme.typography.titleSmall)
                        ControlOptions(friendControl){friendControl=it}
                    }
                }
                Text("Arkadaşlar",style=MaterialTheme.typography.titleLarge)
                if(lobby.objects("friends").isEmpty())Text("Henüz arkadaş eklemedin.")
                lobby.objects("friends").forEach{f->
                    OutlinedCard(Modifier.fillMaxWidth()){
                        Column(Modifier.padding(12.dp),verticalArrangement=Arrangement.spacedBy(4.dp)){
                            Text(f.optString("alias"),style=MaterialTheme.typography.titleMedium)
                            Text(if(f.optBoolean("online"))"● Çevrimiçi" else "Çevrimdışı",style=MaterialTheme.typography.bodySmall)
                            when(f.optString("status")){
                                "received"->Button(enabled=!m.busy&&f.optBoolean("mayPlay"),onClick={send("friendAccept","person" to f.optString("id"))}){Text("Kabul et")}
                                "sent"->Text("Onay bekleniyor.")
                                "friend"->Button(enabled=!m.busy&&f.optBoolean("mayPlay"),onClick={send("challenge","person" to f.optString("id"),"control" to friendControl)}){Text("Maç daveti gönder")}
                            }
                            FlowRow{TextButton(enabled=!m.busy,onClick={send("friendRemove","person" to f.optString("id"))}){Text("Kaldır / iptal et")};TextButton(enabled=!m.busy,onClick={confirmBlock=f}){Text("Engelle")}}
                        }
                    }
                }
                Text("Maç davetleri",style=MaterialTheme.typography.titleLarge)
                if(lobby.objects("invites").isEmpty())Text("Bekleyen maç daveti yok.")
                lobby.objects("invites").forEach{i->
                    Info(i.optJSONObject("person")?.optString("alias")?:"Arkadaş",(playControls[i.optString("control")]?:"")+" · "+if(i.optBoolean("incoming"))"Sana maç teklif etti." else "Yanıt bekleniyor.")
                    Row{if(i.optBoolean("incoming"))Button(enabled=!m.busy,onClick={send("accept","id" to i.optString("id"))}){Text("Maça başla")};TextButton(enabled=!m.busy,onClick={send("decline","id" to i.optString("id"))}){Text(if(i.optBoolean("incoming"))"Reddet" else "İptal et")}}
                }
            }
        }
    }
    confirmBlock?.let{f->AlertDialog(onDismissRequest={confirmBlock=null},title={Text("Oyuncuyu engelle?")},text={Text(f.optString("alias")+" ile yeni maç ve iletişim engellenir.")},confirmButton={TextButton(onClick={confirmBlock=null;send("block","person" to f.optString("id"))}){Text("Engelle")}},dismissButton={TextButton(onClick={confirmBlock=null}){Text("Vazgeç")}})}
}
