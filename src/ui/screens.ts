import { MILESTONES, UPGRADES } from '../game/balance'
import { D, distance, format, yen, price, threshold, tier, partName } from '../game/economy'
import { STAGES } from '../game/stages'
import type { Result } from '../game/race'
import { titles, type Save, type Settings, type newRecords } from '../game/save'
import { fit } from './figures'
import { icon, coin } from './icons'
import { control, garage, launch } from './title'

export function pauseScreen() {
  return `<section class="screen shade"><div class="board compact-board">
    <div class="board-head"><h1>一時停止</h1>${control('settings', '設定', 'settings')}</div>
    <div class="help">左右のドラッグ、← → または A / D で操舵</div>
    <button class="race-btn launch" data-action="resume"><span class="face">${icon('play')}<b>再開する</b></span></button>
    <button class="race-btn secondary" data-action="return"><span class="face">${icon('flag')}<b>賞金を受け取って帰還</b></span></button>
  </div></section>`
}
function row(name: string, value: string, best = false, key = '') {
  return `<div class="stat"><dt>${name}${best ? '<small>BEST</small>' : ''}</dt><dd${key ? ' data-roll="' + key + '"' : ''}>${value}</dd></div>`
}
const causes = { return: '自主帰還', fuel: '燃料切れ', broken: '船体大破', recovered: '前回の賞金' }
type Records = ReturnType<typeof newRecords>
export function nextTarget(save: Save, tanker: boolean, r: Result) {
  const { motor, hull } = save.levels
  const next = threshold(tier(motor) + 1)
  const cash = new D(save.cash)
  if (tanker && hull < 50) return '船体を強化して、タンカーに再挑戦'
  if (price('motor', motor, next - motor).lte(cash)) return partName('motor', next) + 'に進化できる'
  if (r.area === 0 && r.seconds < 30) return '緑の燃料缶を取って、多摩川へ'
  const { shockLevel, wakeLevel } = UPGRADES.hull
  if (hull < shockLevel && hull >= shockLevel - 6) return `船体Lv.${shockLevel}で衝撃波が出る！`
  if (hull >= wakeLevel - 20 && hull < wakeLevel) return `船体Lv.${wakeLevel}で航跡にも破壊力が！`
  if (save.bestArea + 1 < STAGES.length) return '次の水域　' + STAGES[save.bestArea + 1].name
  if (save.bestArea < STAGES.length) return '宇宙の果ての、さらに先へ。'
  return '次は' + (Math.floor(save.bestArea / STAGES.length) + 2) + '周目の多摩川へ'
}
export function resultScreen(r: Result, best: Records, target: string, earnedTitle: string | null) {
  const tenths = Math.floor(r.seconds * 10)
  const two = (n: number) => String(n).padStart(2, '0')
  const elapsed =
    two(Math.floor(tenths / 600)) + ':' + two(Math.floor(tenths / 10) % 60) + '.' + (tenths % 10)
  return `<section class="screen shade report">
    <aside class="run-time"><span>走行時間</span><b>${elapsed}</b></aside>
    <div class="board result" data-action="skip">
    <div class="board-head"><h1>レース結果</h1><div class="reason">${causes[r.reason]}</div>${control('home', 'タイトルに戻る', 'home')}</div>
    <div class="prize">
      <div>獲得賞金 ${best.cash ? '<span class="record">自己ベスト</span>' : ''}</div>
      <div class="jackpot">${coin}<strong data-roll="cash">0</strong></div>
      ${earnedTitle ? `<div class="earned-title">${icon('stripes')}<span>新しい称号</span><b>${earnedTitle}</b></div>` : ''}
    </div>
    <dl>
      ${row('最高速度', '0 km/h', best.speed, 'speed')}
      ${row('走行距離', '0 m', best.distance, 'distance')}
      ${row('転覆させた船', '0 艇', false, 'flips')}
      ${row('最大コンボ', '0', best.combo, 'combo')}
      ${row('到達地点', (r.lap ? r.lap + 1 + '周目　' : '') + STAGES[r.area % STAGES.length].name, best.area)}
    </dl>
    <div class="next-target">${icon('arrows')} ${target}</div>
    <div class="result-acts">${garage()}${launch('再出走')}</div>
  </div></section>`
}
// offsetTop/Left ignore the entrance animation. Recalculate once on
// finishing or reflow, including changes in the safe area or award text.
export function resultView(parent: HTMLElement) {
  const card = parent.querySelector<HTMLElement>('.result')!
  const mode = getComputedStyle(card).getPropertyValue('--finish-layout').trim()
  if (mode === 'side') return { width: card.offsetLeft / parent.clientWidth, height: 1 }
  if (mode === 'top') {
    const room = card.offsetTop
    card.parentElement!.classList.toggle('short', room < 195)
    return { width: 1, height: Math.max(0.115, room / parent.clientHeight) }
  }
}
export function rollResult(parent: HTMLElement, r: Result, start: number) {
  const nodes = Array.from(parent.querySelectorAll<HTMLElement>('[data-roll]'))
  let done = false
  return (now: number) => {
    if (done) return
    const t = Math.max(0, Math.min(1, (now - start) / 1370))
    const k = 1 - (1 - t) ** 3
    for (const node of nodes) {
      switch (node.dataset.roll) {
        case 'cash': {
          const amount = format(r.cash.mul(k).round())
          node.textContent = amount
          node.style.fontSize = fit(amount, 8.9)
          break
        }
        case 'speed':
          node.textContent = format(r.speed.mul(k)) + ' km/h'
          break
        case 'distance':
          node.textContent = distance(r.distance.mul(k))
          break
        case 'combo':
          node.textContent = format(Math.floor(r.combo * k))
          break
        case 'flips':
          node.textContent = format(Math.floor(r.flips * k)) + ' 艇'
          break
      }
    }
    if (t === 1) done = true
  }
}

function rankPanel(save: Save) {
  const list = titles(save)
  const earned = list.filter((row) => row.unlocked).length
  return `<details class="rank">
    <summary>
      ${icon('stripes')}
      <div><span>称号　${earned} / ${list.length}</span><strong>${save.title}</strong></div>
      <div class="rank-list">一覧 ${icon('chevron')}</div>
    </summary>
    <ul>${list
      .map((t) => {
        let how: string
        if ('speed' in t) how = '最高速度 ' + format(t.speed) + ' km/h'
        else if ('fasterThan' in t) how = '光速を超える'
        else if (!t.area) how = '最初の称号'
        else
          how =
            t.area === STAGES.length
              ? '2周目に突入'
              : '水域 ' + String(t.area + 1).padStart(2, '0') + ' に到達'
        return `<li class="${t.unlocked ? 'earned' : ''}">
         <span>${t.unlocked ? icon('done') : '―'}</span>
         <b>${t.unlocked ? t.name : '未獲得'}</b>
         <span>${how}</span>
       </li>`
      })
      .join('')}</ul>
  </details>`
}

export function recordsScreen(save: Save) {
  const next = MILESTONES.find((m) => !save.milestones.includes(m[0]))
  return `<section class="screen shade"><div class="board records">
    <div class="board-head"><h1>${icon('trophy')} 戦績</h1>${control('back', '閉じる', 'close')}</div>
    ${rankPanel(save)}
    <dl>
      ${row('出走回数', format(save.runs) + ' 回')}
      ${row('最高速度', format(save.bestSpeed) + ' km/h')}
      ${row('最長走行距離', distance(new D(save.bestDistance)))}
      ${row('最高獲得賞金', yen(save.bestCash))}
      ${row('最大コンボ', format(save.bestCombo))}
      ${row('累計獲得賞金', yen(save.totalCash))}
      ${row('累計走行距離', distance(new D(save.totalDistance)))}
      ${row('累計転覆数', format(save.totalFlips) + ' 艇')}
      ${row('宇宙の周回数', format(save.laps) + ' 周')}
      ${next ? row('次の速度記録', format(next[0]) + ' km/h') : ''}
    </dl>
    <h2>到達した水域 <span>${Math.min(save.bestArea + 1, STAGES.length)} / ${STAGES.length}</span></h2>
    <ol>${STAGES.map((s, i) => `<li class="${i <= save.bestArea ? 'open' : ''}"><span>${String(i + 1).padStart(2, '0')}</span>${i <= save.bestArea ? s.name : i === save.bestArea + 1 ? s.name : '―'}</li>`).join('')}</ol>
    <button class="race-btn launch" data-action="back"><span class="face"><b>タイトルに戻る</b></span></button>
  </div></section>`
}
function slider(key: string, label: string, value: number, muted: boolean) {
  return `<div class="setting"><label for="${key}">${label}</label>
    <input type="range" id="${key}" min="0" max="100" value="${Math.round(value * 100)}">
    <button class="switch" data-action="mute" data-option="${key === 'music' ? 'muteMusic' : 'muteEffects'}" aria-label="${label}の再生" aria-pressed="${!muted}">${muted ? 'オフ' : 'オン'}</button>
  </div>`
}
function toggle(key: string, label: string, on: boolean) {
  return `<div class="setting"><span>${label}</span><button class="switch" data-action="toggle" data-option="${key}" aria-label="${label}" aria-pressed="${on}">${on ? 'オン' : 'オフ'}</button></div>`
}
export function settingsScreen(s: Settings, paused: boolean, storage: boolean) {
  return `<section class="screen shade"><div class="board settings">
    <div class="board-head"><h1>${icon('settings')} 設定</h1>${control('back', '閉じる', 'close')}</div>
    ${slider('music', 'BGM', s.music, s.muteMusic)}
    ${slider('effects', '効果音', s.effects, s.muteEffects)}
    <div class="setting"><label for="quality">画質</label><select id="quality">
      ${[
        ['auto', '自動'],
        ['high', '高画質'],
        ['medium', '中画質'],
        ['low', '軽量'],
      ]
        .map(
          ([key, value]) =>
            '<option value="' +
            key +
            '" ' +
            (s.quality === key ? 'selected' : '') +
            '>' +
            value +
            '</option>',
        )
        .join('')}
    </select></div>
    <div class="setting"><label for="sensitivity">操舵感度</label><input type="range" id="sensitivity" min="55" max="180" value="${Math.round(s.sensitivity * 100)}"><output for="sensitivity">${Math.round(s.sensitivity * 100)}%</output></div>
    ${toggle('commentary', 'レース実況', s.commentary)}
    ${toggle('reduced', '画面の揺れを抑える', s.reduced)}
    ${
      paused
        ? ''
        : `<h2>セーブデータ</h2><p>${storage ? 'このブラウザに自動保存されます。' : '保存できません。データを書き出してください。'}</p>
      <div class="data-actions"><button data-action="export">書き出す</button><button data-action="import">読み込む</button><input id="upload" type="file" accept=".json,application/json" hidden></div>
      <button class="reset" data-action="reset">データを初期化する</button>`
    }
    <a class="credits" href="${import.meta.env.BASE_URL}licenses/environment.txt" target="_blank" rel="noopener">環境素材とライセンス ${icon('chevron')}</a>
    <button class="race-btn launch" data-action="back"><span class="face"><b>閉じる</b></span></button>
  </div></section>`
}
export function confirmScreen(imported: Save | null) {
  return `<section class="screen shade"><div class="board confirm">
    <h1>${imported ? 'データを読み込みますか？' : 'データを初期化しますか？'}</h1>
    <p>${imported ? '出走' + format(imported.runs) + '回、所持賞金' + yen(imported.cash) + 'のデータで上書きします。' : '賞金・強化・戦績・設定がすべて消えます。'}<br>この操作は取り消せません。</p>
    <div class="data-actions"><button data-action="cancel">キャンセル</button><button class="danger" data-action="confirm">${imported ? '上書きする' : '初期化する'}</button></div>
  </div></section>`
}
