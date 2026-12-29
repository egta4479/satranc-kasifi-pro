package org.satranckasifi.nativeapp

import org.junit.Assert.*
import org.junit.Test

class TurnTlsTest {
    @Test fun parsesSecureEndpoint(){
        assertEquals(TurnTlsEndpoint("turn.example.org",5349),turnTlsEndpoint("turns:turn.example.org:5349?transport=tcp"))
        assertEquals(TurnTlsEndpoint("31.77.69.123",5349),turnTlsEndpoint("turns:31.77.69.123"))
        assertNull(turnTlsEndpoint("turn:127.0.0.1:3478?transport=tcp"))
    }
    @Test fun rejectsMalformedEndpoint(){
        for(url in listOf("turns:user@turn.example.org","turns:turn.example.org/path","turns:turn.example.org:70000","turns:turn.example.org?transport=udp")){
            assertThrows(IllegalArgumentException::class.java){turnTlsEndpoint(url)}
        }
    }
    @Test fun onlyAcceptsExactAuthenticatedCertificate(){
        val expected=listOf(byteArrayOf(1,2,3))
        assertTrue(matchesTurnCertificate(expected,byteArrayOf(1,2,3)))
        assertFalse(matchesTurnCertificate(expected,byteArrayOf(1,2,4)))
        assertFalse(matchesTurnCertificate(emptyList(),byteArrayOf(1,2,3)))
    }
}
