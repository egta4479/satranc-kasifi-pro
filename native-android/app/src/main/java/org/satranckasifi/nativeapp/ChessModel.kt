package org.satranckasifi.nativeapp

object ChessModel {
    fun squares(fen: String): Map<String, Char> {
        val rows = fen.substringBefore(' ').split('/')
        require(rows.size == 8)
        return buildMap {
            rows.forEachIndexed { row, rank ->
                var file = 0
                rank.forEach { p ->
                    if (p in '1'..'8') file += p.digitToInt()
                    else {
                        require(p in "KQRBNPkqrbnp" && file in 0..7)
                        put("${'a' + file}${8 - row}", p)
                        file++
                    }
                }
                require(file == 8)
            }
        }
    }
    fun coordinates(black: Boolean): List<String> =
        (if (black) 1..8 else 8 downTo 1).flatMap { rank ->
            (if (black) 'h' downTo 'a' else 'a'..'h').map { "$it$rank" }
        }
    fun edgeLabels(index:Int,black:Boolean):Pair<String?,String?> {
        require(index in 0..63)
        val square=coordinates(black)[index]
        return (if(index%8==0)square[1].toString() else null) to (if(index/8==7)square[0].toString() else null)
    }
    fun changedSquares(before:String,after:String):Set<String> {
        val a=squares(before);val b=squares(after)
        return (a.keys+b.keys).filter{a[it]!=b[it]}.toSet()
    }
    fun name(p: Char?) = when(p?.lowercaseChar()) {
        'k' -> "şah"; 'q' -> "vezir"; 'r' -> "kale"; 'b' -> "fil"; 'n' -> "at"; 'p' -> "piyon"; else -> ""
    }
    fun label(square: String, p: Char?) =
        if (p == null) "$square, boş" else "$square, ${if(p.isUpperCase()) "beyaz" else "siyah"} ${name(p)}"
}
