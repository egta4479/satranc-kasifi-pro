package org.satranckasifi.nativeapp

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/** Only the revocable session token is stored. Password and call consent are never saved. */
internal class SessionVault(context:Context,private val origin:String){
    private val prefs=context.getSharedPreferences("kasif-secure-session-v1",Context.MODE_PRIVATE)
    private val alias="kasif-session-aes-v1"
    private fun key(create:Boolean):SecretKey?{
        val store=KeyStore.getInstance("AndroidKeyStore").apply{load(null)}
        (store.getKey(alias,null) as? SecretKey)?.let{return it}
        if(!create)return null
        return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore").apply{
            init(KeyGenParameterSpec.Builder(alias,KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256).build())
        }.generateKey()
    }
    fun load():String=runCatching{
        val raw=prefs.getString("sealed",null)?:return ""
        val parts=raw.split('.');require(parts.size==2)
        val cipher=Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.DECRYPT_MODE,requireNotNull(key(false)),GCMParameterSpec(128,Base64.decode(parts[0],Base64.NO_WRAP)))
        cipher.updateAAD(origin.toByteArray(Charsets.UTF_8))
        String(cipher.doFinal(Base64.decode(parts[1],Base64.NO_WRAP)),Charsets.UTF_8).also{require(it.matches(Regex("okul=[a-f0-9]{64}")))}
    }.getOrElse{clear();""}
    fun save(token:String){
        if(token.isEmpty()){clear();return}
        runCatching{
            require(token.matches(Regex("okul=[a-f0-9]{64}")))
            val cipher=Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.ENCRYPT_MODE,requireNotNull(key(true)))
            cipher.updateAAD(origin.toByteArray(Charsets.UTF_8))
            val encrypted=cipher.doFinal(token.toByteArray(Charsets.UTF_8))
            check(prefs.edit().putString("sealed",Base64.encodeToString(cipher.iv,Base64.NO_WRAP)+"."+Base64.encodeToString(encrypted,Base64.NO_WRAP)).commit())
        }.onFailure{clear()}
    }
    fun clear(){prefs.edit().remove("sealed").commit()}
}
