package org.satranckasifi.nativeapp
import org.json.JSONObject

internal fun JSONObject.activeGames():List<JSONObject> =
    if(has("activeGames"))objects("activeGames") else listOfNotNull(optJSONObject("active"))
internal fun JSONObject.canStart(control:String,rated:Boolean=false,opponent:String?=null):Boolean{
    val games=activeGames()
    if(opponent!=null&&games.any{g->(if(g.optString("side")=="w")g.optJSONObject("black") else g.optJSONObject("white"))?.optString("id")==opponent})return false
    return if(control=="free"&&!rated)games.size<optInt("maxFreeGames",8)&&games.all{it.optString("control")=="free"&&!it.optBoolean("rated")} else games.isEmpty()
}
