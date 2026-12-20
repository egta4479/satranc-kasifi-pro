// Account creation and school admission run in the same database transaction.
export const invitationPattern = /^[a-f0-9-]{36}\.[a-f0-9-]{36}$/i
export const admissionRoles = ['Oyuncu', 'Öğretmen', 'Veli']
export function normalizeAdmission(a) {
  if (a.admission == null) return null // existing clients remain compatible
  if (!['register','login'].includes(a.op)) throw Error('Okul işlemi için giriş yapın veya hesap oluşturun.')
  const b = a.admission
  if (b.kind === 'personal') {
    if (a.op === 'register' && b.adultConfirmed !== true) throw Error('Hesap oluşturmak için yetişkin onayı gerekir.')
    return null
  }
  const name = typeof b.name === 'string' ? b.name.trim() : ''
  if (name.length < 2 || name.length > 54) throw Error('2–54 karakterlik bir takma ad girin.')
  if (b.kind === 'create') {
    if (b.adultConfirmed !== true) throw Error('Okul oluşturma yetkinizi onaylayın.')
    const schoolName = typeof b.schoolName === 'string' ? b.schoolName.trim() : ''
    if (schoolName.length < 2 || schoolName.length > 54) throw Error('Okul adı 2–54 karakter olmalıdır.')
    return {op:'create',name:schoolName,nick:name}
  }
  if (b.kind !== 'join' || !admissionRoles.includes(b.role)) throw Error('Geçerli bir üyelik yolu seçin.')
  const code = typeof b.code === 'string' ? b.code.trim().toLowerCase() : ''
  if (!invitationPattern.test(code)) throw Error('Davet kodunu eksiksiz girin.')
  if (b.adultConfirmed !== true) throw Error('Katılım için yetişkin onayı gerekir.')
  return {op:'join',code,name,expectedRole:b.role}
}
export function invitationLink(origin, invite) {
  return origin + '/#' + new URLSearchParams({invite:invite.code,role:invite.role}).toString()
}
export function parseInvitation(hash) {
  const p = new URLSearchParams(hash.replace(/^#/, ''))
  const code = p.get('invite')?.trim().toLowerCase()
  const role = p.get('role')
  return invitationPattern.test(code || '') && admissionRoles.includes(role) ? {code,role} : null
}
