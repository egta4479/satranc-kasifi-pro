package org.satranckasifi.nativeapp

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp

internal val KasifInk = Color(0xFF1B3031)
internal val KasifGold = Color(0xFFE9B969)
internal val KasifForest = Color(0xFF173E3B)
internal val KasifMint = Color(0xFFE1F1E9)
internal val KasifPaper = Color(0xFFF5F7F4)
internal val KasifLine = Color(0xFFD9E2DE)
internal val KasifMuted = Color(0xFF526B68)

@Composable
internal fun SectionTitle(title:String,subtitle:String?=null){
    Column(verticalArrangement=Arrangement.spacedBy(3.dp)){
        Text(title,style=MaterialTheme.typography.titleLarge)
        if(!subtitle.isNullOrBlank())Text(subtitle,style=MaterialTheme.typography.bodySmall,color=MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

@Composable
internal fun KasifPanel(modifier:Modifier=Modifier,content:@Composable ColumnScope.()->Unit){
    Surface(modifier=modifier.fillMaxWidth(),color=MaterialTheme.colorScheme.surface,shape=MaterialTheme.shapes.large,
        border=androidx.compose.foundation.BorderStroke(1.dp,MaterialTheme.colorScheme.outlineVariant)){
        Column(Modifier.padding(16.dp),verticalArrangement=Arrangement.spacedBy(10.dp),content=content)
    }
}

@Composable
internal fun IconTile(index:Int,modifier:Modifier=Modifier,accent:Color=KasifMint,tint:Color=Green){
    Box(modifier.size(48.dp).clip(RoundedCornerShape(14.dp)).background(accent),contentAlignment=Alignment.Center){
        KasifIcon(index,tint,Modifier.size(24.dp).clearAndSetSemantics{})
    }
}

@Composable
internal fun FeatureCard(title:String,description:String,index:Int,onClick:()->Unit,modifier:Modifier=Modifier){
    OutlinedCard(onClick=onClick,modifier=modifier.fillMaxWidth(),shape=MaterialTheme.shapes.large,
        colors=CardDefaults.outlinedCardColors(containerColor=MaterialTheme.colorScheme.surface),
        border=androidx.compose.foundation.BorderStroke(1.dp,MaterialTheme.colorScheme.outlineVariant)){
        Column(Modifier.padding(16.dp),verticalArrangement=Arrangement.spacedBy(10.dp)){
            Row(Modifier.fillMaxWidth(),verticalAlignment=Alignment.CenterVertically){
                IconTile(index,accent=when(index){2->Color(0xFFF8EDDA);3->Color(0xFFEAE8F6);else->KasifMint},tint=when(index){2->Color(0xFF835B21);3->Color(0xFF574A8C);else->Green})
                Spacer(Modifier.weight(1f))
                Text("↗",color=KasifMuted,style=MaterialTheme.typography.titleLarge,modifier=Modifier.clearAndSetSemantics{})
            }
            Text(title,style=MaterialTheme.typography.titleMedium)
            Text(description,style=MaterialTheme.typography.bodySmall,color=MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

@Composable
internal fun FeatureRow(title:String,description:String,index:Int,onClick:()->Unit,modifier:Modifier=Modifier){
    OutlinedCard(onClick=onClick,modifier=modifier.fillMaxWidth(),shape=MaterialTheme.shapes.large,
        colors=CardDefaults.outlinedCardColors(containerColor=MaterialTheme.colorScheme.surface),
        border=androidx.compose.foundation.BorderStroke(1.dp,MaterialTheme.colorScheme.outlineVariant)){
        Row(Modifier.padding(14.dp),verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(12.dp)){
            IconTile(index)
            Column(Modifier.weight(1f),verticalArrangement=Arrangement.spacedBy(3.dp)){
                Text(title,style=MaterialTheme.typography.titleMedium)
                Text(description,style=MaterialTheme.typography.bodySmall,color=MaterialTheme.colorScheme.onSurfaceVariant)
            }
            Text("›",style=MaterialTheme.typography.headlineSmall,color=Green,modifier=Modifier.clearAndSetSemantics{})
        }
    }
}

/** Decorative chess artwork uses the existing piece set, not a bitmap or a font-sized control. */
@Composable
internal fun KnightArtwork(modifier:Modifier=Modifier){
    Box(modifier.clearAndSetSemantics{},contentAlignment=Alignment.Center){
        Canvas(Modifier.fillMaxSize()){
            val d=size.minDimension
            val mid=Offset(size.width*.5f,size.height*.52f)
            for(r in listOf(.46f,.36f,.26f))drawCircle(Color.White.copy(alpha=.095f),d*r,mid,style=Stroke(1.dp.toPx()))
            val cell=d/6
            for(y in 0..3)for(x in 0..3)if((x+y)%2==0)
                drawRect(Color.White.copy(alpha=.065f),Offset(mid.x-2*cell+x*cell,mid.y-2*cell+y*cell),Size(cell,cell))
            drawCircle(KasifGold.copy(alpha=.9f),d*.018f,Offset(mid.x-d*.33f,mid.y-d*.31f))
            drawCircle(KasifGold.copy(alpha=.6f),d*.012f,Offset(mid.x+d*.36f,mid.y+d*.21f))
        }
        Box(Modifier.fillMaxSize(.61f).clip(CircleShape).background(Color(0xFFF0E6CD)),contentAlignment=Alignment.Center){
            ClassicPiece('N',Modifier.fillMaxSize(.78f))
        }
    }
}

@Composable
internal fun LearningHero(title:String,description:String,action:String,onClick:()->Unit,modifier:Modifier=Modifier){
    BoxWithConstraints(modifier.fillMaxWidth().clip(MaterialTheme.shapes.extraLarge)
        .background(Brush.linearGradient(listOf(KasifForest,Color(0xFF22554C),Color(0xFF287765))))){
        val artworkWidth=minOf(162.dp,maxWidth*.32f)
        val compact=maxWidth<310.dp||LocalDensity.current.fontScale>1.25f
        Row(Modifier.fillMaxWidth().padding(20.dp),verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(12.dp)){
            Column(Modifier.weight(1f),verticalArrangement=Arrangement.spacedBy(10.dp)){
                Text(title,style=MaterialTheme.typography.headlineSmall,color=Color.White)
                Text(description,color=Color(0xFFE1F2E9),style=MaterialTheme.typography.bodyMedium)
                Button(onClick=onClick,colors=ButtonDefaults.buttonColors(containerColor=KasifGold,contentColor=KasifInk),
                    modifier=Modifier.heightIn(min=48.dp),shape=RoundedCornerShape(14.dp)){Text(action)}
            }
            if(!compact)KnightArtwork(Modifier.width(artworkWidth).aspectRatio(1f))
        }
    }
}

@Composable
internal fun MetricCard(label:String,value:String,index:Int,modifier:Modifier=Modifier){
    Surface(modifier,shape=MaterialTheme.shapes.large,color=MaterialTheme.colorScheme.surface,
        border=androidx.compose.foundation.BorderStroke(1.dp,MaterialTheme.colorScheme.outlineVariant)){
        Column(Modifier.padding(14.dp),verticalArrangement=Arrangement.spacedBy(6.dp)){
            KasifIcon(index,Green,Modifier.size(22.dp).clearAndSetSemantics{})
            Text(value,style=MaterialTheme.typography.headlineSmall,fontWeight=FontWeight.Bold,color=KasifInk)
            Text(label,style=MaterialTheme.typography.bodySmall,color=KasifMuted)
        }
    }
}
