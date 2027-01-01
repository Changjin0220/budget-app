import { emptyMonthly } from './defaults'

// 가계부는 한 해(1~12월)씩 쓰고, 지난 해는 archive[연도] = { monthly, assets } 로 보관함.
// 화면은 항상 state.monthly / state.assets(= settings.year 의 데이터)만 봄.

export const kstYear = (t = Date.now()) => new Date(new Date(t).getTime() + 9 * 3600e3).getUTCFullYear()
const kstMonth = (t) => new Date(new Date(t).getTime() + 9 * 3600e3).getUTCMonth() + 1

function freshAssets(assets) {
  return {
    groups: (assets?.groups || []).map((g) => ({
      ...g, rows: g.rows.map((r) => ({ ...r, values: Array(12).fill('') })),
    })),
  }
}

function fillMonths(monthly) {
  const out = monthly || emptyMonthly()
  for (let i = 1; i <= 12; i++) out[i] = { rows: [], budgets: {}, targets: {}, checklist: [], ...(out[i] || {}) }
  return out
}

// 보고 있는 연도를 바꿈(mutate 안에서 호출). 지금 연도 데이터는 보관함에 넣고, 바꿀 연도는 보관함에서 꺼내거나 새로 만듦.
export function switchYear(d, y) {
  const cur = d.settings.year
  if (!y || y === cur) return
  if (!d.archive) d.archive = {}
  d.archive[cur] = { monthly: d.monthly, assets: d.assets }
  const saved = d.archive[y]
  if (saved) {
    d.monthly = fillMonths(saved.monthly)
    d.assets = saved.assets || freshAssets(d.assets)
    delete d.archive[y]
  } else {
    d.monthly = emptyMonthly()
    d.assets = freshAssets(d.assets)
    // 바로 다음 해로 넘어갈 때는 12월 예산·목표를 1월로 이어받음
    if (y === cur + 1) {
      const dec = d.archive[cur].monthly?.[12] || {}
      d.monthly[1].budgets = { ...(dec.budgets || {}) }
      d.monthly[1].targets = { ...(dec.targets || {}) }
    }
  }
  d.settings.year = y
}

// 새해가 되면 올해로 넘김. 넘기기 전 해의 1월 칸에 잘못 들어간 새해 문자 내역(12월 문자보다 나중 번호)도 옮김.
export function rollToYear(d, nowYear) {
  const from = d.settings.year
  if (!(from < nowYear)) return false
  const smsNo = (r) => (r.source?.startsWith('sms:') ? Number(r.source.slice(4)) : NaN)
  const decMax = Math.max(0, ...(d.monthly[12]?.rows || []).map(smsNo).filter((n) => !isNaN(n)))
  const moved = decMax > 0 && from + 1 === nowYear
    ? (d.monthly[1]?.rows || []).filter((r) => smsNo(r) > decMax) : []
  if (moved.length) {
    const ids = new Set(moved.map((r) => r.id))
    d.monthly[1].rows = d.monthly[1].rows.filter((r) => !ids.has(r.id))
  }
  switchYear(d, nowYear)
  if (moved.length) d.monthly[1].rows.push(...moved)
  return true
}

// 문자 한 건이 몇 년 내역인지: 수신 시각의 연도. 1월에 받은 12월 날짜 문자는 작년.
export function smsYear(receivedAt, month) {
  if (!receivedAt) return null
  const y = kstYear(receivedAt)
  return month === 12 && kstMonth(receivedAt) === 1 ? y - 1 : y
}

// 그 연도의 월별 칸(지금 보는 해면 d.monthly, 아니면 보관함)
export function monthlyOf(d, y) {
  if (!y || y === d.settings.year) return d.monthly
  if (!d.archive) d.archive = {}
  if (!d.archive[y]) d.archive[y] = { monthly: emptyMonthly(), assets: freshAssets(d.assets) }
  d.archive[y].monthly = fillMonths(d.archive[y].monthly)
  return d.archive[y].monthly
}

export function allMonthlies(d) {
  return [d.monthly, ...Object.values(d.archive || {}).map((a) => a.monthly || {})]
}

export function yearOptions(s, nowYear) {
  const set = new Set([s.settings.year, nowYear, ...Object.keys(s.archive || {}).map(Number)])
  return [...set].filter(Boolean).sort((a, b) => b - a)
}
