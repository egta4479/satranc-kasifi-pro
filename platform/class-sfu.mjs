// Optional central, teacher-only media transport. Never expose server credentials.
import {AccessToken,RoomServiceClient,TrackSource} from 'livekit-server-sdk'
export const SFU_VIEWERS=100
export function createClassSfu(env=process.env,client){
 const {CLASS_SFU_URL:url,CLASS_SFU_API:api,CLASS_SFU_KEY:key,CLASS_SFU_SECRET:secret}=env
 if(![url,api,key,secret].some(Boolean))return null
 if(!url||!api||!key||!secret||secret.length<32)throw Error('CLASS_SFU ayarları eksik.')
 const publicUrl=new URL(url),internal=new URL(api)
 if(publicUrl.protocol!=='wss:'||!['http:','https:'].includes(internal.protocol)||publicUrl.username||publicUrl.password||internal.username||internal.password||publicUrl.search||internal.search)throw Error('SFU adresleri geçersiz.')
 const svc=client||new RoomServiceClient(api,key,secret,{timeout:5})
 const name=id=>'class-'+id
 return {
  async create(id){await svc.createRoom({name:name(id),maxParticipants:SFU_VIEWERS+1,emptyTimeout:30,departureTimeout:10})},
  async token(room,identity,owner){const t=new AccessToken(key,secret,{identity,ttl:'30s'});t.addGrant({room:name(room.id),roomJoin:true,canPublish:owner,canSubscribe:!owner,canPublishData:false,...(owner?{canPublishSources:room.kind==='video'?[TrackSource.CAMERA,TrackSource.MICROPHONE]:[TrackSource.MICROPHONE]}:{})});return {url,token:await t.toJwt()}},
  async list(id){try{return await svc.listParticipants(name(id))}catch(e){if(e.code==='not_found')return [];throw e}},
  async kick(id,identity){try{await svc.removeParticipant(name(id),identity)}catch(e){if(e.code!=='not_found')throw e}},
  async remove(id){try{await svc.deleteRoom(name(id))}catch(e){if(e.code!=='not_found')throw e}}
 }
}
