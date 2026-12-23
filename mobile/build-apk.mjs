// Debug APK for direct device testing, automatically signed by Android SDK.
import {buildAndroid} from './android-build.mjs'
buildAndroid({origin:process.argv[2],lanCA:process.env.KASIF_LAN_CA||undefined})
