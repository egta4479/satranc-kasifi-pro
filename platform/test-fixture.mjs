// Test/benchmark fixtures only. Never imported by the application server or client.
import {pinMode} from './access.mjs'
export async function fixtureAccount(state,id,mode='student',createSchool=false){
 await state.stmt('INSERT INTO accounts VALUES(?,?,?,?) ON CONFLICT(id) DO NOTHING').run(id,'fixture-'+id,'fixture','fixture')
 await pinMode(state.db,id,mode,createSchool)
}
// Older protocol tests exercise already-provisioned identities; dedicated access tests
// separately exercise production registration and verify that account modes cannot change.
export async function fixtureMode(state,id,mode,createSchool=false){
 await state.stmt('UPDATE account_modes SET mode=?,create_school=? WHERE account=?').run(mode,Number(createSchool),id)
}
