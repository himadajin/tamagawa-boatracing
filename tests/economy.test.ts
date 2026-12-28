import test from 'node:test'
import assert from 'node:assert/strict'
import { EVOLUTIONS, PARTS, RACE, evenLevels, initialLevels } from '../src/game/balance'
import {
  D,
  affordable,
  buy,
  capabilities,
  distance,
  format,
  offer,
  partName,
  price,
  threshold,
  tier,
  topSpeed,
} from '../src/game/economy'

test('日本語の単位、繰り上がり、無量大数以降の表示', () => {
  assert.equal(format('999'), '999')
  assert.equal(format('10000', true), '1万')
  assert.equal(format('123456789'), '1.235億')
  assert.equal(format('99999999'), '1億')
  for (const [i, unit] of [
    '万',
    '億',
    '兆',
    '京',
    '垓',
    '秭',
    '穣',
    '溝',
    '澗',
    '正',
    '載',
    '極',
    '恒河沙',
    '阿僧祇',
    '那由他',
    '不可思議',
    '無量大数',
  ].entries()) {
    assert.equal(format('1e' + 4 * (i + 1), true), '1' + unit)
  }
  assert.equal(format('1e72'), '1e72')
  assert.equal(format('1.2345e30000'), '1.235e30000')
  assert.equal(distance(new D(2531)), '2.53 km')
  assert.equal(distance(new D('1e130')), '1e127 km')
})

test('単発購入の合計が一括費用に一致し、どのレベルでも値下がりしない', () => {
  for (const part of PARTS) {
    for (const level of [1, 5, 20, 88, 700, 12000]) {
      let singles = new D(0)
      for (let i = 0; i < 10; i++) {
        const value = price(part, level + i)
        assert(value.isPositive() && value.isInteger())
        assert(value.lt(price(part, level + i + 1)))
        singles = singles.add(value)
      }
      assert(singles.eq(price(part, level, 10)))
    }
  }
})
test('所持金ちょうどの最大購入、不足時の拒否、端数の保全', () => {
  const levels = initialLevels(),
    cash = price('motor', 1, 23)
  assert.equal(affordable('motor', 1, cash), 23)
  assert.equal(affordable('motor', 1, cash.sub(1)), 22)
  assert.equal(affordable('motor', 1, new D(1)), 0)
  assert.equal(buy('motor', levels, new D(1), 'max'), null)
  const sale = buy('motor', levels, cash.add(41), 'max')!
  assert.equal(sale.count, 23)
  assert(sale.cash.eq(41))
  assert.deepEqual(sale.levels, { ...initialLevels(), motor: 24 })
  assert.deepEqual(levels, initialLevels())
  const quote = offer('rudder', levels, price('rudder', 1, 10), 10)
  assert.equal(quote.canBuy, true)
  assert.equal(quote.evolves, true)
})

test('進化と次の到達レベルは1000以降も計算できる', () => {
  for (const l of [...EVOLUTIONS.slice(1), 2000, 4000, 8000, 1000 * 2 ** 43]) {
    assert.equal(tier(l - 1) + 1, tier(l))
    assert.equal(threshold(tier(l)), l)
    assert.notEqual(partName('hull', l - 1), partName('hull', l))
  }
})

test('レベルの整数精度を超えるような巨大な所持金でも一括購入後に保存可能なレベルを保つ', () => {
  const levels = initialLevels()
  const cash = new D('1e600000000000000')
  const sale = buy('motor', levels, cash, 'max')!
  assert.equal(sale.to, Number.MAX_SAFE_INTEGER)
  assert.equal(affordable('motor', sale.to, sale.cash), 0)
  assert.equal(buy('motor', sale.levels, sale.cash, 1), null)
  assert.equal(buy('motor', sale.levels, sale.cash, 'max'), null)
})

test('速度計は60 km/hから際限なく伸び、コースの流れは1,100 km/hを超えない', () => {
  assert.equal(topSpeed(1), 60)
  for (const l of [1, 10, 25, 100, 500, 5000, 50000, 500000]) {
    const stats = capabilities(evenLevels(l))
    assert(Object.values(stats).every(Number.isFinite))
    assert(topSpeed(l + 1) > topSpeed(l))
    assert(stats.cruise * 3.6 <= Math.min(topSpeed(l), RACE.flow))
    assert(Math.abs(stats.cruise * stats.scale * 3.6 - topSpeed(l)) < 1e-6)
    const cost = price('motor', l, 184)
    assert.equal(affordable('motor', l, cost), 184)
    assert(cost.isFinite() && cost.isPositive())
  }
})
