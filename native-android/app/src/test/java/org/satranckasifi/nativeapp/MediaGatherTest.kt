package org.satranckasifi.nativeapp

import org.junit.Assert.*
import org.junit.Test

class MediaGatherTest {
    @Test fun transientIceGatheringCanRetry(){
        for(code in listOf(0,408,701))assertTrue(retryMediaGather(code))
    }
    @Test fun quotaAuthAndPolicyFailuresAreNotRetried(){
        for(code in listOf(400,401,403,437,440,441,442,486,508))assertFalse(retryMediaGather(code))
    }
}
