package org.satranckasifi.nativeapp

import org.junit.Assert.*
import org.junit.Test

class AcademyNavigationTest {
    private val origin="https://192.168.0.48:8443"
    @Test fun onlyPersonalEducationDocumentsAreAllowed(){
        assertTrue(academyDocument("$origin/learn/personal/coach6.html#learn",origin))
        assertTrue(academyDocument("$origin/learn/personal/mastery.html",origin))
        assertFalse(academyDocument("$origin/learn/guest/coach6.html",origin))
        assertFalse(academyDocument("$origin/learn/personal/../guest/coach6.html",origin))
        assertFalse(academyDocument("$origin/api/session",origin))
        assertFalse(academyDocument("https://example.org/learn/personal/coach6.html",origin))
        assertFalse(academyDocument("http://192.168.0.48:8443/learn/personal/coach6.html",origin))
        assertFalse(academyDocument("https://192.168.0.48/learn/personal/coach6.html",origin))
        assertFalse(sameAcademyOrigin("https://other@192.168.0.48:8443/",origin))
    }
}
