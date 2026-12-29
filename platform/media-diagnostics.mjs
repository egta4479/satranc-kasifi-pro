// Redacted diagnostics: no IPs, SDP, account identifiers or media content.
export function mediaPathLabel(path){
 return path==='relay'?'TURN aktarımı · Sunucu üzerinden':path==='direct'?'Doğrudan bağlantı (P2P)':'Bağlantı türü belirleniyor…'
}
export function summarizeMedia(report){
 const rows=[...report.values()],transports=rows.filter(r=>r.type==='transport'&&r.selectedCandidatePairId)
 const pairs=transports.length?transports.map(t=>report.get(t.selectedCandidatePairId)).filter(Boolean):rows.filter(r=>r.type==='candidate-pair'&&r.nominated&&r.state==='succeeded')
 const pair=pairs[0],candidate=pair&&report.get(pair.localCandidateId)
 const types=pairs.map(p=>[report.get(p.localCandidateId)?.candidateType,report.get(p.remoteCandidateId)?.candidateType])
 const directTypes=['host','srflx','prflx']
 const path=types.some(t=>t.includes('relay'))?'relay':types.length&&types.every(t=>t.every(v=>directTypes.includes(v)))?'direct':'unknown'
 const inbound=rows.filter(r=>r.type==='inbound-rtp'&&!r.isRemote)
 return {path,route:candidate?.candidateType||'unknown',protocol:candidate?.relayProtocol||candidate?.protocol||'unknown',rttMs:Number.isFinite(pair?.currentRoundTripTime)?Math.round(pair.currentRoundTripTime*1000):null,
 audioBytes:inbound.filter(r=>(r.kind||r.mediaType)==='audio').reduce((n,r)=>n+(r.bytesReceived||0),0),
 videoBytes:inbound.filter(r=>(r.kind||r.mediaType)==='video').reduce((n,r)=>n+(r.bytesReceived||0),0),
 packetsLost:inbound.reduce((n,r)=>n+Math.max(0,r.packetsLost||0),0)}
}
