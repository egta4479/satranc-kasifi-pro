package org.satranckasifi.nativeapp

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

@Composable
internal fun KasifIcon(index:Int,color:Color,modifier:Modifier=Modifier.size(23.dp)){
    Canvas(modifier){
        val u=size.minDimension/24f
        val stroke=1.8f*u
        fun line(x:Float,y:Float,x2:Float,y2:Float)=drawLine(color,Offset(x*u,y*u),Offset(x2*u,y2*u),stroke,StrokeCap.Round)
        fun path(vararg points:Pair<Int,Int>){
            drawPath(Path().apply{points.forEachIndexed{i,p->if(i==0)moveTo(p.first*u,p.second*u)else lineTo(p.first*u,p.second*u)}},color,style=Stroke(stroke,cap=StrokeCap.Round))
        }
        when(index){
            0->{path(3 to 11,12 to 3,21 to 11);path(5 to 10,5 to 21,10 to 21,10 to 15,14 to 15,14 to 21,19 to 21,19 to 10)}
            1->{path(3 to 5,10 to 5,12 to 7,14 to 5,21 to 5,21 to 19,14 to 19,12 to 21,10 to 19,3 to 19,3 to 5);line(12f,7f,12f,21f)}
            2->{path(5 to 21,19 to 21,19 to 18,16 to 16,18 to 13,17 to 8,11 to 4,10 to 8,5 to 12,8 to 14,12 to 12,10 to 17,5 to 18,5 to 21)}
            3->{path(6 to 4,18 to 4,18 to 10,15 to 14,9 to 14,6 to 10,6 to 4);path(6 to 6,3 to 6,3 to 10,7 to 12);path(18 to 6,21 to 6,21 to 10,17 to 12);line(12f,14f,12f,20f);line(8f,20f,16f,20f)}
            4->{line(4f,20f,20f,20f);line(7f,16f,7f,12f);line(12f,16f,12f,8f);line(17f,16f,17f,4f)}
            6->{drawCircle(color,3*u,Offset(12*u,7*u),style=Stroke(stroke));drawCircle(color,2*u,Offset(5*u,10*u),style=Stroke(stroke));drawCircle(color,2*u,Offset(19*u,10*u),style=Stroke(stroke));path(6 to 20,6 to 15,9 to 12,15 to 12,18 to 15,18 to 20);path(2 to 19,2 to 15,5 to 13);path(22 to 19,22 to 15,19 to 13)}
            else->{drawCircle(color,8*u,Offset(12*u,12*u),style=Stroke(stroke));drawCircle(color,3*u,Offset(12*u,12*u),style=Stroke(stroke));for(i in 0..7){val a=i*Math.PI/4;line((12+8*kotlin.math.cos(a)).toFloat(),(12+8*kotlin.math.sin(a)).toFloat(),(12+10*kotlin.math.cos(a)).toFloat(),(12+10*kotlin.math.sin(a)).toFloat())}}
        }
    }
}
@Composable
internal fun KasifBrand(){
    Row(Modifier.fillMaxWidth().padding(vertical=3.dp),verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(10.dp)){
        Surface(color=KasifForest,shape=RoundedCornerShape(14.dp),modifier=Modifier.size(44.dp)){
            Box(contentAlignment=Alignment.Center){KasifIcon(2,KasifGold,Modifier.size(25.dp).clearAndSetSemantics{})}
        }
        Text("Satranç Kaşifi",style=MaterialTheme.typography.titleLarge,color=KasifInk,modifier=Modifier.weight(1f,fill=false))
        Surface(color=KasifMint,shape=RoundedCornerShape(8.dp)){
            Text("PRO",style=MaterialTheme.typography.labelMedium,color=KasifForest,fontWeight=FontWeight.Bold,modifier=Modifier.padding(horizontal=8.dp,vertical=4.dp))
        }
    }
}

@Composable
internal fun KasifNavigation(menu:List<String>,tab:Int,onSelect:(Int)->Unit){
    val icons=menu.indices.toList()
    val short=listOf("Ana sayfa","Eğitimim","Maç yap","Turnuva","Gelişim","Ayarlar","Topluluk")
    Surface(shadowElevation=5.dp,color=MaterialTheme.colorScheme.surface){
        Column(Modifier.fillMaxWidth().navigationBarsPadding()){
            HorizontalDivider(color=MaterialTheme.colorScheme.outlineVariant)
            BoxWithConstraints(Modifier.fillMaxWidth().padding(horizontal=6.dp,vertical=5.dp)){
                val scale=LocalDensity.current.fontScale
                val perRow=if(maxWidth.value/scale<540f)4 else menu.size
                Column{
                    menu.indices.chunked(perRow).forEach{row->
                        Row(Modifier.fillMaxWidth(),verticalAlignment=Alignment.CenterVertically){
                            row.forEach{i->
                                val active=tab==i
                                Column(Modifier.weight(1f).clip(RoundedCornerShape(14.dp)).clickable(role=Role.Tab){onSelect(i)}
                                    .semantics{selected=active;contentDescription=menu[i]}.heightIn(min=58.dp).padding(vertical=5.dp),
                                    horizontalAlignment=Alignment.CenterHorizontally,verticalArrangement=Arrangement.Center){
                                    Box(Modifier.width(44.dp).height(30.dp).clip(RoundedCornerShape(11.dp))
                                        .background(if(active)KasifForest else Color.Transparent),contentAlignment=Alignment.Center){
                                        KasifIcon(icons[i],if(active)KasifGold else KasifMuted,Modifier.size(22.dp).clearAndSetSemantics{})
                                    }
                                    Spacer(Modifier.height(3.dp))
                                    Text(short[i],style=MaterialTheme.typography.labelSmall,fontWeight=if(active)FontWeight.Bold else FontWeight.Medium,
                                        color=if(active)KasifForest else KasifMuted,textAlign=TextAlign.Center,modifier=Modifier.clearAndSetSemantics{})
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
