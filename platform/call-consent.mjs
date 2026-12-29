// Consent lives only in the current page, and only for the server-acknowledged call.
export function acknowledgedCallConsent(op,result){
 if(op!=='chatCall'&&op!=='chatAccept')return null
 return result?.ok===true&&typeof result.callId==='string'&&result.callId?result.callId:null
}
export function mayAutoJoin(call,consent){
 return !!(call?.status==='accepted'&&consent&&call.id===consent)
}
