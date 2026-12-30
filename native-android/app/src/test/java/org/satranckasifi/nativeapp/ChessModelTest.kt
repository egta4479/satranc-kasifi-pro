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
    @Test fun edgeCoordinatesOnly(){
        for(black in listOf(false,true)){
            val labels=(0..63).map{ChessModel.edgeLabels(it,black)}
            assertEquals(8,labels.count{it.first!=null})
            assertEquals(8,labels.count{it.second!=null})
            assertEquals(49,labels.count{it.first==null&&it.second==null})
        }
        assertEquals("8",ChessModel.edgeLabels(0,false).first)
        assertEquals("1",ChessModel.edgeLabels(0,true).first)
        assertEquals("a",ChessModel.edgeLabels(56,false).second)
        assertEquals("h",ChessModel.edgeLabels(56,true).second)
    }
    @Test fun lastMoveHighlights(){
        assertEquals(setOf("e2","e4"),ChessModel.changedSquares("4k3/8/8/8/8/8/4P3/4K3 w - - 0 1","4k3/8/8/8/4P3/8/8/4K3 b - - 0 1"))
    }
    @Test fun previewNormalMoveAndCapture(){
        val fen="4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1"
        assertEquals("4k3/8/8/3P4/8/8/8/4K3",ChessModel.previewMove(fen,"e4d5",listOf("e4d5")))
        assertEquals("4k3/8/8/3pP3/8/8/8/4K3",ChessModel.previewMove(fen,"e4e5",listOf("e4e5")))
        assertEquals('P',ChessModel.squares(fen)["e4"])
    }
    @Test fun previewSpecialMoves(){
        assertEquals("4k3/8/3P4/8/8/8/8/4K3",
            ChessModel.previewMove("4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1","e5d6",listOf("e5d6")))
        val castle="4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1"
        assertEquals("4k3/8/8/8/8/8/8/R4RK1",ChessModel.previewMove(castle,"e1g1",listOf("e1g1")))
        assertEquals("4k3/8/8/8/8/8/8/2KR3R",ChessModel.previewMove(castle,"e1c1",listOf("e1c1")))
        assertEquals("N3k3/8/8/8/8/8/8/4K3",
            ChessModel.previewMove("4k3/P7/8/8/8/8/8/4K3 w - - 0 1","a7a8n",listOf("a7a8n")))
        assertEquals("4k3/8/8/8/8/8/8/4K2q",
            ChessModel.previewMove("4k3/8/8/8/8/8/7p/4K3 b - - 0 1","h2h1q",listOf("h2h1q")))
    }
    @Test(expected=IllegalArgumentException::class) fun previewRejectsMoveNotInLegalList(){
        ChessModel.previewMove("4k3/8/8/8/8/8/4P3/4K3 w - - 0 1","e2e5",listOf("e2e4"))
    }
    @Test(expected=IllegalArgumentException::class) fun invalidFen(){ChessModel.squares("invalid")}
}
