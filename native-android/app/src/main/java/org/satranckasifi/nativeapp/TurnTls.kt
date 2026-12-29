package org.satranckasifi.nativeapp

import java.net.InetSocketAddress
import java.net.Socket
import java.net.URI
import java.security.MessageDigest
import javax.net.ssl.SSLSocket
import javax.net.ssl.SSLSocketFactory
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

internal data class TurnTlsEndpoint(val host:String,val port:Int)

/** TURN URIs have no // separator. Only TLS/TCP is supported for this preflight. */
internal fun turnTlsEndpoint(url:String):TurnTlsEndpoint? {
    if(!url.startsWith("turns:"))return null
    val address=url.removePrefix("turns:").substringBefore('?')
    val query=url.substringAfter('?', "")
    require(query.isEmpty()||query=="transport=tcp"){"Desteklenmeyen TURN TLS aktarımı."}
    val u=URI("https://"+address)
    require(u.host!=null&&u.rawUserInfo==null&&u.rawPath.isEmpty()&&u.rawQuery==null&&u.rawFragment==null){"TURN TLS adresi geçersiz."}
    val port=if(u.port==-1)5349 else u.port
    require(port in 1..65535){"TURN TLS portu geçersiz."}
    return TurnTlsEndpoint(u.host.removeSurrounding("[","]"),port)
}

internal fun matchesTurnCertificate(trusted:List<ByteArray>,presented:ByteArray):Boolean =
    trusted.any{MessageDigest.isEqual(it,presented)}

/**
 * Establish a separate, fully authenticated TLS connection with Android's normal trust store
 * and HTTPS hostname verification. The WebRTC callback may accept only the exact leaf
 * certificate authenticated here, never an unverified peer or a globally relaxed policy.
 * Fresh per call so certificate renewal does not require an APK change.
 */
internal suspend fun verifiedTurnCertificates(urls:List<String>):List<ByteArray> = withContext(Dispatchers.IO){
    val endpoints=urls.mapNotNull(::turnTlsEndpoint).distinct()
    val authenticated=mutableListOf<ByteArray>()
    for(endpoint in endpoints){
        Socket().use{tcp->
            tcp.connect(InetSocketAddress(endpoint.host,endpoint.port),6000)
            val factory=SSLSocketFactory.getDefault() as SSLSocketFactory
            (factory.createSocket(tcp,endpoint.host,endpoint.port,true) as SSLSocket).use{tls->
                tls.soTimeout=6000
                tls.sslParameters=tls.sslParameters.apply{endpointIdentificationAlgorithm="HTTPS"}
                tls.startHandshake()
                authenticated.add(tls.session.peerCertificates.first().encoded)
            }
        }
    }
    authenticated
}
