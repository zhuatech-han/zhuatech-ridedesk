/* 知华科技（上海如静知华信息科技有限公司） · https://www.zhuatech.cn/ · 商业授权微信 zhuatech / zhuatech2 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { initial, change, advance, snapshot, batches } from '../queue.js'
import { loadSite, validateSite } from '../config.js'
const now = Date.parse('2026-12-01T05:00:00Z')
function fixture() {
  const cfg = loadSite(),
    q = initial()
  const act = (op, body = {}, owner = 'a', role = 'admin') =>
    change(
      q,
      {
        op,
        epoch: q.epoch,
        desk: 'A',
        service: 'A',
        version: q.rides.A.version,
        siteVersion: 1,
        agreed: true,
        size: 2,
        ...body,
      },
      owner,
      cfg,
      role,
      now,
    )
  const issue = (size = 2, service = 'A') => {
    act('assist', { size, desk: service, version: q.rides[service].version })
    return q.tickets.at(-1)
  }
  const show = (role = 'guest', owner = 'a') => snapshot(q, owner, role, cfg, now)
  return { cfg, q, act, show, issue }
}
test('整组分轮不跳过队首', () =>
  assert.deepEqual(
    batches(
      [5, 4, 2, 3].map((size) => ({ size })),
      6,
    ).map((r) => r.map((t) => t.size)),
    [[5], [4, 2], [3]],
  ))
test('入场名单不含明日预约', () => {
  const { show, act, issue } = fixture()
  act('take', { day: show().dates[1] })
  const t = issue()
  assert.deepEqual(show('admin').rides.A.next, [t.id])
})
test('须知、日期与人数校验', () => {
  const { act } = fixture()
  for (const obj of [
    { size: 9 },
    { size: 2.1 },
    { size: 0 },
    { agreed: false },
    { day: '1999-10-10' },
    { service: 'Z' },
    { siteVersion: 0 },
  ])
    assert.throws(() => act('take', obj))
})
test('不可操作他人号票', () => {
  const { q, act, show } = fixture()
  act('take')
  assert.equal(show('guest', 'b').tickets.length, 0)
  assert.throws(() => act('cancel', { id: q.tickets[0].id }, 'b'))
})
test('每位访客仅有一张有效票，取消归还额度', () => {
  const { cfg, q, act } = fixture()
  cfg.dailyLimit = 2
  act('take')
  assert.throws(() => act('take', { service: 'B' }))
  assert.throws(() => act('take', {}, 'b'))
  act('cancel', { id: q.tickets[0].id })
  act('take', {}, 'b')
})
test('项目限额按人数核算', () => {
  const { cfg, issue } = fixture()
  cfg.serviceLimits.A = 3
  issue(2)
  assert.throws(() => issue(2))
  issue(3, 'B')
})
test('三组同行按容量分配，已入场不可过号', () => {
  const { act, issue } = fixture()
  const a = issue(7),
    b = issue(4),
    c = issue(2)
  act('next', { id: a.id })
  assert.equal(c.status, 'waiting')
  assert.throws(() => act('done'))
  act('serve', { id: a.id })
  assert.throws(() => act('missed', { id: a.id }))
  act('missed', { id: b.id })
  act('done')
  assert.equal(a.status, 'done')
  assert.equal(b.status, 'missed')
})
test('重呼后旧的确认失效', () => {
  const { act, issue, q } = fixture()
  const { id } = issue()
  act('next', { id })
  const version = q.rides.A.version
  act('recall', { id })
  assert.throws(() => act('missed', { id, version }))
  assert.equal(q.tickets[0].status, 'calling')
})
test('检票员不能跨项目读取和操作', () => {
  const { act, issue, show } = fixture()
  issue(2, 'D')
  assert.equal(show('A').tickets.length, 0)
  assert.throws(() => act('assist', { desk: 'D' }, 'x', 'A'))
})
test('暂停项目阻止新取号和入场，但保留旧号', () => {
  const { act, issue } = fixture()
  const { id } = issue()
  act('pause')
  assert.throws(() => act('next', { id }))
  assert.throws(() => act('take'))
  act('resume')
  act('next', { id })
  act('pause')
  assert.throws(() => act('serve', { id }))
})
test('跨日清理只处理过期的待叫号票', () => {
  const { act, issue, q, show } = fixture()
  const t = issue()
  act('take', { day: show().dates[1] })
  advance(q, now + 86400000)
  assert.equal(t.status, 'missed')
  assert.equal(q.tickets[1].status, 'waiting')
})
test('已完成的本人号票仅能评分一次', () => {
  const { act, q } = fixture()
  act('take')
  const { id } = q.tickets[0]
  act('next', { id })
  act('serve', { id })
  act('done')
  act('rate', { id, rating: 4 })
  assert.throws(() => act('rate', { id, rating: 1 }))
})
test('缩小容量不能破坏已有排队', () => {
  const { cfg, show, issue } = fixture()
  issue(5)
  cfg.seats.A = 4
  assert.throws(() => show())
  cfg.minutes.B = -1
  assert.throws(() => validateSite(cfg))
})
test('大屏号码不泄露访客和票据标识', () => {
  const { act, issue, show } = fixture()
  const { id } = issue()
  act('next', { id })
  assert(!JSON.stringify(show()).includes(id))
  assert.equal(show().rides.A.current[0].code, 'A001')
})
