package org.satranckasifi.nativeapp

import android.content.Context
import android.graphics.BitmapFactory
import android.util.LruCache
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import org.json.JSONArray

internal const val CLASSIC_THEME="classic"
internal val LocalPieceTheme=staticCompositionLocalOf{CLASSIC_THEME}
internal fun pieceAssetCode(piece:Char):String?=
    if(piece.uppercaseChar() in "KQRBNP") (if(piece.isUpperCase())"w" else "b")+piece.uppercaseChar() else null

private data class PieceTheme(val id:String,val name:String,val description:String,val author:String,val licenseFile:String)
private fun catalog(context:Context):List<PieceTheme> = context.assets.open("piece-themes/catalog.json").bufferedReader().use{
    val data=JSONArray(it.readText())
    List(data.length()){i->data.getJSONObject(i).let{t->PieceTheme(t.getString("id"),t.getString("name"),t.getString("description"),t.optString("author"),t.optString("licenseFile"))}}
}
private val images=LruCache<String,ImageBitmap>(24)
private fun pieceImage(context:Context,theme:String,piece:Char):ImageBitmap?{
    val code=pieceAssetCode(piece)?:return null
    if(!theme.matches(Regex("[a-z-]+")))return null
    val path="piece-themes/$theme/$code.png"
    images.get(path)?.let{return it}
    return runCatching{
        context.assets.open(path).use{BitmapFactory.decodeStream(it)?.asImageBitmap()}?.also{images.put(path,it)}
    }.getOrNull()
}
@Composable
internal fun ThemedPiece(piece:Char,modifier:Modifier=Modifier,theme:String=LocalPieceTheme.current){
    val context=LocalContext.current
    val bitmap=remember(context,theme,piece){if(theme==CLASSIC_THEME)null else pieceImage(context,theme,piece)}
    if(bitmap==null)ClassicPiece(piece,modifier)
    else Image(bitmap,contentDescription=null,modifier=modifier)
}

@Composable
private fun ThemePreview(theme:String){
    Column(Modifier.fillMaxWidth().padding(vertical=6.dp)){
        listOf("kqrbnp","KQRBNP").forEachIndexed{rank,pieces->
            Row(Modifier.fillMaxWidth()){pieces.forEachIndexed{file,piece->
                Box(Modifier.weight(1f).aspectRatio(1f)
                    .background(if((rank+file)%2==0)Color(0xFFEDF2D4) else Color(0xFF80A98E)),
                    contentAlignment=Alignment.Center){ThemedPiece(piece,Modifier.fillMaxSize(.9f),theme)}
            }}
        }
    }
}

@Composable
internal fun PieceThemePicker(m:KasifModel){
    val context=LocalContext.current
    val themes=remember(context){runCatching{catalog(context)}.getOrDefault(emptyList())}
    var open by rememberSaveable{mutableStateOf(false)}
    var selected by rememberSaveable{mutableStateOf(CLASSIC_THEME)}
    var licenseOpen by rememberSaveable{mutableStateOf(false)}
    var loading by remember{mutableStateOf(false)}
    var loaded by remember{mutableStateOf(false)}
    var saving by remember{mutableStateOf(false)}
    var fault by remember{mutableStateOf("")}
    var refresh by remember{mutableIntStateOf(0)}
    val current=themes.find{it.id==m.pieceTheme}
    OutlinedButton(onClick={open=true;selected=m.pieceTheme;licenseOpen=false;fault="";loaded=false;refresh++}){
        Text("Taş teması"+(current?.let{" · "+it.name}?:""))
    }
    if(open){
        LaunchedEffect(refresh){
            loading=true;loaded=false
            try{
                val response=m.api.request("/api/piece-theme")
                if(!response.optBoolean("logged"))throw IllegalStateException("Önce hesabına giriş yap.")
                val theme=response.optString("theme",CLASSIC_THEME)
                m.pieceTheme=themes.find{it.id==theme}?.id?:CLASSIC_THEME
                selected=m.pieceTheme;loaded=true;fault=""
            }catch(e:CancellationException){throw e}
            catch(e:Exception){fault=e.message?:"Taş teması okunamadı."}
            finally{loading=false}
        }
        val choice=themes.find{it.id==selected}
        val license=remember(licenseOpen,choice){
            if(!licenseOpen||choice==null||choice.licenseFile.isBlank())""
            else runCatching{context.assets.open("piece-themes/"+choice.id+"/"+choice.licenseFile).bufferedReader().use{it.readText()}}.getOrDefault("Lisans okunamadı.")
        }
        val scope=rememberCoroutineScope()
        AlertDialog(onDismissRequest={if(!saving)open=false},title={Text(if(licenseOpen)"Lisans ve tasarım" else "Taş teması")},text={
            Column(Modifier.heightIn(max=420.dp).verticalScroll(rememberScrollState()),verticalArrangement=Arrangement.spacedBy(4.dp)){
                if(licenseOpen)Text(license,style=MaterialTheme.typography.bodySmall)
                else{
                    Text("Önizle, seç ve kaydet. Tercihin web sürümünde de geçerli.")
                    if(loading||saving)LinearProgressIndicator(Modifier.fillMaxWidth())
                    if(themes.isEmpty())Text("Taş görselleri bulunamadı.",color=MaterialTheme.colorScheme.error)
                    ThemePreview(selected)
                    Column(Modifier.selectableGroup()){
                        themes.forEach{theme->
                            Row(Modifier.fillMaxWidth().heightIn(min=52.dp).selectable(selected==theme.id,enabled=loaded&&!saving,role=Role.RadioButton,onClick={selected=theme.id}),verticalAlignment=Alignment.CenterVertically){
                                RadioButton(selected==theme.id,onClick=null,enabled=loaded&&!saving)
                                Spacer(Modifier.width(10.dp))
                                Column(Modifier.weight(1f)){Text(theme.name);Text(theme.description,style=MaterialTheme.typography.bodySmall,color=MaterialTheme.colorScheme.onSurfaceVariant)}
                            }
                        }
                    }
                    choice?.takeIf{it.licenseFile.isNotBlank()}?.let{
                        Text(it.author,style=MaterialTheme.typography.bodySmall)
                        TextButton(onClick={licenseOpen=true}){Text("Lisans ve tasarım bilgisi")}
                    }
                    if(fault.isNotBlank()){Text(fault,color=MaterialTheme.colorScheme.error);if(!loaded)TextButton(onClick={refresh++}){Text("Yeniden dene")}}
                }
            }
        },confirmButton={
            if(licenseOpen)TextButton(onClick={licenseOpen=false}){Text("Geri")}
            else Button(enabled=loaded&&!saving&&choice!=null,onClick={
                val theme=selected
                scope.launch{
                    saving=true;fault=""
                    try{
                        val result=m.api.request("/api/piece-theme",json("theme" to theme))
                        if(result.optString("theme")!=theme)throw IllegalStateException("Tema kaydedilemedi.")
                        m.pieceTheme=theme;open=false
                    }catch(e:CancellationException){throw e}
                    catch(e:Exception){fault=e.message?:"Tema kaydedilemedi."}
                    finally{saving=false}
                }
            }){Text("Kaydet")}
        },dismissButton={if(!licenseOpen)TextButton(enabled=!saving,onClick={open=false}){Text("Vazgeç")}})
    }
}
