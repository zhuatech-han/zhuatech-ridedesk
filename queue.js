/* 知华科技（上海如静知华信息科技有限公司） · https://www.zhuatech.cn/ · 商业授权微信 zhuatech / zhuatech2 */
import { randomUUID } from 'node:crypto'

const calendar = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' })
const dates = (now) => Array.from({ length: 7 }, (_, i) => calendar.format(now + i * 86400000))
const codes = ['A', 'B', 'C', 'D']
const people = (list) => list.reduce((n, t) => n + t.size, 0)
const active = (t) => t.status === 'waiting' || t.status === 'calling'
const guard = (ok, message) => {
  if (!ok) throw Error(message)
}
const floor = (cfg, k) => Math.min(cfg.seats[k], 8)

/** 初始化各项目独立的序号、轮次和开放状态。https://www.zhuatech.cn/ 微信 zhuatech / zhuatech2 */
export function initial() {
  return {
    epoch: randomUUID(),
    revision: 0,
    tickets: [],
    rides: Object.fromEntries(codes.map((k) => [k, { open: true, seq: 0, round: 0, version: 0 }])),
  }
}

/** 划分完整同行组，不拆组，也不允许小组跳过队首。https://www.zhuatech.cn/ 微信 zhuatech / zhuatech2 */
export function batches(queue, seats) {
  const result = []
  let remaining = 0
  for (const group of queue) {
    guard(group.size <= seats, '每轮容量不能小于已排队的同行人数')
    if (remaining < group.size) {
      result.push([])
      remaining = seats
    }
    result.at(-1).push(group)
    remaining -= group.size
  }
  return result
}

/** 跨日自动结束未叫号的历史预约，保留已开始入场的轮次供人工核对。https://www.zhuatech.cn/ 微信 zhuatech / zhuatech2 */
export function advance(q, now = Date.now()) {
  let changed = false
  const today = calendar.format(now)
  for (const t of q.tickets)
    if (t.day < today && t.status === 'waiting') {
      t.status = 'missed'
      t.end = now
      q.rides[t.service].version++
      changed = true
    }
  if (changed) q.revision++
  return changed
}

function availability(q, cfg, k, day) {
  const valid = q.tickets.filter((t) => t.day === day && t.status !== 'cancelled')
  return Math.min(
    floor(cfg, k),
    cfg.dailyLimit ? cfg.dailyLimit - people(valid) : 8,
    cfg.serviceLimits[k] ? cfg.serviceLimits[k] - people(valid.filter((t) => t.service === k)) : 8,
  )
}
const waiting = (q, k, day) =>
  q.tickets.filter((t) => t.service === k && t.status === 'waiting' && t.day === day)
const called = (q, k) => q.tickets.filter((t) => t.service === k && t.status === 'calling')

/** 逐组校验入场口、版本和状态，整轮操作在同一次事务中提交。https://www.zhuatech.cn/ 微信 zhuatech / zhuatech2 */
export function change(q, body, owner, cfg, role, now = Date.now()) {
  const { op, id, desk } = body
  const days = dates(now),
    day = body.day ?? days[0]
  const own = ['cancel', 'rate'].includes(op)
  const issue = ['take', 'assist'].includes(op)
  const t = q.tickets.find((x) => x.id === id)
  guard(body.epoch === q.epoch, '队列已更新，请刷新')
  if (own) guard(owner && t?.owner === owner, '找不到本人号码')
  const k = own ? t.service : op === 'take' ? body.service : desk
  guard(codes.includes(k), '请选择项目')
  const ride = q.rides[k]
  if (!own && op !== 'take') guard(role === 'admin' || role === k, '无权操作该项目')
  if (issue || op === 'next') guard(body.siteVersion === cfg.version, '园区设置已变更，请重新核对')
  if (issue) {
    guard(days.includes(day), '请选择七天内的日期')
    guard(ride.open, '项目已暂停')
    guard(Number.isInteger(body.size) && body.size >= 1 && body.size <= floor(cfg, k), '请核对同行人数')
    if (op === 'take') {
      guard(owner && body.agreed === true, '请先阅读排队须知')
      guard(!q.tickets.some((x) => x.owner === owner && active(x)), '已有排队号码，请查看进度')
    } else guard(body.version === ride.version, '队列已变化，请重新确认')
    guard(availability(q, cfg, k, day) >= body.size, '当日剩余名额不足')
    q.tickets.push({
      id: randomUUID(),
      service: k,
      owner: op === 'take' ? owner : null,
      day,
      at: now,
      code: k + String(++ride.seq).padStart(3, '0'),
      size: body.size,
      status: 'waiting',
      calls: 0,
    })
  } else if (op === 'cancel') {
    guard(t.status === 'waiting', '当前状态不能取消')
    t.status = 'cancelled'
    t.end = now
  } else if (op === 'rate') {
    guard(
      t.status === 'done' &&
        !t.rating &&
        Number.isInteger(body.rating) &&
        body.rating >= 1 &&
        body.rating <= 5,
      '无法提交评分',
    )
    t.rating = body.rating
  } else {
    guard(body.version === ride.version, '本轮已更新，请重新核对')
    const current = called(q, k)
    if (op === 'pause' || op === 'resume') {
      guard(ride.open === (op === 'pause'), '项目状态已变更')
      ride.open = op === 'resume'
    } else if (op === 'next') {
      guard(ride.open && !current.length, '请检查项目状态和上一轮')
      const list = batches(waiting(q, k, days[0]), cfg.seats[k])[0]
      guard(list && list[0].id === id, '本轮名单已更新')
      ride.round++
      for (const x of list)
        Object.assign(x, {
          desk: k,
          round: ride.round,
          status: 'calling',
          called: now,
          firstCalled: now,
          calls: 1,
        })
    } else if (op === 'done') {
      guard(current.length && current.every((x) => x.started), '请先核对全部同行组')
      for (const x of current) {
        x.status = 'done'
        x.end = now
      }
    } else {
      guard(t && current.includes(t) && !t.started, '请重新核对入场状态')
      if (op === 'missed') {
        t.status = 'missed'
        t.end = now
      } else if (op === 'serve') {
        guard(ride.open, '暂停期间不能入场')
        t.started = now
      } else if (op === 'recall') {
        guard(ride.open, '暂停期间不能重呼')
        t.called = now
        t.calls++
      } else throw Error('不支持的操作')
    }
  }
  q.revision++
  if (op !== 'rate') ride.version++
  return q
}

/** 返回各日人数、待入场公开号码和本人的完整记录。工作人员只能读取所分配项目的名单。https://www.zhuatech.cn/ 微信 zhuatech / zhuatech2 */
export function snapshot(q, owner, role, cfg, now = Date.now()) {
  const days = dates(now),
    rides = {}
  for (const k of codes) {
    const r = q.rides[k],
      current = called(q, k)
    const staff = role === 'admin' || role === k
    const seats = cfg.seats[k]
    guard(people(current) <= seats, '容量不能小于本轮人数')
    const schedule = days.map((day) => {
      const line = waiting(q, k, day),
        rounds = batches(line, seats)
      return {
        day,
        groups: line.length,
        people: people(line),
        remaining: Math.max(0, availability(q, cfg, k, day)),
        rounds: rounds.length,
        free: rounds.length ? seats - people(rounds.at(-1)) : 0,
      }
    })
    rides[k] = {
      open: r.open,
      round: r.round,
      version: r.version,
      schedule,
      current: current.map((x) => ({
        code: x.code,
        boarded: !!x.started,
        calls: x.calls,
        called: x.called,
      })),
      next: staff ? (batches(waiting(q, k, days[0]), seats)[0] || []).map((x) => x.id) : [],
    }
  }
  const tickets = []
  for (const { owner: key, ...t } of q.tickets) {
    const mine = !!owner && key === owner
    if (!mine && role !== 'admin' && role !== t.service) continue
    if (mine && t.status === 'waiting') {
      const line = waiting(q, t.service, t.day)
      const pos = line.findIndex((x) => x.id === t.id)
      t.ahead = people(line.slice(0, pos))
      t.turn = batches(line, cfg.seats[t.service]).findIndex((row) => row.some((x) => x.id === t.id)) + 1
    }
    tickets.push({ ...t, mine })
  }
  return { epoch: q.epoch, revision: q.revision, site: cfg, dates: days, rides, tickets, role }
}
