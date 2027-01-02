package org.satranckasifi.nativeapp

import android.content.Context
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.URL
import javax.net.ssl.HttpsURLConnection

fun json(vararg pairs: Pair<String, Any?>) = JSONObject().apply {
    pairs.forEach { (key, value) -> put(key, value ?: JSONObject.NULL) }
}
fun JSONObject.objects(key: String): List<JSONObject> =
    optJSONArray(key)?.let { a -> (0 until a.length()).mapNotNull { a.optJSONObject(it) } } ?: emptyList()
fun JSONObject.strings(key: String): List<String> =
    optJSONArray(key)?.let { a -> (0 until a.length()).map { a.getString(it) } } ?: emptyList()

class Api(private val origin: String, context:Context) {
    private val vault=SessionVault(context.applicationContext,origin)
    @Volatile private var cookie = vault.load()
    fun hasSession()=cookie.isNotBlank()
    @Synchronized private fun setSession(value:String,expected:String){
        if(cookie!=expected)return
        cookie=value;vault.save(value)
    }
    private val callDevice = java.util.UUID.randomUUID().toString()
    suspend fun request(path: String, body: JSONObject? = null): JSONObject = withContext(Dispatchers.IO) {
        require(path.startsWith("/api/") && !path.contains(".."))
        val connection = URL(origin + path).openConnection() as HttpsURLConnection
        try {
            connection.instanceFollowRedirects = false
            connection.connectTimeout = 12000
            connection.readTimeout = if(body?.optString("op")=="registerStart")28000 else 12000
            connection.setRequestProperty("Accept", "application/json")
            val sent=cookie
            if (sent.isNotEmpty()) connection.setRequestProperty("Cookie", sent)
            if (body != null) {
                connection.requestMethod = "POST"
                connection.setRequestProperty("Origin", origin)
                connection.setRequestProperty("Content-Type", "application/json")
                connection.doOutput = true
                connection.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
            }
            val status = connection.responseCode
            if (status == 401) setSession("",sent)
            val raw = (if (status in 200..299) connection.inputStream else connection.errorStream)
                ?.bufferedReader()?.use { it.readText() } ?: ""
            val result = runCatching { JSONObject(raw) }.getOrElse { json("error" to "Sunucu yanıtı okunamadı ($status).") }
            if (status !in 200..299 || result.has("error"))
                throw ApiError(result.optString("error", "Bağlantı başarısız ($status)."), status, result.optString("code"))
            if (path == "/api/auth") {
                connection.getHeaderField("Set-Cookie")?.substringBefore(';')?.let {
                    if (it.matches(Regex("okul=[a-f0-9]{64}"))) setSession(it,sent)
                    else if (it == "okul=") setSession("",sent)
                }
            }
            result
        } finally { connection.disconnect() }
    }
    suspend fun study(op: String, vararg args: Pair<String, Any?>) = request("/api/native/study", json("op" to op, *args))
    suspend fun play(op: String, vararg args: Pair<String, Any?>) = request("/api/play", json("op" to op, *args).apply { if(op in setOf("chatCall","chatAccept","chatRTC","chatICE","chatRetry","chatReconnect","chatHeartbeat","chatSDP","chatEnd")) put("device",callDevice) })
    // Same authenticated session, not a second sign-in or token in a URL/JavaScript.
    fun attachAcademySession(ready:(Boolean)->Unit) {
        val session=cookie
        if(session.isBlank()){ready(false);return}
        android.webkit.CookieManager.getInstance().setCookie(origin,session+"; Path=/; Secure; HttpOnly; SameSite=Strict"){ok->ready(ok)}
    }
    @Synchronized fun forget() {
        cookie = "";vault.clear()
        android.webkit.CookieManager.getInstance().setCookie(origin,"okul=; Path=/; Max-Age=0; Secure; HttpOnly")
    }
}
class ApiError(message: String, val status: Int, val code: String = ""): Exception(message)
