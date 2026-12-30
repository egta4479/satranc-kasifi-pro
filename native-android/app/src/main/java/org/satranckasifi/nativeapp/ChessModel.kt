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
    // Display-only projection of a move already present in the server's legal move list.
    // The server remains authoritative for the full FEN, move history and game outcome.
    fun previewMove(fen: String, move: String, legal: List<String>): String {
        require(move in legal && move.matches(Regex("[a-h][1-8][a-h][1-8][qrbn]?")))
        val pieces = squares(fen).toMutableMap()
        val from = move.substring(0, 2)
        val to = move.substring(2, 4)
        val piece = requireNotNull(pieces.remove(from))
        // En passant removes the pawn beside the moving pawn, not on its destination.
        if (piece.lowercaseChar() == 'p' && from[0] != to[0] && to !in pieces) {
            pieces.remove("${to[0]}${from[1]}")
        }
        // Standard chess castling also moves the rook.
        if (piece.lowercaseChar() == 'k' && kotlin.math.abs(from[0] - to[0]) == 2) {
            val kingSide = to[0] > from[0]
            val rookFrom = "${if (kingSide) 'h' else 'a'}${from[1]}"
            val rookTo = "${if (kingSide) 'f' else 'd'}${from[1]}"
            pieces[rookTo] = requireNotNull(pieces.remove(rookFrom))
        }
        pieces[to] = if (move.length == 5) {
            if (piece.isUpperCase()) move.last().uppercaseChar() else move.last()
        } else piece
        // Only board placement is needed by Board; do not fabricate FEN metadata.
        return (8 downTo 1).joinToString("/") { rank ->
            buildString {
                var empty = 0
                for (file in 'a'..'h') {
                    val p = pieces["$file$rank"]
                    if (p == null) empty++ else {
                        if (empty > 0) { append(empty); empty = 0 }
                        append(p)
                    }
                }
                if (empty > 0) append(empty)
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
