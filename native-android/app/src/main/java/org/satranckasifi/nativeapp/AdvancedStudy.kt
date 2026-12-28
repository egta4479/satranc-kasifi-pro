package org.satranckasifi.nativeapp

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import org.json.JSONObject

@Composable
internal fun Adventure(m:KasifModel,back:()->Unit){
    var islands by remember{mutableStateOf<List<JSONObject>>(emptyList())}
    var index by remember{mutableStateOf<Int?>(null)}
    var task by remember{mutableStateOf<JSONObject?>(null)}
    var boss by remember{mutableStateOf<JSONObject?>(null)}
    fun reload()=m.action{islands=m.api.study("adventure").objects("islands")}
    LaunchedEffect(Unit){reload()}
    TextButton(onClick={when{task!=null||boss!=null->{task=null;boss=null;reload()};index!=null->{index=null;reload()};else->back()}}){Text("← Geri")}
    task?.let{t->
        Headline(t.optString("title"),t.optString("instruction"))
        SpeakText(t.optString("instruction"))
        Board(t.optString("fen"),t.optString("side")=="b",t.strings("legalMoves"),!m.busy&&!t.optBoolean("done")){u->m.action{task=m.api.study("move","attempt" to t.optString("attempt"),"cursor" to t.optInt("cursor"),"move" to u)}}
        if(t.optBoolean("done")) Info("Görev tamamlandı","Adaya dönerek sonraki görevi seç.")
        else {
            if(t.has("correct")&&!t.optBoolean("correct")) Text("Yeniden dene.")
            if(t.has("hint")) Text("İpucu: "+t.optString("hint"))
            OutlinedButton(enabled=!m.busy,onClick={m.action{task=m.api.study("hint","attempt" to t.optString("attempt"),"cursor" to t.optInt("cursor"))}}){Text("İpucu")}
        }
        return
    }
    boss?.let{b->
        Headline(b.optString("title"),b.optString("character"))
        Text(b.optString("hint"))
        Board(b.optString("fen"),b.optString("side")=="b",b.strings("legalMoves"),!m.busy&&!b.optBoolean("done")){u->
            m.action{boss=m.api.study("bossMove","island" to b.optInt("island"),"attempt" to b.optString("attempt"),"ply" to (b.optJSONArray("moves")?.length()?:0),"move" to u)}
        }
        if(b.optBoolean("done")) Info(if(b.optBoolean("success"))"Ada tamamlandı!" else "Yeniden deneyebilirsin","Adaya dönerek devam et.")
        return
    }
    val island=islands.find{it.optInt("index")==index}
    if(island!=null){
        Headline(island.optString("name"),island.optString("character")+" · "+island.optString("topic"))
        Text(island.optString("hint"))
        val missions=island.objects("missions")
        missions.forEachIndexed{i,t->Button(enabled=!m.busy,onClick={m.action{task=m.api.study("start","id" to t.optString("id"))}}){Text("Görev ${i+1}"+if(t.optBoolean("done"))" · Tamamlandı" else "")}}
        Button(enabled=!m.busy&&missions.all{it.optBoolean("done")},onClick={m.action{boss=m.api.study("bossStart","island" to island.optInt("index"))}}){Text("Bölüm sonu rakibi")}
        return
    }
    Headline("Satranç macerası","Altı deniz, 36 ada. Görevleri çöz ve bölüm sonu rakibini geç.")
    Text("${islands.count{it.optBoolean("done")}} / ${islands.size} ada tamamlandı")
    islands.groupBy{it.optString("sea")}.forEach{(sea,rows)->
        Text(sea,style=MaterialTheme.typography.titleLarge)
        rows.forEach{r->Card(onClick={index=r.optInt("index")},enabled=r.optBoolean("unlocked"),modifier=Modifier.fillMaxWidth()){
            Column(Modifier.padding(14.dp)){Text(r.optString("icon")+" "+r.optString("name"),style=MaterialTheme.typography.titleMedium);Text(r.optString("character")+" · "+r.optString("topic"));Text(if(r.optBoolean("done"))"Tamamlandı" else if(r.optBoolean("unlocked"))"Başla" else "Kilitli")}
        }}
    }
}

@Composable
internal fun AdvancedAcademy(back:()->Unit){
    val context=LocalContext.current
    val data=remember{runCatching{JSONObject(context.assets.open("specialist.json").bufferedReader().use{it.readText()})}.getOrNull()}
    var type by remember{mutableStateOf("mastery")}
    var page by remember{mutableIntStateOf(0)}
    var item by remember{mutableStateOf<JSONObject?>(null)}
    TextButton(onClick={if(item!=null)item=null else back()}){Text("← Geri")}
    val selected=item
    if(selected!=null){SpecialistDetail(selected,type);return}
    Headline("Uzmanlık eğitimi","İleri dersler, açılışlar, usta maçları ve kesin oyun sonları. Yerel pratik okul puanına yazılmaz.")
    if(data==null){Text("İçerik paketi bulunamadı.");return}
    listOf("mastery" to "Uzmanlık","curriculum" to "Seviyeler","openings" to "Açılışlar","archive" to "Usta maçları","finals" to "Oyun sonları").chunked(2).forEach{row->
        Row(horizontalArrangement=Arrangement.spacedBy(8.dp)){row.forEach{(id,label)->FilterChip(selected=type==id,onClick={type=id;page=0},label={Text(label)})}}
    }
    val rows=data.objects(type)
    Text("${rows.size} çalışma")
    rows.drop(page*20).take(20).forEach{r->Card(onClick={item=r},modifier=Modifier.fillMaxWidth()){Column(Modifier.padding(14.dp)){Text(r.optString("name"));if(r.has("family"))Text(r.optString("family"));if(type=="mastery")Text(r.optString("category"))}}}
    Row(horizontalArrangement=Arrangement.spacedBy(8.dp)){OutlinedButton(enabled=page>0,onClick={page--}){Text("Önceki")};OutlinedButton(enabled=(page+1)*20<rows.size,onClick={page++}){Text("Sonraki")}}
}

@Composable
private fun Quiz(q:JSONObject){
    var picked by remember(q){mutableIntStateOf(-1)}
    Text(q.optString("question",q.optString("text")),style=MaterialTheme.typography.titleMedium)
    q.strings("answers").forEachIndexed{i,a->OutlinedButton(onClick={picked=i},modifier=Modifier.fillMaxWidth()){Text(a)}}
    if(picked>=0){Text(if(picked==q.optInt("correct"))"Doğru!" else "Tekrar düşün.");val explanation=q.optString("explanation",q.optString("explain"));if(picked==q.optInt("correct")){Text(explanation);SpeakText(explanation)}}
}
@Composable
private fun SpecialistDetail(t:JSONObject,type:String){
    Headline(t.optString("name"),t.optString("family",t.optString("category")))
    when(type){
        "mastery"->{val fen=t.optString("fen");if(fen.isNotBlank()&&fen!="null")Board(fen,t.optString("side")=="b",emptyList(),false){};Quiz(t);if(t.optString("line").isNotBlank()) Text("Örnek hamleler: "+t.optString("line"))}
        "curriculum"->{t.strings("goals").forEach{Text("• "+it)};t.objects("quiz").forEach{Quiz(it)}}
        "archive","openings"->{
            val frames=t.strings("frames")
            var step by remember(t){mutableIntStateOf(0)}
            if(frames.isNotEmpty())Board(frames[step],false,emptyList(),false){}
            Text("Hamle ${step} / ${(frames.size-1).coerceAtLeast(0)}")
            Row(horizontalArrangement=Arrangement.spacedBy(8.dp)){OutlinedButton(enabled=step>0,onClick={step--}){Text("Önceki")};OutlinedButton(enabled=step+1<frames.size,onClick={step++}){Text("Sonraki")}}
            Text(t.optString("plan",t.optString("event")))
            t.objects("checkpoints").filter{it.optInt("ply")==step}.forEach{Text(it.optString("note"))}
            Text(t.optString("san"))
        }
        "finals"->{
            var feedback by remember(t){mutableStateOf("")}
            val moves=t.objects("moves")
            val fen=t.optString("fen")
            Text("Hedef: "+when(t.optString("category")){"win"->"Kazan";"draw"->"Beraberliği koru";else->"En iyi savunmayı bul"})
            Board(fen,fen.split(" ").getOrNull(1)=="b",moves.map{it.optString("uci")},true){u->
                val category=moves.find{it.optString("uci")==u}?.optString("category")
                feedback=when(category){"loss"->"Bu hamle kazancı korur.";"draw"->"Bu hamle beraberlik sağlar.";"win"->"Bu hamle rakibe kazanç verir.";else->"Sonuç: "+category}
            }
            Text(feedback)
        }
    }
}
