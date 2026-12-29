package org.satranckasifi.nativeapp

// Only use the selected candidate pair; an available relay candidate does not mean it is used.
internal data class MediaStat(val id:String,val type:String,val members:Map<String,Any?>)
internal fun selectedMediaPath(stats:Collection<MediaStat>):String {
    val byId=stats.associateBy{it.id}
    val transports=stats.filter{it.type=="transport"&&it.members["selectedCandidatePairId"] is String}
    val pairs=if(transports.isNotEmpty())transports.mapNotNull{byId[it.members["selectedCandidatePairId"] as String]}
        else stats.filter{it.type=="candidate-pair"&&it.members["nominated"]==true&&it.members["state"]=="succeeded"}
    val types=pairs.map{pair->listOf("localCandidateId","remoteCandidateId").map{key->(pair.members[key] as? String)?.let{byId[it]?.members?.get("candidateType")}}}
    val direct=setOf("host","srflx","prflx")
    return when{
        types.any{it.contains("relay")}->"relay"
        types.isNotEmpty()&&types.all{p->p.all{it is String&&it in direct}}->"direct"
        else->"unknown"
    }
}
internal fun mediaPathLabel(path:String)=when(path){
    "relay"->"TURN aktarımı · Sunucu üzerinden"
    "direct"->"Doğrudan bağlantı (P2P)"
    else->"Bağlantı türü belirleniyor…"
}
