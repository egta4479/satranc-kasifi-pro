package org.satranckasifi.nativeapp

import org.junit.Assert.*
import org.junit.Test

class CallContinuityTest {
    @Test fun retriesAreBoundedAndBackOff() {
        assertEquals(2000L,retryDelayMs(0))
        assertEquals(4000L,retryDelayMs(1))
        assertEquals(30000L,retryDelayMs(100))
    }
    @Test fun onlySameAcceptedGenerationCanContinue() {
        assertTrue(sameAcceptedCall("a",2,"a",2,true))
        assertFalse(sameAcceptedCall("a",2,"a",3,true))
        assertFalse(sameAcceptedCall("a",2,"b",2,true))
        assertFalse(sameAcceptedCall("a",2,"a",2,false))
        assertFalse(sameAcceptedCall("a",2,null,2,true))
    }
}
