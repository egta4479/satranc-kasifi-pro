package org.satranckasifi.nativeapp

import android.content.res.Configuration
import android.app.Activity
import android.content.Intent
import android.os.SystemClock
import kotlinx.coroutines.delay
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.graphics.Color
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.dp
import org.json.JSONObject

/** Keep both children at the same composition position when the device rotates.
 * The board is never inside the independently scrolling communication pane. */
@Composable
internal fun LiveMatchScreen(m:KasifModel,g:JSONObject,connection:String,leave:()->Unit,
    backToLobby:()->Unit,refresh:suspend()->Unit,send:(String)->Unit,move:(String)->Unit){
    val side=g.optString("side")
    val ended=g.optString("result").isNotBlank()
    val white=g.optJSONObject("white")?.optString("alias")?:"Beyaz"
    val black=g.optJSONObject("black")?.optString("alias")?:"Siyah"
    val landscape=LocalConfiguration.current.orientation==Configuration.ORIENTATION_LANDSCAPE
    var contrast by rememberSaveable{mutableStateOf(false)}
    var resign by rememberSaveable{mutableStateOf(false)}
    var block by rememberSaveable{mutableStateOf(false)}
    var flipped by rememberSaveable{mutableStateOf(false)}
    var immersive by rememberSaveable{mutableStateOf(true)}
    val activity=LocalContext.current as? Activity
    DisposableEffect(activity,landscape,immersive){
        val controller=activity?.let{WindowCompat.getInsetsController(it.window,it.window.decorView)}
        if(landscape&&immersive){
            controller?.systemBarsBehavior=WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            controller?.hide(WindowInsetsCompat.Type.systemBars())
        }
        onDispose{if(landscape&&immersive)controller?.show(WindowInsetsCompat.Type.systemBars())}
    }
    val fen=g.optString("fen")
    var previousFen by remember{mutableStateOf(fen)}
    var recent by remember{mutableStateOf<Set<String>>(emptySet())}
    LaunchedEffect(fen){
        if(previousFen!=fen){
            recent=runCatching{ChessModel.changedSquares(previousFen,fen)}.getOrDefault(emptySet())
            previousFen=fen
        }
    }
    val scroll=rememberScrollState()
    BackHandler{if(ended)backToLobby() else leave()}
    Layout(
        modifier=Modifier.fillMaxSize().padding(if(landscape)2.dp else 6.dp),
        content={
            // Full-height board in landscape: all labels/status are in the side panel.
            Column(Modifier.fillMaxSize(),horizontalAlignment=Alignment.CenterHorizontally){
                if(!landscape) MatchHeading(g,white,black,ended,if(ended)backToLobby else leave)
                BoxWithConstraints(Modifier.fillMaxWidth().weight(1f),contentAlignment=Alignment.Center){
                    val size=minOf(maxWidth,maxHeight)
                    if(size>0.dp)Board(fen,(side=="b") xor flipped,g.strings("legalMoves"),!m.busy&&!ended,
                        maxSize=size,showContrast=false,highContrast=contrast,recent=recent,onMove=move)
                }
            }
            Column(Modifier.fillMaxSize().padding(if(landscape)4.dp else 0.dp)){
                if(landscape){
                    MatchHeading(g,white,black,ended,if(ended)backToLobby else leave,
                        immersive=immersive,onImmersive={immersive=!immersive})
                }
                // Stable progress slot, independent of the board and communication scroll.
                Box(Modifier.fillMaxWidth().height(3.dp)){if(m.busy)LinearProgressIndicator(Modifier.fillMaxWidth())}
                Column(Modifier.fillMaxWidth().weight(1f).verticalScroll(scroll).padding(horizontal=4.dp,vertical=3.dp),verticalArrangement=Arrangement.spacedBy(8.dp)){
                if(connection.isNotEmpty())Text(connection,color=MaterialTheme.colorScheme.error,style=MaterialTheme.typography.bodySmall)
                if(m.error.isNotEmpty())Text(m.error,color=MaterialTheme.colorScheme.error,style=MaterialTheme.typography.bodySmall)
                if(!ended){
                    OutlinedCard(Modifier.fillMaxWidth(),colors=CardDefaults.outlinedCardColors(containerColor=MaterialTheme.colorScheme.surface),border=androidx.compose.foundation.BorderStroke(1.dp,KasifLine),shape=MaterialTheme.shapes.large){
                        Column(Modifier.padding(10.dp),verticalArrangement=Arrangement.spacedBy(6.dp)){
                            NativeCallPanel(m,g,refresh)
                        }
                    }
                    OutlinedCard(Modifier.fillMaxWidth(),colors=CardDefaults.outlinedCardColors(containerColor=MaterialTheme.colorScheme.surface),border=androidx.compose.foundation.BorderStroke(1.dp,KasifLine),shape=MaterialTheme.shapes.large){
                        Column(Modifier.padding(10.dp),verticalArrangement=Arrangement.spacedBy(6.dp)){
                            Text("Maç sohbeti",style=MaterialTheme.typography.titleMedium)
                            MatchChat(m,g,refresh)
                        }
                    }
                }
                OutlinedCard(Modifier.fillMaxWidth(),colors=CardDefaults.outlinedCardColors(containerColor=MaterialTheme.colorScheme.surface),border=androidx.compose.foundation.BorderStroke(1.dp,KasifLine),shape=MaterialTheme.shapes.large){
                    Column(Modifier.padding(10.dp),verticalArrangement=Arrangement.spacedBy(4.dp)){
                        Text("Maç işlemleri",style=MaterialTheme.typography.titleMedium)
                        Row(verticalAlignment=Alignment.CenterVertically){Checkbox(contrast,{contrast=it});Text("Yüksek kontrast")}
                        PieceThemePicker(m)
                        TextButton(onClick={flipped=!flipped}){Text("Tahtayı çevir")}
                        if(!ended){
                            if(g.optString("drawOffer")=="theirs"){
                                Text("Rakibin beraberlik teklif etti.")
                                TextButton(enabled=!m.busy,onClick={send("drawAccept")}){Text("Kabul et")}
                                TextButton(enabled=!m.busy,onClick={send("drawDecline")}){Text("Reddet")}
                            }else OutlinedButton(enabled=!m.busy&&g.optString("drawOffer")!="mine",onClick={send("draw")}){Text(if(g.optString("drawOffer")=="mine")"Teklif gönderildi" else "Beraberlik teklif et")}
                            TextButton(enabled=!m.busy,onClick={resign=true}){Text("Maçı terk et",color=MaterialTheme.colorScheme.error)}
                            TextButton(enabled=!m.busy,onClick={block=true}){Text("Rakibi engelle")}
                        }else {
                            Text(g.optString("reason"),style=MaterialTheme.typography.bodySmall)
                            OutlinedButton(enabled=!m.busy,onClick={send("rematch")}){Text("Rövanş iste")}
                            TextButton(onClick={
                                val san=g.strings("moves").chunked(2).mapIndexed{i,p->"${i+1}. "+p.joinToString(" ")}.joinToString(" ")
                                val result=if(g.optString("result")=="½")"1/2-1/2" else g.optString("result")
                                val pgn="[White \""+white.replace("\"","")+"\"]\n[Black \""+black.replace("\"","")+"\"]\n[Result \""+result+"\"]\n\n"+san+" "+result
                                activity?.startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT,pgn),"Maçı paylaş"))
                            }){Text("PGN maç kaydını paylaş")}
                            Button(onClick=backToLobby){Text("Oyun merkezine dön")}
                        }
                        Text("Hamleler",style=MaterialTheme.typography.titleSmall)
                        Text(g.strings("moves").joinToString(" ").ifBlank{"Henüz hamle yok."},style=MaterialTheme.typography.bodySmall)
                    }
                }
                }
            }
        }
    ){measurables,constraints->
        val w=constraints.maxWidth;val h=constraints.maxHeight
        val gap=4.dp.roundToPx()
        val split=MatchLayoutSpec.calculate(w,h,landscape,gap,80.dp.roundToPx())
        val board=measurables[0].measure(Constraints.fixed(split.boardWidth,split.boardHeight))
        val panel=measurables[1].measure(Constraints.fixed(split.panelWidth,split.panelHeight))
        layout(w,h){board.placeRelative(0,0);panel.placeRelative(split.panelX,split.panelY)}
    }
    if(block)AlertDialog(onDismissRequest={block=false},title={Text("Rakibi engelle?")},text={Text("Yeni maçlar ve iletişim engellenir.")},confirmButton={TextButton(onClick={block=false;send("block")}){Text("Engelle")}},dismissButton={TextButton(onClick={block=false}){Text("Vazgeç")}})
    if(resign)AlertDialog(onDismissRequest={resign=false},title={Text("Maçı terk etmek istiyor musun?")},confirmButton={TextButton(onClick={resign=false;send("resign")}){Text("Terk et")}},dismissButton={TextButton(onClick={resign=false}){Text("Devam et")}})
}

@Composable
private fun MatchHeading(g:JSONObject,white:String,black:String,ended:Boolean,back:()->Unit,
    immersive:Boolean?=null,onImmersive:()->Unit={}){
    Surface(color=KasifForest,shape=RoundedCornerShape(14.dp),modifier=Modifier.fillMaxWidth()){
        Row(Modifier.fillMaxWidth().padding(horizontal=4.dp,vertical=2.dp),verticalAlignment=Alignment.CenterVertically){
            TextButton(onClick=back,contentPadding=PaddingValues(horizontal=6.dp)){Text("‹ Maçlar",color=KasifGold)}
            Column(Modifier.weight(1f).padding(horizontal=4.dp)){
                Text("$white – $black",style=MaterialTheme.typography.titleSmall,color=Color.White,fontWeight=FontWeight.Bold,maxLines=1,overflow=TextOverflow.Ellipsis)
                val turn=g.strings("legalMoves").isNotEmpty()
                Text(if(ended)"Sonuç: "+g.optString("result") else if(turn)"● Sıra sende!" else "Rakibin hamlesi bekleniyor.",
                    style=MaterialTheme.typography.bodySmall,color=if(turn)KasifGold else Color(0xFFE1F1E9),maxLines=1,overflow=TextOverflow.Ellipsis)
                g.optJSONArray("time")?.let{clock->
                    var extra by remember(g.optLong("now")){mutableLongStateOf(0L)}
                    LaunchedEffect(g.optLong("now"),ended){
                        val start=SystemClock.elapsedRealtime()
                        while(!ended){extra=SystemClock.elapsedRealtime()-start;delay(200)}
                    }
                    fun remaining(i:Int):String{
                        val elapsed=if(!ended&&g.strings("moves").size%2==i)(g.optLong("now")-g.optLong("since")+extra).coerceAtLeast(0) else 0
                        val seconds=((clock.optLong(i)-elapsed).coerceAtLeast(0))/1000
                        return "%d:%02d".format(seconds/60,seconds%60)
                    }
                    Row(horizontalArrangement=Arrangement.spacedBy(7.dp)){
                        for(i in 0..1) Surface(color=if(!ended&&g.strings("moves").size%2==i)KasifGold else Color(0xFF315854),shape=RoundedCornerShape(6.dp)){
                            Text((if(i==0)"B " else "S ")+remaining(i),style=MaterialTheme.typography.labelMedium,fontFamily=FontFamily.Monospace,color=if(!ended&&g.strings("moves").size%2==i)KasifInk else Color.White,modifier=Modifier.padding(horizontal=6.dp,vertical=2.dp))
                        }
                    }
                }
            }
            if(immersive!=null)TextButton(onClick=onImmersive,contentPadding=PaddingValues(horizontal=4.dp)){Text(if(immersive)"Pencere" else "Tam ekran",style=MaterialTheme.typography.labelSmall,color=KasifGold)}
        }
    }
}
