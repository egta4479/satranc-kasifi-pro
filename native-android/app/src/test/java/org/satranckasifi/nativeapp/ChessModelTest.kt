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
    @Test(expected=IllegalArgumentException::class) fun invalidFen(){ChessModel.squares("invalid")}
}
