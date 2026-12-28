package org.satranckasifi.nativeapp
import org.junit.Assert.*
import org.junit.Test
class MatchLayoutSpecTest {
    @Test fun portraitAndLandscapeStayWithinViewport(){
        for((w,h) in listOf(360 to 690,690 to 360,320 to 240,800 to 1200,1200 to 800,0 to 0)){
            val s=MatchLayoutSpec.calculate(w,h,w>h,6,72)
            assertTrue(s.boardWidth in 0..w)
            assertTrue(s.boardHeight in 0..h)
            assertEquals(w,s.panelX+s.panelWidth)
            assertEquals(h,s.panelY+s.panelHeight)
            if(w>h)assertEquals(h,s.boardHeight) else assertEquals(w,s.boardWidth)
        }
    }
    @Test fun phoneLandscapeLeavesRoomForPanel(){
        val s=MatchLayoutSpec.calculate(720,340,true,6,72)
        assertEquals(340,s.boardWidth)
        assertTrue(s.panelWidth>=300)
    }
}
