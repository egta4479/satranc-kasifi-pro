package org.satranckasifi.nativeapp
import org.junit.Assert.*
import org.junit.Test
class MatchMessageNoticeTest{
    @Test fun baselineOwnTimeAndDuplicateSnapshots(){
        val c=MessageCursor()
        val old=IncomingMessage("old",9,"text")
        val fresh=IncomingMessage("new",15,"voice")
        assertTrue(c.observe("g",10,listOf(old)).isEmpty())
        assertEquals(listOf(fresh),c.observe("g",20,listOf(old,fresh)))
        assertTrue(c.observe("g",20,listOf(old,fresh)).isEmpty())
        assertTrue(c.observe("g",18,listOf(fresh)).isEmpty())
        assertTrue(c.observe("other",21,listOf(fresh)).isEmpty())
    }
    @Test fun permissionsAndGenericTitles(){
        assertTrue(permittedMessage("emoji",true,true,false,false))
        assertFalse(permittedMessage("text",true,true,false,true))
        assertFalse(permittedMessage("voice",false,true,true,true))
        assertEquals("Yeni sesli mesaj",messageNoticeTitle(listOf(IncomingMessage("v",1,"voice"))))
    }
}
