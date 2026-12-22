// Redacted diagnostics: no IPs, SDP, account identifiers or media content.
export function summarizeMedia(report){
 const rows=[...report.values()],transport=rows.find(r=>r.type==='transport'&&r.selectedCandidatePairId),pair=transport?report.get(transport.selectedCandidatePairId):rows.find(r=>r.type==='candidate-pair'&&r.nominated&&r.state==='succeeded')
 const candidate=pair&&report.get(pair.localCandidateId)
 const inbound=rows.filter(r=>r.type==='inbound-rtp'&&!r.isRemote)
 return {route:candidate?.candidateType||'unknown',protocol:candidate?.relayProtocol||candidate?.protocol||'unknown',rttMs:Number.isFinite(pair?.currentRoundTripTime)?Math.round(pair.currentRoundTripTime*1000):null,
 audioBytes:inbound.filter(r=>(r.kind||r.mediaType)==='audio').reduce((n,r)=>n+(r.bytesReceived||0),0),
 videoBytes:inbound.filter(r=>(r.kind||r.mediaType)==='video').reduce((n,r)=>n+(r.bytesReceived||0),0),
 packetsLost:inbound.reduce((n,r)=>n+Math.max(0,r.packetsLost||0),0)}
}
