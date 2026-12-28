package org.satranckasifi.nativeapp
import org.junit.Assert.*
import org.junit.Test
class ChessModelTest {
    @Test fun fenAndOrientation() {
        val pieces=ChessModel.squares("4k3/8/8/8/8/8/8/4K3 w - - 0 1")
        assertEquals('K',pieces["e1"]);assertEquals('k',pieces["e8"])
        assertEquals("a8",ChessModel.coordinates(false).first())
        assertEquals("h1",ChessModel.coordinates(true).first())
        assertEquals(64,ChessModel.coordinates(false).distinct().size)
        assertEquals("e1, beyaz şah",ChessModel.label("e1",'K'))
    }
    @Test(expected=IllegalArgumentException::class) fun invalidFen(){ChessModel.squares("invalid")}
}
