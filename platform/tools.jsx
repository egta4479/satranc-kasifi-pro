import {Subscription} from './quality22.jsx'
import {ClassMedia,ClassMediaPolicy} from './class-media.jsx'
import {teacherPlan} from '../lib/teacher-plan.mjs'
import {BoardAppearance,MoveAnnouncement,boardKey} from './board-access.jsx'
import { recommend, weekly, teamScores, evidence, leagueSeason } from '../lib/progress.mjs'
import { useState, useEffect } from 'react'
import { Chess } from '../lib/chess.mjs'
import { ratings, timingReview } from '../lib/ratings.mjs'
import { done, scores, win } from '../lib/school.mjs'
import { library, tasks } from './tasks.mjs'
const pad = (n) => String(n).padStart(2, '0')
const day = (d = new Date()) => [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join('-')
const caption = {
  classroom: 'Canlı ders',
  chatModerate: 'İletişim bildirimi incelemesi',
  license: 'Lisans etkinleştirildi',
  review: 'Hakem incelemesi',
  practice: 'Bireysel çalışma',
  transfer: 'Yöneticilik devredildi',
  create: 'Okul açıldı',
  join: 'Üye katıldı',
  group: 'Sınıf oluşturuldu',
  kid: 'Öğrenci eklendi',
  erase: 'Öğrenci profili silindi',
  invite: 'Davet oluşturuldu',
  revoke: 'Erişim kaldırıldı',
  move: 'Hamle',
  resign: 'Terk',
  result: 'Hakem kararı',
  assign: 'Ödev verildi',
  answer: 'Ödev denemesi',
  event: 'Turnuva oluşturuldu',
  start: 'Tur başladı',
  timeout: 'Süre doldu',
  finish: 'Turnuva kapandı',
  pass: 'Okul daveti',
  team: 'Misafir takım',
}
function Grid({ c, select, selected, highlight = '', reverse = false }) {
  const cells = c
    .board()
    .flat()
    .map((piece, i) => ({ piece, key: 'abcdefgh'[i % 8] + (8 - Math.floor(i / 8)) }))
  if (reverse) cells.reverse()
  const targets = selected ? c.moves({ square: selected, verbose: true }).map((m) => m.to) : []
  return (
    <><div className="board gamegrid" role="group" aria-label="Satranç tahtası. Yön tuşlarıyla gezin.">
      {cells.map(({ piece: p, key }, i) => {
        const sym = p ? 'kqrbnp'.indexOf(p.type) : -1
        const label = p
          ? (p.color === 'w' ? 'beyaz ' : 'siyah ') + ['şah', 'vezir', 'kale', 'fil', 'at', 'piyon'][sym]
          : 'boş'
        return (
          <button
            type="button"
            aria-label={key + ' ' + label +(targets.includes(key)?' · yasal hedef':'')}
            aria-pressed={key===selected}
            onKeyDown={e=>boardKey(e,i)}
            key={key}
            className={
              selected === key
                ? 'sel'
                : targets.includes(key)
                  ? 'dest'
                  : highlight.includes(key)
                    ? 'recent'
                    : (i + Math.floor(i / 8)) % 2
                      ? 'dark'
                      : ''
            }
            onClick={() => select?.(key)}
          >
            <span>{key}</span>
            {p && <span data-kasif-piece={p.color+p.type.toUpperCase()} aria-hidden="true">{'♔♕♖♗♘♙♚♛♜♝♞♟'[sym + (p.color === 'w' ? 0 : 6)]}</span>}
          </button>
        )
      })}
    </div><MoveAnnouncement move={c.history({verbose:true}).at(-1)} count={c.history().length}/><details><summary>Tahta erişilebilirliği</summary><BoardAppearance/></details></>
  )
}
export function Lesson({ task: t, assignment, act, practice }) {
  const [step, P] = useState(0),
    [pick, S] = useState(''),
    [message, M] = useState(''),
    [promotion, Q] = useState('q'),
    [play, A] = useState(false)
  const study = !!t.steps && !assignment,
    complete = step >= t.line.length
  const c = new Chess(t.fen === 'start' ? undefined : t.fen),
    reverse = c.turn() === 'b'
  for (const m of t.line.slice(0, step)) c.move(m)
  useEffect(() => {
    if (!play || complete) {
      if (complete) A(false)
      return
    }
    const id = setTimeout(() => P(step + 1), 1900)
    return () => clearTimeout(id)
  }, [step, play, complete])
  function choose(to) {
    if (complete || study) return
    const m =
      pick &&
      c
        .moves({ square: pick, verbose: true })
        .find((x) => x.to === to && (!x.promotion || x.promotion === promotion))
    if (!m) {
      S(to)
      return
    }
    S('')
    let answer = [...t.line.slice(0, step).filter((_, i) => i % 2 === 0), m.lan]
    const ok = m.lan === t.line[step],
      end = step + 2 >= t.line.length
    if (!assignment && practice && (!ok || end)) act({ op: 'practice', task: t.id, moves: answer })
    if (assignment && (!ok || end)) act({ op: 'answer', assignment: assignment.id, moves: answer })
    if (!ok) {
      M('Bu hamle yasal. Hedefe ulaşmak için başka bir yol dene.')
      return
    }
    M(end ? 'Tebrikler, çalışmayı tamamladın!' : 'Doğru! Rakibin yanıtını tahtada görebilirsin.')
    P(Math.min(step + 2, t.line.length))
  }
  return (
    <section>
      <h2>{t.title}</h2>
      <p aria-live="polite">
        {study
          ? t.steps[step]
          : message || (reverse ? 'Siyah' : 'Beyaz') + ' oynar. Önce taşı, sonra gideceği kareyi seç.'}
      </p>
      <Grid c={c} reverse={reverse} selected={pick} select={choose} highlight={t.line[step - 1]} />
      <div className="line">
        {study ? (
          <>
            <button
              disabled={!step}
              onClick={() => {
                A(false)
                P(step - 1)
              }}
            >
              Geri
            </button>
            <button
              className="primary"
              onClick={() => {
                if (complete) P(0)
                A(!play)
              }}
            >
              {play ? 'Durdur' : 'Oynat'}
            </button>
            <button
              disabled={complete}
              onClick={() => {
                A(false)
                P(step + 1)
              }}
            >
              İleri
            </button>
          </>
        ) : (
          <label>
            Terfi taşı
            <select value={promotion} onChange={(v) => Q(v.target.value)}>
              {['Vezir', 'At', 'Fil', 'Kale'].map((x, i) => (
                <option key={x} value={'qnbr'[i]}>
                  {x}
                </option>
              ))}
            </select>
          </label>
        )}
        <button
          onClick={() => {
            P(0)
            M('')
            S('')
            A(false)
          }}
        >
          Baştan
        </button>
      </div>
      {t.url && <small>Lichess · CC0 · {t.id.slice(2)}</small>}
    </section>
  )
}
function LiveLesson({ s, staff, act, task, onSelect }) {
  const [group, G] = useState(s.groups[0] || '')
  const active = (s.lessons || []).find((x) => !staff || x.id === group)
  const current = active && tasks.get(active.task)
  const c = current && new Chess(current.fen === 'start' ? undefined : current.fen)
  if (c) current.line.slice(0, active.step).forEach((x) => c.move(x))
  const update = (step, end = false) =>
    act({ op: 'classroom', group, step, end, task: active?.task || task.id })
  if (!staff && !active) return null
  return (
    <section className="liveLesson">
      <div className="line">
        <h2>Canlı sınıf</h2>
        {staff && (
          <select aria-label="Canlı ders sınıfı" value={group} onChange={(e) => G(e.target.value)}>
            {s.groups.map((g) => (
              <option key={g}>{g}</option>
            ))}
          </select>
        )}
      </div>
      {active ? (
        <>
          <strong>
            {current.title} · {active.id}
          </strong>
          <Grid c={c} highlight={current.line[active.step - 1]} />
          <p aria-live="polite">{current.steps[active.step]}</p><ClassMedia key={s.id+':'+active.id} school={s.id} group={active.id} staff={staff}/>
          {staff ? (
            <div className="line">
              <button disabled={!active.step} onClick={() => update(active.step - 1)}>
                Geri
              </button>
              <button
                className="primary"
                disabled={active.step === current.line.length}
                onClick={() => update(active.step + 1)}
              >
                Sonraki hamle
              </button>
              <button onClick={() => update(active.step, true)}>Dersi bitir</button>
            </div>
          ) : (
            <button onClick={() => onSelect(current.id)}>Kendi tahtamda çalış</button>
          )}
        </>
      ) : (
        <>
          <p>Seçilen dersin hamlelerini sınıfla paylaş. Öğrenciler Eğitimim ekranındaki canlı sınıf bağlantısından takip edebilir.</p>
          <button className="primary" disabled={!group || !task.steps} onClick={() => update(0)}>
            Canlı dersi başlat
          </button>
        </>
      )}
    </section>
  )
}
function Weekly({ s, kid }) {
  const [week, W] = useState(0)
  const stats = weekly(s, kid, Date.now(), week)
  const after = weekly(s, kid, Date.now(), week + 1)
  const delta = stats.solved - after.solved
  return (
    <div className="weekly">
      <div className="line">
        <h2>Haftalık gelişim</h2>
        <select aria-label="Rapor dönemi" value={week} onChange={(e) => W(+e.target.value)}>
          {[0, 1, 2, 3].map((w) => (
            <option key={w} value={w}>
              {w ? w + ' hafta önce' : 'Son 7 gün'}
            </option>
          ))}
        </select>
      </div>
      <p>
        {stats.studied} çalışma · {stats.solved} çözüm · {stats.first} ilk denemede doğru
      </p>
      <p>
        {stats.games} maçta {stats.wins} galibiyet. Bir önceki haftaya göre{' '}
        {delta === 0
          ? 'çözüm sayısı aynı.'
          : Math.abs(delta) + (delta > 0 ? ' çalışma daha fazla çözüldü.' : ' çalışma daha az çözüldü.')}
      </p>
      <small>Çalışmalar son deneme, maçlar turnuvanın bitiş tarihine göre sayılır.</small>
    </div>
  )
}
function License({ s, act }) {
  return (
    <section>
      <h2>Okul lisansı</h2>
      <p>
        {s.license
          ? s.license.plan +
            ' · ' +
            s.kids.length +
            ' / ' +
            s.license.seats +
            ' öğrenci · Son gün ' +
            s.license.expires
          : 'Henüz lisans tanımlanmamış.'}
      </p>
      <label>
        Okul kimliği
        <input readOnly value={s.id} onFocus={(v) => v.target.select()} />
      </label>
      <form
        onSubmit={(ev) => {
          ev.preventDefault()
          act({ op: 'license', code: new FormData(ev.currentTarget).get('code').trim() })
          ev.currentTarget.reset()
        }}
      >
        <label>
          Etkinleştirme veya yenileme kodu
          <input required name="code" autoComplete="off" />
        </label>
        <button className="primary">Lisansı etkinleştir</button>
      </form>
    </section>
  )
}
export function Recovery() {
  const [code, C] = useState(''),
    [err, F] = useState('')
  return (
    <details>
      <summary>Kurtarma kodunu yenile</summary>
      <p>Mevcut kod iptal edilir. Yeni kodu güvenli bir yere kaydet.</p>
      <form
        onSubmit={async (ev) => {
          ev.preventDefault()
          const data = Object.fromEntries(new FormData(ev.currentTarget))
          ev.currentTarget.reset()
          try {
            let res = await fetch('/api/auth', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ ...data, op: 'rotate' }),
            })
            let d = await res.json()
            if (!res.ok) throw Error(d.error)
            C(d.recovery)
            F('')
          } catch (e) {
            F(e.message)
          }
        }}
      >
        <label>
          Kullanıcı adı
          <input name="handle" autoComplete="username" required />
        </label>
        <label>
          Parola
          <input type="password" name="password" required autoComplete="current-password" />
        </label>
        <button>Kod üret</button>
      </form>
      {err && <p role="alert">{err}</p>}
      {code && (
        <>
          <code>{code}</code>
          <button onClick={() => C('')}>Kaydettim, gizle</button>
        </>
      )}
    </details>
  )
}

function Academy({ s, staff, test, act, initialAssignment='' }) {
  const student=s.me.role==='Oyuncu'&&!test
  const initial=student?(s.assignments||[]).find(x=>x.id===initialAssignment&&x.ids.includes(s.me.kid)&&tasks.has(x.task)):null
  const [find, F] = useState(''),
    [id, T] = useState(initial?.task||(student?'':library[0].id)),
    [aid, H] = useState(initial?.id||''),
    [page, P] = useState(0),
    [kind, K] = useState('ders'), [batch, setBatch] = useState([]), [targetGroup, setTargetGroup] = useState(''), [sending, setSending] = useState(false), [jobFilter,setJobFilter] = useState('all')
  const task = tasks.get(id)||library[0],
    results = library.filter(
      (t) =>
        (kind === 'ders' ? !!t.steps : !t.steps) &&
        t.title.toLocaleLowerCase('tr').includes(find.toLocaleLowerCase('tr')),
    )
  const jobs = s.assignments || [],
    attempts = s.attempts || []
  const assignment = jobs.find((x) => x.id === aid)
  const solved = attempts.some((x) => x.assignment === aid && x.ok)
  const personal = s.me.role === 'Oyuncu' ? recommend(s, s.me.kid, library) : null
  const suggestion=staff&&!test?teacherPlan(s,library,targetGroup):null
  return (
    <div className={'cols'+(student?' student-homework-cols':'')}>
      <div>
        {student&&<section><h2>Ödevlerim</h2><p>Öğretmeninin verdiği çalışmayı seç. Tamamlandığında hesabına kaydedilir.</p>{initialAssignment&&!initial&&<p role="alert">Bu ödev bulunamadı veya artık sana atanmamış.</p>}</section>}
        {!test && (
          <LiveLesson
            {...{ s, staff, act, task }}
            onSelect={(id) => {
              H('')
              T(id)
            }}
          />
        )}
        {personal && !student && (
          <section>
            <h2>Sıradaki çalışman</h2>
            <p>{personal.why}</p>
            <button
              className="primary"
              onClick={() => {
                H(personal.job?.id || '')
                T(personal.task)
              }}
            >
              {tasks.get(personal.task)?.title}
            </button>
          </section>
        )}
        {(!student||id)&&<Lesson
          practice={!!personal && !!task.rating && !attempts.some((x) => x.task === id && x.ok)}
          key={id + aid}
          task={task}
          assignment={assignment}
          act={solved ? () => {} : act}
        />}
        {solved && <p role="status">Ödevin tamamlandı ve kaydedildi.</p>}
        {staff && !test && (
          <section>
            <h2>Ödev hazırla</h2>
            <p>Seçili çalışmayı veya kitaplıktan seçtiğin en fazla 20 çalışmayı aynı sınıfa gönder.</p>
            <div className="line"><button type="button" disabled={batch.includes(id)||batch.length>=20} onClick={()=>setBatch(old=>[...old,id])}>Bu çalışmayı listeye ekle</button><span role="status">{batch.length} çalışma seçildi</span></div>
            {batch.length>0&&<ul>{batch.map(t=><li key={t}>{tasks.get(t)?.title} <button type="button" onClick={()=>setBatch(old=>old.filter(x=>x!==t))} aria-label={tasks.get(t)?.title+' çalışmasını kaldır'}>Kaldır</button></li>)}</ul>}
            <form
              onSubmit={async (ev) => {
                ev.preventDefault();if(sending)return
                const form=Object.fromEntries(new FormData(ev.currentTarget));setSending(true);try{if(await act({ op: 'assign', taskIds:batch.length?batch:[id], ...form }))setBatch([])}finally{setSending(false)}
              }}
            >
              <label>
                Sınıf
                <select name="group" value={targetGroup} onChange={e=>setTargetGroup(e.target.value)}>
                  <option value="">Tüm sınıflar</option>
                  {s.groups.map((g) => (
                    <option key={g}>{g}</option>
                  ))}
                </select>
              </label>
              <label>
                Son gün
                <input
                  type="date"
                  name="due"
                  required
                  min={day()}
                  defaultValue={day(new Date(Date.now() + 604800000))}
                />
              </label>
              {suggestion&&<div><h3>Haftalık çalışma önerisi</h3><p>{suggestion.reason}</p><button type="button" disabled={!suggestion.ids.length} onClick={()=>setBatch([...suggestion.ids])}>Önerilen ders ve bulmacaları seç</button></div>}
              <p>{s.kids.filter(k=>!targetGroup||k.group===targetGroup).length} öğrenciye · {batch.length||1} çalışma</p><button className="primary" disabled={sending||!s.kids.some(k=>!targetGroup||k.group===targetGroup)}>{batch.length>1?"Ödevleri gönder":"Ödevi gönder"}</button>
            </form>
          </section>
        )}
      </div>
      <div>
        <section>
          <h2>{student?'Atanan çalışmalar':'Ödev takibi'}</h2>
          {staff&&!test&&<label>Duruma göre göster<select value={jobFilter} onChange={e=>setJobFilter(e.target.value)}><option value="all">Tüm ödevler</option><option value="pending">Tamamlanmamış ödevler</option><option value="late">Süresi geçen ödevler</option><option value="done">Tamamlanan ödevler</option></select></label>}
          {!jobs.length && (
            <p>{test ? 'Kendi okulunuzda sınıflara ödev verebilirsiniz.' : 'Atanmış ödev yok.'}</p>
          )}
          {jobs.map((x) => {
            const completed=new Set(attempts.filter(a=>a.assignment===x.id&&a.ok).map(a=>a.kid))
            const n=completed.size,done=n>=x.ids.length
            if(staff&&(jobFilter==='done'&&!done||jobFilter==='pending'&&done||jobFilter==='late'&&(done||x.due>=day())))return null
            return (
              <div key={x.id}><button
                key={x.id}
                className="row"
                onClick={() => {
                  H(s.me.role === 'Oyuncu' ? x.id : '')
                  T(x.task)
                  window.scrollTo(0, 0)
                }}
              >
                <span>
                  {tasks.get(x.task).title}
                  <small>
                    {x.due} · {student?(n?'Tamamlandı':'Bekliyor'):n+'/'+x.ids.length+' tamamlandı'}{' '}
                    {x.due < day() && n < x.ids.length ? '· Süresi geçti' : ''}
                  </small>
                </span>
              </button>
              {staff&&!test&&n<x.ids.length&&<details><summary>Tamamlamayan öğrenciler ({x.ids.length-n})</summary><ul>{s.kids.filter(k=>x.ids.includes(k.id)&&!completed.has(k.id)).map(k=><li key={k.id}>{k.name} · {k.group}</li>)}</ul></details>}</div>
            )
          })}
        </section>
        <details open={!student}>
          <summary>Ek çalışma kitaplığı</summary>
          {student&&personal&&<div><p>{personal.why}</p><button onClick={()=>{H(personal.job?.id||'');T(personal.task)}}>Önerilen çalışmayı aç</button></div>}
          <div className="line">
            <button
              className={kind === 'ders' ? 'on' : ''}
              onClick={() => {
                K('ders')
                P(0)
                F('')
              }}
            >
              103 ders
            </button>
            <button
              className={kind === 'soru' ? 'on' : ''}
              onClick={() => {
                K('soru')
                P(0)
                F('')
              }}
            >
              6.000 bulmaca
            </button>
          </div>
          <input
            aria-label="Konu ara"
            placeholder="Başlık veya puan ara"
            value={find}
            onChange={(v) => {
              F(v.target.value)
              P(0)
            }}
          />
          {results.slice(page * 8, page * 8 + 8).map(t => (
            <div key={t.id} className="assignment-choice">
              {staff&&!test&&<label><input type="checkbox" checked={batch.includes(t.id)} disabled={!batch.includes(t.id)&&batch.length>=20} onChange={e=>setBatch(old=>e.target.checked?[...old,t.id]:old.filter(x=>x!==t.id))}/>{t.title}</label>}
              <button type="button" className={'row '+(id===t.id?'chosen':'')} onClick={()=>{H('');T(t.id);window.scrollTo(0,0)}}>{staff&&!test?'Önizle: ':''}{t.title}</button>
            </div>
          ))}
          <div className="line">
            <button disabled={!page} onClick={() => P(page - 1)}>
              Önceki
            </button>
            <small>{results.length} sonuç</small>
            <button disabled={(page + 1) * 8 >= results.length} onClick={() => P(page + 1)}>
              Sonraki
            </button>
          </div>
        </details>
      </div>
    </div>
  )
}
function Progress({ s, staff, admin, act, test }) {
  const [id, I] = useState(''),
    kid = s.kids.find((x) => x.id === id) || s.kids[0]
  if (!kid) return <section>Önce bir öğrenci ekleyin.</section>
  const jobs = (s.assignments || []).filter((x) => x.ids.includes(kid.id)),
    answers = (s.attempts || []).filter((x) => x.kid === kid.id && x.assignment)
  const ok = answers.filter((x) => x.ok).length,
    first = answers.filter((x) => x.ok && x.tries === 1).length
  const events = s.events.filter((e) => e.players.some((x) => x.id === kid.id) && done(e))
  const rating = ratings(events).find((x) => x.id === kid.id)
  const badges = [
    ok && 'İlk çözüm',
    first >= 5 && 'Beş isabet',
    events.length && 'Turnuva deneyimi',
    rating?.games >= 10 && 'On maç',
  ].filter(Boolean)
  if(s.me.role==='Oyuncu')return <section><h2>Ödevlerimdeki gelişim</h2><p>{ok} / {jobs.length} ödev tamamlandı.</p><progress max={jobs.length||1} value={ok} aria-label="Tamamlanan ödevler"/><p>Son 7 günde {answers.filter(x=>x.ok&&Date.now()-x.stamp<604800000).length} ödev tamamladın.</p>{badges.map(b=><span className="badge" key={b}>★ {b}</span>)}</section>
  return (
    <section>
      <div className="line">
        <h2>{staff ? 'Öğrenci gelişimi' : s.me.role === 'Veli' ? 'Veli raporu' : 'Gelişimim'}</h2>
        <select aria-label="Öğrenci seç" value={kid.id} onChange={(v) => I(v.target.value)}>
          {s.kids.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </select>
        <button onClick={() => print()}>Raporu yazdır</button>
      </div>
      <h1>
        {kid.name} · {kid.group}
      </h1>
      <p>
        {jobs.length} ödevden {ok} tanesi tamamlandı. İlk denemede doğru yanıt sayısı {first}.
      </p>
      <progress max={jobs.length || 1} value={ok} />
      <p>
        Haftalık hedef · Son 7 günde {answers.filter((x) => x.ok && Date.now() - x.stamp < 604800000).length}{' '}
        / 3 ödev
      </p>
      {badges.map((b) => (
        <span className="badge" key={b}>
          ★ {b}
        </span>
      ))}
      {s.me.role==='Veli'&&!test&&<ClassMediaPolicy school={s.id}/>}<details open={staff}><summary>Ödev ve turnuva ayrıntıları</summary><table>
        <thead>
          <tr>
            <th>Konu</th>
            <th>Son gün</th>
            <th>Deneme</th>
            <th>Durum</th>
          </tr>
        </thead>
        <tbody>
          {jobs.map((j) => {
            let a = answers.find((x) => x.assignment === j.id)
            return (
              <tr key={j.id}>
                <td>{tasks.get(j.task).title}</td>
                <td>{j.due}</td>
                <td>{a?.tries || 0}</td>
                <td>{a?.ok ? 'Tamamlandı' : a ? 'Tekrar çalış' : 'Bekliyor'}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <Weekly s={s} kid={kid.id} />
      <h2>Turnuva geçmişi</h2>
      <p>
        {events.length} turnuva · {rating?.games || 0} maç · Elo {Math.round(rating?.elo || 1500)} · Glicko-2{' '}
        {Math.round(rating?.rating || 1500)}
      </p>
      {events.map((e) => (
        <p key={e.id}>
          {e.name} · {scores(e).find((x) => x.id === kid.id).pts} puan
        </p>
      ))}
      </details>{admin && !test && (
        <button
          className="danger"
          onClick={() =>
            confirm(
              kid.name +
                ' profili, ödev kayıtları ve üyelik bağlantıları silinecek. Sonuçlar anonim kalacak. Bu işlem geri alınamaz. Devam edilsin mi?',
            ) && act({ op: 'erase', kid: kid.id })
          }
        >
          Profili sil ve sonuçları anonimleştir
        </button>
      )}
    </section>
  )
}
function Seasons({ s, staff }) {
  const [season, S] = useState(''),
    events = s.events.filter((e) => !season || season === e.season)
  return (
    <section>
      <div className="line">
        <h2>Sezon sıralaması</h2>
        <select aria-label="Sezon seç" value={season} onChange={(v) => S(v.target.value)}>
          <option value="">Tüm sezonlar</option>
          {[...new Set(s.events.map((x) => x.season))].filter(Boolean).map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </div>
      <p>
        Tamamlanan turnuvalar üzerinden hesaplanan kulüp puanları. Başlangıç 1500. Her turnuva bir
        değerlendirme dönemidir. RD azaldıkça puan daha güvenilir olur.
      </p>
      <table>
        <thead>
          <tr>
            <th>Oyuncu</th>
            <th>Maç</th>
            <th>Elo</th>
            <th>Glicko-2</th>
            <th>RD</th>
          </tr>
        </thead>
        <tbody>
          {ratings(events)
            .filter((x) => staff || x.id === s.me.kid)
            .map((x) => (
              <tr key={x.id}>
                <td>{x.name}</td>
                <td>{x.games}</td>
                <td>{Math.round(x.elo)}</td>
                <td>{Math.round(x.rating)}</td>
                <td>{Math.round(x.rd)}</td>
              </tr>
            ))}
        </tbody>
      </table>
      {staff&&<section><h2>Okullar arası ligler</h2><p>Ev sahibi olduğunuz tamamlanmış liglerin okul bazında sonuçları. Aynı okul içi maçlar takım puanına eklenmez.</p>{leagueSeason(events,s.name).length?<table><thead><tr><th>Okul</th><th>Lig</th><th>Maç</th><th>Puan</th><th>Puan oranı</th></tr></thead><tbody>{leagueSeason(events,s.name).map(t=><tr key={t.name}><td>{t.name}</td><td>{t.events}</td><td>{t.played}</td><td>{t.pts}</td><td>%{Math.round(t.pts/t.played*100)}</td></tr>)}</tbody></table>:<p>Bu sezonda tamamlanmış okullar arası lig yok.</p>}</section>}
      {!staff && <p>Bu görünüm yalnızca katıldığın turnuvaları hesaba katar.</p>}
    </section>
  )
}
function Manage({ s, act, test }) {
  if (test) return <section>Okullar arası davetler ve işlem geçmişi kendi okulunuzda kullanılabilir.</section>
  return (
    <>
      <License s={s} act={act} /><Subscription school={s.id}/><ClassMediaPolicy school={s.id}/>
      <section>
        <h2>Okullar arası turnuvaya katıl</h2>
        <p>
          Ev sahibi yalnızca okul adınızı ve sıra numaralarını görür. Numaralar aşağıdaki seçim sırasına göre
          verilir. Eşleşmeleri ev sahibi yönetir.
        </p>
        <form
          onSubmit={(v) => {
            v.preventDefault()
            let f = new FormData(v.currentTarget)
            act({ op: 'team', code: f.get('code').trim(), ids: f.getAll('ids') })
          }}
        >
          <label>
            Ev sahibinin davet kodu
            <input required name="code" />
          </label>
          <div className="pick">
            {s.kids.map((x) => (
              <label className="check" key={x.id}>
                <input type="checkbox" name="ids" value={x.id} />
                {x.name}
              </label>
            ))}
          </div>
          <button className="primary">Takımı kaydet</button>
        </form>
      </section>
      <section>
        <h2>Yönetici değişikliği</h2>
        <p>Yetki devredildiğinde öğretmen olursunuz ve bekleyen tüm davetler iptal edilir.</p>
        {s.members
          .filter((m) => m.role === 'Öğretmen')
          .map((m) => (
            <button
              key={m.id}
              onClick={() =>
                confirm(m.name + ' okulun yeni yöneticisi olacak. Devam edilsin mi?') &&
                act({ op: 'transfer', member: m.id })
              }
            >
              {m.name} adlı öğretmene devret
            </button>
          ))}
      </section>
      <section>
        <h2>İşlem geçmişi</h2>
        <p>Son 120 işlem</p>
        {s.audit.map((x, i) => (
          <div className="row" key={i}>
            <span>
              <b>{caption[x.op] || x.op}</b> ·{' '}
              {s.members.find((m) => m.id === x.actor)?.name ||
                (['Saat', 'Misafir okul'].includes(x.actor) ? x.actor : 'Eski üye')}
              <small>
                {new Date(x.stamp).toLocaleString('tr-TR')} ·{' '}
                {s.events.find((e) => e.id === x.detail.event)?.name}{' '}
                {x.detail.table ? ' · Tur ' + x.detail.round + ' / Masa ' + x.detail.table : ''}{' '}
                {x.detail.before} {x.detail.after ? '→ ' + x.detail.after : ''}
              </small>
            </span>
          </div>
        ))}
      </section>
    </>
  )
}
export function Account() {
  const [err, F] = useState('')
  async function erase(ev) {
    ev.preventDefault()
    if (!confirm('Tüm okullardaki üyeliklerin ve giriş hesabın kalıcı olarak silinsin mi?')) return
    try {
      const res = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ op: 'delete', password: new FormData(ev.currentTarget).get('password') }),
      })
      if (!res.ok) throw Error((await res.json()).error)
      sessionStorage.clear()
      localStorage.removeItem('kasif-active')
      location.reload()
    } catch (e) {
      F(e.message)
    }
  }
  return (
    <details>
      <summary>Hesap ve gizlilik</summary>
      <p>
        Hesabı silmek tüm üyelikleri kaldırır. Okulun tuttuğu öğrenci profili ve ders kayıtları için okul
        yöneticisi Gelişim ekranından ayrıca silme işlemi yapabilir.
      </p>
      <form onSubmit={erase}>
        <label>
          Mevcut parola
          <input type="password" name="password" required autoComplete="current-password" />
        </label>
        <button className="danger">Giriş hesabımı sil</button>
      </form>
      {err && <p role="alert">{err}</p>}
    </details>
  )
}
export function SchoolTools(props) {
  const [notification, N] = useState(globalThis.Notification?.permission)
  return (
    <>
      {props.logged && props.page === 6 && props.s.me.role !== 'Oyuncu' && (
        <>
          <Recovery />
          <Account />
        </>
      )}
      {!props.test && notification === 'default' && (
        <button onClick={async () => N(await Notification.requestPermission())}>
          Uygulama açıkken yeni tur ve ödev bildirimlerini etkinleştir
        </button>
      )}
      {props.page === 5 ? (
        <Academy {...props} />
      ) : props.page === 6 ? (
        <Progress {...props} />
      ) : props.page === 7 ? (
        <Seasons {...props} />
      ) : (
        <Manage {...props} />
      )}
    </>
  )
}
function MatchReport({ moves, show, game, staff }) {
  const replay = new Chess()
  const choices = moves.map((m) => {
    const n = replay.moves().length
    replay.move(m)
    return n
  })
  const [active, A] = useState(false),
    [data, D] = useState([]),
    [err, F] = useState('')
  useEffect(() => {
    if (!active) return
    let worker = new Worker('/stockfish.js'),
      i = 0,
      points,
      timer
    function fail() {
      F('Analiz durdu. Yeniden deneyin.')
      A(false)
    }
    function step() {
      clearTimeout(timer)
      timer = setTimeout(fail, 20000)
      points = null
      worker.postMessage('position startpos' + (i ? ' moves ' + moves.slice(0, i).join(' ') : ''))
      worker.postMessage('go depth 10')
    }
    worker.onerror = fail
    worker.onmessage = ({ data: line }) => {
      if (line === 'uciok') worker.postMessage('isready')
      if (line === 'readyok') step()
      const match = line.match(/score (cp|mate) (-?\d+)/)
      if (match) points = match[1] === 'cp' ? Number(match[2]) : Number(match[2]) > 0 ? 10000 : -10000
      if (line.startsWith('bestmove')) {
        const best = line.split(' ')[1],
          point = points
        D((list) => [...list, { best, point }])
        if (++i <= moves.length) step()
        else A(false)
      }
    }
    timer = setTimeout(fail, 20000)
    worker.postMessage('uci')
    return () => {
      clearTimeout(timer)
      worker.terminate()
    }
  }, [active])
  return (
    <div>
      <button
        onClick={() => {
          if (!active) {
            D([])
            F('')
          }
          A(!active)
        }}
      >
        {active ? 'Durdur · ' + data.length + ' / ' + (moves.length + 1) : 'Tüm maçı analiz et'}
      </button>
      {err && <p role="alert">{err}</p>}
      {data.length > moves.length && (
        <>
          <h2>Maç raporu</h2>
          {[0, 1].map((side) => {
            const items = moves
              .map((m, i) => ({
                m,
                i,
                best: data[i].best,
                loss: Math.max(0, data[i].point + data[i + 1].point),
              }))
              .filter((x) => x.i % 2 === side)
            const losses = items.filter((x) => x.loss >= 150)
            const report = evidence(
              items.map((x) => ({ ...x, legal: choices[x.i], ms: game.spent?.[x.i] })),
              side,
            )
            return (
              <div key={side}>
                <p>
                  <b>{side ? 'Siyah' : 'Beyaz'}</b> · {items.length} hamlede{' '}
                  {items.filter((x) => x.best === x.m).length} motor tercihiyle eşleşme · {losses.length}{' '}
                  kritik hamle
                </p>
                {staff && (
                  <small>
                    {report.enough
                      ? 'Açılış sonrası ' +
                        report.count +
                        ' kararda ' +
                        report.matches +
                        ' motor eşleşmesi. Ortanca süre ' +
                        (report.typical / 1000).toFixed(1) +
                        ' sn. ' +
                        (report.inspect
                          ? 'Süre düzeni ve yüksek eşleşme birlikte görüldü. Hakem inceleyebilir.'
                          : '')
                      : 'Zaman ve motor karşılaştırması için yeterli karar yok.'}
                  </small>
                )}
                {losses.map((x) => (
                  <button className="notation" key={x.i} onClick={() => show(x.i)}>
                    {Math.floor(x.i / 2) + 1}. {x.m} → {x.best}
                  </button>
                ))}
              </div>
            )
          })}
          <small>
            Derinlik 10. Kritik eşik 1,5 piyon. Motorla aynı hamleyi yapmak tek başına hile kanıtı değildir.
          </small>
        </>
      )}
    </div>
  )
}
export function Analysis({ game, staff }) {
  const [ply, P] = useState(0),
    [report, R] = useState(null),
    [busy, B] = useState(false),
    [err, F] = useState('')
  const c = new Chess(),
    moves = game.moves.map((x) => c.move(x).lan)
  const board = new Chess()
  moves.slice(0, ply).forEach((x) => board.move(x))
  useEffect(() => {
    if (!busy) return
    const worker = new Worker('/stockfish.js')
    let pos = ply,
      result = {},
      timer,
      finished = false
    const fail = () => {
      if (!finished) {
        F('Motor başlatılamadı. Bağlantıyı kontrol edin.')
        B(false)
      }
    }
    worker.onerror = fail
    function analyze() {
      clearTimeout(timer)
      timer = setTimeout(fail, 20000)
      worker.postMessage('position startpos' + (pos ? ' moves ' + moves.slice(0, pos).join(' ') : ''))
      worker.postMessage('go depth 12')
    }
    worker.onmessage = ({ data }) => {
      if (data === 'uciok') {
        worker.postMessage('isready')
        return
      }
      if (data === 'readyok') {
        analyze()
        return
      }
      const score = data.match(/score (cp|mate) (-?\d+)/)
      if (score) result[pos] = score[1] === 'cp' ? Number(score[2]) : Number(score[2]) > 0 ? 10000 : -10000
      if (data.startsWith('bestmove')) {
        if (pos === ply) {
          result.best = data.split(' ')[1]
          if (pos < moves.length) {
            pos++
            analyze()
            return
          }
        }
        finished = true
        R(result)
        B(false)
      }
    }
    timer = setTimeout(fail, 20000)
    worker.postMessage('uci')
    return () => {
      clearTimeout(timer)
      worker.terminate()
    }
  }, [busy, ply])
  const show = (i) => {
    P(i)
    B(false)
    R(null)
    F('')
  }
  const loss = report && Number.isFinite(report[ply + 1]) ? Math.max(0, report[ply] + report[ply + 1]) : null
  return (
    <div>
      <Grid c={board} highlight={moves[ply - 1]} />
      <div className="line">
        <button disabled={!ply} onClick={() => show(ply - 1)}>
          ← Geri
        </button>
        <b>
          {ply} / {moves.length}
        </b>
        <button disabled={ply === moves.length} onClick={() => show(ply + 1)}>
          İleri →
        </button>
      </div>
      <p>
        {game.moves.map((x, i) => (
          <button className="notation" key={i} onClick={() => show(i + 1)}>
            {i % 2 ? '' : i / 2 + 1 + '. '}
            {x}
          </button>
        ))}
      </p>
      {ply < moves.length && (
        <button
          className="primary"
          disabled={busy}
          onClick={() => {
            F('')
            B(true)
          }}
        >
          {busy ? 'İnceleniyor…' : 'Stockfish ile bu hamleyi incele'}
        </button>
      )}
      {err && <p role="alert">{err}</p>}
      {report && (
        <p>
          Oynanan hamle <b>{moves[ply]}</b> · Motor önerisi <b>{report.best}</b>.{' '}
          {loss !== null &&
            (loss > 5000
              ? 'Mat olasılığı değişti.'
              : loss > 150
                ? 'Bu hamlede yaklaşık ' +
                  (loss / 100).toFixed(1) +
                  ' piyon değerinde avantaj kaybı var. Rakibin tehdidini incele.'
                : 'Tahmini kayıp ' + (loss / 100).toFixed(2) + ' piyon.')}
        </p>
      )}
      <MatchReport moves={moves} show={show} staff={staff} game={game} />
      <small>Stockfish.js 17.1 · Derinlik 12 · Sonuçlar yaklaşık değerlerdir.</small>
      <a href="/Copying.txt">GPL lisansı</a>
      <a href="https://github.com/nmrugg/stockfish.js">Motor kaynak kodu ↗</a>
    </div>
  )
}
export function GameTools({ s, e, admin, staff, test, act, champion }) {
  const [record, R] = useState(''),
    [person, P] = useState(''),[screening,Screening]=useState(null)
  const invite = s.passes?.find((x) => x.event === e.id)
  const games = e.rounds
    .flat()
    .filter((g) => g.moves.length && g.result && (staff || [g.a, g.b].includes(s.me.kid)))
  const match = games.find((x) => x.id === record)
  const name = (id) => e.players.find((p) => p.id === id)?.name
  const player = e.players.find((p) => p.id === person)
  const winners =
    e.type === 'Eleme' && done(e)
      ? [win(e.rounds.at(-1)[0])]
      : scores(e)
          .filter((x, i, t) => x.pts === t[0].pts && x.bh === t[0].bh && x.wins === t[0].wins)
          .map((x) => x.id)
  return (
    <>
      {e.type === 'Lig' && e.players.some((p) => p.team) && staff && (
        <details open>
          <summary>Okullar arası takım puanları</summary>
          <p>Yalnız farklı okulların karşılaşmaları sayılır. Galibiyet 1, beraberlik yarım puan getirir.</p>
          {teamScores(e, s.name).map((x) => (
            <div className="row" key={x.name}>
              <b>{x.name}</b> {x.played} maç · {x.pts} puan
            </div>
          ))}
        </details>
      )}
      {admin && !test && (!e.online||e.type==='Lig') && !e.rounds.length && (
        <details>
          <summary>Başka okul davet et</summary>
          <p>
            Bir okul için tek kullanımlık kod oluşturun. Misafir okulun yöneticisi kodu Yönetim ekranında
            kullanabilir.
          </p>
          {invite ? (
            <input readOnly aria-label="Okul daveti" onFocus={(x) => x.target.select()} value={invite.code} />
          ) : (
            <button onClick={() => act({ op: 'pass', event: e.id })}>Davet kodu oluştur</button>
          )}
        </details>
      )}
      {staff && games.length>0 && (
        <details>
          <summary>Hakem incelemesi</summary>
          <p>
            İlk 16 yarım hamle ve üçten az yasal seçeneği olan konumlar dışarıda tutulur. En az 15 kararın süreleri belirgin şekilde birbirine yakınsa yalnızca insan incelemesi için gösterilir.
            Bu tek başına hile kanıtı değildir ve yaptırım uygulanmaz.
          </p>
          <button onClick={()=>Screening(games.slice(-100).flatMap(g=>timingReview(g).filter(x=>x.inspect).map(x=>({g,x}))))}>Son 100 tamamlanmış maçı tara</button>
          {screening!==null&&!screening.length&&<p>Bu taramada süre göstergesi oluşmadı.</p>}
          {screening?.map(({g,x}) => (
              <p key={g.id + x.id}>
                {name(x.id)} · {name(g.a)} – {name(g.b)} · {x.count} karar · Ortanca {(x.typical/1000).toFixed(1)} sn · {x.near} yakın süre
              </p>
          ))}
        </details>
      )}
      {done(e) && games.length > 0 && (
        <details>
          <summary>Maç tekrarı ve analiz</summary>
          <select aria-label="Maç seç" value={record} onChange={(v) => R(v.target.value)}>
            <option value="">Maç seç</option>
            {games.map((g) => (
              <option key={g.id} value={g.id}>
                {name(g.a)} – {name(g.b)} · {g.result}
              </option>
            ))}
          </select>
          {match && <Analysis key={record} game={match} staff={staff} />}
          {match && staff && !test && (
            <div className="line">
              <b>Hakem kaydı · {s.reviews?.find((x) => x.id === match.id)?.status || 'İnceleme yok'}</b>
              {['inceleniyor', 'kapatıldı'].map((status) => (
                <button
                  key={status}
                  onClick={() => {
                    const i = e.rounds.findIndex((r) => r.includes(match))
                    act({
                      op: 'review',
                      event: e.id,
                      index: e.rounds[i].indexOf(match),
                      round: i + 1,
                      status,
                    })
                  }}
                >
                  {status === 'inceleniyor' ? 'İncelemeye al' : 'İncelemeyi kapat'}
                </button>
              ))}
            </div>
          )}
        </details>
      )}
      {champion && (
        <details>
          <summary>Katılım ve başarı belgeleri</summary>
          <div className="line">
            <select aria-label="Belge alacak oyuncu" value={person} onChange={(v) => P(v.target.value)}>
              <option value="">Oyuncu seç</option>
              {e.players
                .filter((p) => staff || p.id === s.me.kid)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
            </select>
            {player && (
              <button
                onClick={() => {
                  document.body.classList.add('certificate')
                  window.print()
                  document.body.classList.remove('certificate')
                }}
              >
                Yazdır / PDF
              </button>
            )}
          </div>
          {player && (
            <article className="award">
              <strong>{s.name}</strong>
              <h1>{winners.includes(person) ? 'Başarı' : 'Katılım'} Belgesi</h1>
              <h2>{player.name}</h2>
              <p>
                {e.name} turnuvasına {winners.includes(person) ? 'katılarak birincilik kazandı.' : 'katıldı.'}
              </p>
              <small>
                {e.season} · {e.type} · {e.limit} tur {test ? ' · ÖRNEK' : ''}
              </small>
            </article>
          )}
        </details>
      )}
    </>
  )
}
