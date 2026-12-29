package org.satranckasifi.nativeapp
import org.junit.Assert.*
import org.junit.Test
class MediaRouteTest {
  @Test fun selectedPairOnly(){
    val base=listOf(
      MediaStat("t","transport",mapOf("selectedCandidatePairId" to "p")),
      MediaStat("p","candidate-pair",mapOf("localCandidateId" to "l","remoteCandidateId" to "r")),
      MediaStat("l","local-candidate",mapOf("candidateType" to "srflx")),
      MediaStat("unused","local-candidate",mapOf("candidateType" to "relay"))
    )
    assertEquals("unknown",selectedMediaPath(base))
    assertEquals("direct",selectedMediaPath(base+MediaStat("r","remote-candidate",mapOf("candidateType" to "host"))))
    assertEquals("relay",selectedMediaPath(base+MediaStat("r","remote-candidate",mapOf("candidateType" to "relay"))))
  }
}
