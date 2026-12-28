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
            else->{drawCircle(color,8*u,Offset(12*u,12*u),style=Stroke(stroke));drawCircle(color,3*u,Offset(12*u,12*u),style=Stroke(stroke));for(i in 0..7){val a=i*Math.PI/4;line((12+8*kotlin.math.cos(a)).toFloat(),(12+8*kotlin.math.sin(a)).toFloat(),(12+10*kotlin.math.cos(a)).toFloat(),(12+10*kotlin.math.sin(a)).toFloat())}}
        }
    }
}
@Composable
internal fun KasifBrand(){
    Row(Modifier.fillMaxWidth().padding(vertical=4.dp),verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(10.dp)){
        Surface(color=Green,shape=RoundedCornerShape(12.dp),modifier=Modifier.size(40.dp)){
            Box(contentAlignment=Alignment.Center){KasifIcon(2,Color.White)}
        }
        Column{Text("Satranç Kaşifi",style=MaterialTheme.typography.titleLarge);Text("Pro",style=MaterialTheme.typography.labelSmall,color=Green,fontWeight=FontWeight.Bold)}
    }
}
@Composable
internal fun KasifNavigation(menu:List<String>,tab:Int,onSelect:(Int)->Unit){
    val icons=if(menu.size==6)listOf(0,1,2,3,4,5) else listOf(0,1,5)
    Surface(tonalElevation=3.dp,shadowElevation=3.dp,color=MaterialTheme.colorScheme.surface){
        Row(Modifier.fillMaxWidth().navigationBarsPadding().padding(horizontal=4.dp,vertical=5.dp),verticalAlignment=Alignment.CenterVertically){
            menu.forEachIndexed{i,label->
                val active=tab==i
                Column(Modifier.weight(1f).clip(RoundedCornerShape(12.dp)).clickable(role=Role.Tab){onSelect(i)}
                    .semantics{selected=active}.heightIn(min=58.dp).padding(vertical=4.dp),horizontalAlignment=Alignment.CenterHorizontally,verticalArrangement=Arrangement.Center){
                    Box(Modifier.width(42.dp).height(28.dp).clip(RoundedCornerShape(14.dp)).background(if(active)MaterialTheme.colorScheme.primaryContainer else Color.Transparent),contentAlignment=Alignment.Center){
                        KasifIcon(icons[i],if(active)Green else MaterialTheme.colorScheme.onSurfaceVariant,Modifier.size(21.dp))
                    }
                    Text(label,fontSize=11.sp,lineHeight=13.sp,fontWeight=if(active)FontWeight.Bold else FontWeight.Medium,color=if(active)Green else MaterialTheme.colorScheme.onSurfaceVariant,maxLines=2)
                }
            }
        }
    }
}
