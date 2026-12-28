package org.satranckasifi.nativeapp
import org.junit.Assert.*
import org.junit.Test
class ForegroundCallTest {
    @Test fun onlyIncomingAuthorizedRingingRequests(){
        assertTrue(shouldRing("theirs","ringing","audio",true,1000))
        assertTrue(shouldRing("theirs","ringing","video",true,1000))
        assertFalse(shouldRing("mine","ringing","video",true,1000))
        assertFalse(shouldRing("theirs","accepted","video",true,1000))
        assertFalse(shouldRing("theirs","ringing","video",false,1000))
        assertFalse(shouldRing("theirs","ringing","video",true,0))
        assertFalse(shouldRing("theirs","ringing","unknown",true,1000))
    }
}
