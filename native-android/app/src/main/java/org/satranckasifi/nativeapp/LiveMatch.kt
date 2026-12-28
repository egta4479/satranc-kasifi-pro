package org.satranckasifi.nativeapp

import android.content.res.Configuration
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
import androidx.compose.ui.text.style.TextOverflow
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
    val scroll=rememberScrollState()
    BackHandler{if(ended)backToLobby() else leave()}
    Layout(
        modifier=Modifier.fillMaxSize().padding(6.dp),
        content={
            Surface(shape=MaterialTheme.shapes.large,color=MaterialTheme.colorScheme.surface,modifier=Modifier.fillMaxSize()){
                Column(Modifier.fillMaxSize().padding(horizontal=6.dp),horizontalAlignment=Alignment.CenterHorizontally){
                    Row(Modifier.fillMaxWidth().height(48.dp),verticalAlignment=Alignment.CenterVertically){
                        TextButton(onClick={if(ended)backToLobby() else leave()},contentPadding=PaddingValues(horizontal=4.dp)){Text("‹ Geri")}
                        Column(Modifier.weight(1f).padding(horizontal=4.dp)){
                            Text("$white – $black",style=MaterialTheme.typography.titleSmall,maxLines=1,overflow=TextOverflow.Ellipsis)
                            Text(if(ended)"Sonuç: "+g.optString("result") else if(g.strings("legalMoves").isNotEmpty())"Sıra sende!" else "Rakibin hamlesi bekleniyor.",style=MaterialTheme.typography.bodySmall,maxLines=1,overflow=TextOverflow.Ellipsis,color=Green)
                        }
                    }
                    // Fixed height even when a connection or action state changes.
                    Box(Modifier.fillMaxWidth().height(4.dp)){if(m.busy)LinearProgressIndicator(Modifier.fillMaxWidth())}
                    BoxWithConstraints(Modifier.fillMaxWidth().weight(1f),contentAlignment=Alignment.Center){
                        val size=minOf(maxWidth,maxHeight,720.dp)
                        if(size>0.dp)Board(g.optString("fen"),side=="b",g.strings("legalMoves"),!m.busy&&!ended,maxSize=size,showContrast=false,highContrast=contrast,onMove=move)
                    }
                    g.optJSONArray("time")?.let{clock->
                        fun remaining(i:Int):String{
                            val elapsed=if(!ended&&g.strings("moves").size%2==i)(g.optLong("now")-g.optLong("since")).coerceAtLeast(0) else 0
                            val seconds=((clock.optLong(i)-elapsed).coerceAtLeast(0))/1000
                            return "%d:%02d".format(seconds/60,seconds%60)
                        }
                        Text("Beyaz "+remaining(0)+"   ·   Siyah "+remaining(1),style=MaterialTheme.typography.labelMedium,maxLines=1)
                    }
                }
            }
            Column(Modifier.fillMaxSize().verticalScroll(scroll).padding(8.dp),verticalArrangement=Arrangement.spacedBy(8.dp)){
                if(connection.isNotEmpty())Text(connection,color=MaterialTheme.colorScheme.error,style=MaterialTheme.typography.bodySmall)
                if(m.error.isNotEmpty())Text(m.error,color=MaterialTheme.colorScheme.error,style=MaterialTheme.typography.bodySmall)
                if(!ended){
                    Card(Modifier.fillMaxWidth(),colors=CardDefaults.cardColors(containerColor=MaterialTheme.colorScheme.surface)){
                        Column(Modifier.padding(10.dp),verticalArrangement=Arrangement.spacedBy(6.dp)){
                            NativeCallPanel(m,g,refresh)
                        }
                    }
                    Card(Modifier.fillMaxWidth(),colors=CardDefaults.cardColors(containerColor=MaterialTheme.colorScheme.surface)){
                        Column(Modifier.padding(10.dp),verticalArrangement=Arrangement.spacedBy(6.dp)){
                            Text("Maç sohbeti",style=MaterialTheme.typography.titleMedium)
                            MatchChat(m,g,refresh)
                        }
                    }
                }
                Card(Modifier.fillMaxWidth(),colors=CardDefaults.cardColors(containerColor=MaterialTheme.colorScheme.surface)){
                    Column(Modifier.padding(10.dp),verticalArrangement=Arrangement.spacedBy(4.dp)){
                        Text("Maç işlemleri",style=MaterialTheme.typography.titleMedium)
                        Row(verticalAlignment=Alignment.CenterVertically){Checkbox(contrast,{contrast=it});Text("Yüksek kontrast")}
                        if(!ended){
                            if(g.optString("drawOffer")=="theirs"){
                                Text("Rakibin beraberlik teklif etti.")
                                TextButton(enabled=!m.busy,onClick={send("drawAccept")}){Text("Kabul et")}
                                TextButton(enabled=!m.busy,onClick={send("drawDecline")}){Text("Reddet")}
                            }else OutlinedButton(enabled=!m.busy&&g.optString("drawOffer")!="mine",onClick={send("draw")}){Text(if(g.optString("drawOffer")=="mine")"Teklif gönderildi" else "Beraberlik teklif et")}
                            TextButton(enabled=!m.busy,onClick={resign=true}){Text("Maçı terk et",color=MaterialTheme.colorScheme.error)}
                        }else Button(onClick=backToLobby){Text("Oyun merkezine dön")}
                        Text("Hamleler",style=MaterialTheme.typography.titleSmall)
                        Text(g.strings("moves").joinToString(" ").ifBlank{"Henüz hamle yok."},style=MaterialTheme.typography.bodySmall)
                    }
                }
            }
        }
    ){measurables,constraints->
        val w=constraints.maxWidth;val h=constraints.maxHeight
        val gap=6.dp.roundToPx()
        val split=MatchLayoutSpec.calculate(w,h,landscape,gap,72.dp.roundToPx())
        val board=measurables[0].measure(Constraints.fixed(split.boardWidth,split.boardHeight))
        val panel=measurables[1].measure(Constraints.fixed(split.panelWidth,split.panelHeight))
        layout(w,h){board.placeRelative(0,0);panel.placeRelative(split.panelX,split.panelY)}
    }
    if(resign)AlertDialog(onDismissRequest={resign=false},title={Text("Maçı terk etmek istiyor musun?")},confirmButton={TextButton(onClick={resign=false;send("resign")}){Text("Terk et")}},dismissButton={TextButton(onClick={resign=false}){Text("Devam et")}})
}
