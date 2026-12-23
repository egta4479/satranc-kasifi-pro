// Production: generate and verify BOTH a signed APK and Play Store AAB.
import {buildAndroid} from './android-build.mjs'
buildAndroid({release:true})
