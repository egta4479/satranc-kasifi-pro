package org.satranckasifi.nativeapp

import org.junit.Assert.*
import org.junit.Test

class PieceThemesTest {
    @Test fun pieceCodesMatchWebCatalog(){
        assertEquals(listOf("wK","wQ","wR","wB","wN","wP","bK","bQ","bR","bB","bN","bP"),
            "KQRBNPkqrbnp".map{pieceAssetCode(it)})
        assertNull(pieceAssetCode('x'))
    }
}
