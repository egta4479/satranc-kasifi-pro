package org.satranckasifi.nativeapp

import org.json.JSONObject

internal data class IncomingMessage(val id:String,val at:Long,val kind:String)

/** Shared by the visible activity and its foreground service. Only newly observed,
 * incoming, permitted messages can alert. Never expose text in a system notification. */
internal class MessageCursor {
    private var gameId=""
    private var watermark=0L
    private var seen=emptySet<String>()
    @Synchronized fun observe(id:String,now:Long,items:List<IncomingMessage>):List<IncomingMessage>{
        if(id.isBlank()||now<=0L)return emptyList()
        if(gameId!=id){gameId=id;watermark=now;seen=items.map{it.id}.toSet();return emptyList()}
        if(now<watermark)return emptyList()
        val fresh=items.filter{it.id !in seen&&it.at>=watermark&&it.at<=now}.distinctBy{it.id}
        seen=items.map{it.id}.toSet();watermark=now
        return fresh
    }
}
internal fun permittedMessage(kind:String,basic:Boolean,preset:Boolean,text:Boolean,voice:Boolean):Boolean=
    basic&&when(kind){"preset","emoji"->preset;"text"->text;"voice"->voice;else->false}

internal fun MessageCursor.observeGame(g:JSONObject?):List<IncomingMessage>{
    if(g==null||g.optString("result").isNotBlank())return emptyList()
    val comm=g.optJSONObject("communication")?:return emptyList()
    val allowed=comm.optJSONObject("allowed")?:return emptyList()
    val incoming=mutableListOf<IncomingMessage>()
    fun add(m:JSONObject,kind:String,id:String){
        if(m.optString("side")!="theirs"||id.isBlank()||!permittedMessage(kind,allowed.optBoolean("basic"),allowed.optBoolean("preset"),allowed.optBoolean("text"),allowed.optBoolean("voice")))return
        incoming.add(IncomingMessage(id,m.optLong("at"),kind))
    }
    comm.objects("messages").forEach{add(it,it.optString("kind"),it.optString("id"))}
    g.objects("messages").forEach{add(it,"preset","preset-"+it.optLong("at")+"-"+it.optString("side")+"-"+it.optString("text"))}
    return observe(g.optString("id"),g.optLong("now"),incoming)
}
internal fun messageNoticeTitle(items:List<IncomingMessage>):String =
    if(items.size>1)"${items.size} yeni maç mesajı" else when(items.firstOrNull()?.kind){
        "voice"->"Yeni sesli mesaj";"emoji"->"Yeni emoji";else->"Yeni maç mesajı"
    }
