import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { buildRecommendedTransfers } from '../transfer-optimizer.mjs';

const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');

function sourceOfFunction(name, nextMarker) {
    const start = html.indexOf(`function ${name}(`);
    assert.notEqual(start, -1, `Missing ${name} in index.html`);
    const end = nextMarker
        ? html.indexOf(nextMarker, start)
        : html.indexOf('\n        }', start) + 10;
    assert.notEqual(end, -1, `Could not find end of ${name}`);
    return html.slice(start, end).trim();
}

const parseDecimalAmount = new Function(`${sourceOfFunction('parseDecimalAmount')}; return parseDecimalAmount;`)();
const hasInvalidDecimalAmount = new Function(
    'parseDecimalAmount',
    `${sourceOfFunction('hasInvalidDecimalAmount')}; return hasInvalidDecimalAmount;`
)(parseDecimalAmount);
const toCents = new Function(`${sourceOfFunction('toCents')}; return toCents;`)();
const splitCentsOf = new Function(
    'toCents',
    `${sourceOfFunction('splitCentsOf', '\n        // Локальный предпросмотр формы')}; return splitCentsOf;`
)(toCents);
const calculateBalancesAndTransfers = new Function(
    'buildRecommendedTransfers',
    'toCents',
    'splitCentsOf',
    `${sourceOfFunction('calculateBalancesAndTransfers', '\n        // ==================== РЕНДЕРИНГ ВСТРЕЧИ')}; return calculateBalancesAndTransfers;`
)(buildRecommendedTransfers, toCents, splitCentsOf);

function runOptimizer(debts, credits, options) {
    const result = buildRecommendedTransfers(
        debts.map(([name, cents]) => ({ name, cents })),
        credits.map(([name, cents]) => ({ name, cents })),
        { logger: () => {}, ...options }
    );
    return result;
}

function oracleMinimumTransfers(debts, credits) {
    const values = [...debts, ...credits.map(([, cents]) => ['', -cents])].map(([, cents]) => cents);
    const count = values.length;
    const zeroSumMasks = [];

    for (let mask = 1; mask < (1 << count); mask++) {
        let sum = 0;
        for (let bit = 0; bit < count; bit++) {
            if (mask & (1 << bit)) sum += values[bit];
        }
        if (sum === 0) zeroSumMasks.push(mask);
    }

    const memo = new Map([[0, 0]]);
    function maxGroups(mask) {
        if (memo.has(mask)) return memo.get(mask);
        let anchor = 0;
        while (!(mask & (1 << anchor))) anchor++;

        let best = -Infinity;
        for (const group of zeroSumMasks) {
            if ((group & (1 << anchor)) && (group & mask) === group) {
                best = Math.max(best, 1 + maxGroups(mask ^ group));
            }
        }
        memo.set(mask, best);
        return best;
    }

    return count - maxGroups((1 << count) - 1);
}

function assertFullySettled(result, debts, credits) {
    const outgoing = new Map(debts.map(([name]) => [name, 0]));
    const incoming = new Map(credits.map(([name]) => [name, 0]));
    let total = 0;

    result.transfers.forEach(({ from, to, cents }) => {
        assert.ok(Number.isInteger(cents) && cents > 0);
        assert.notEqual(from, to);
        outgoing.set(from, outgoing.get(from) + cents);
        incoming.set(to, incoming.get(to) + cents);
        total += cents;
    });

    debts.forEach(([name, cents]) => assert.equal(outgoing.get(name), cents));
    credits.forEach(([name, cents]) => assert.equal(incoming.get(name), cents));
    assert.equal(total, debts.reduce((sum, [, cents]) => sum + cents, 0));
}

test('problem example uses three transfers instead of four', () => {
    const debts = [['D1', 400], ['D2', 300], ['D3', 200]];
    const credits = [['C1', 500], ['C2', 400]];
    const result = runOptimizer(debts, credits);

    assert.equal(result.exact, true);
    assert.equal(result.transfers.length, 3);
    assertFullySettled(result, debts, credits);
});

test('produces stable transfer order for equal balances', () => {
    const debts = [['D1', 100], ['D2', 100]];
    const credits = [['C1', 100], ['C2', 100]];
    assert.deepEqual(runOptimizer(debts, credits).transfers, runOptimizer(debts, credits).transfers);
});

test('parses decimal custom shares with either separator', () => {
    assert.equal(parseDecimalAmount('12.34'), 12.34);
    assert.equal(parseDecimalAmount('12,34'), 12.34);
    assert.equal(parseDecimalAmount(',5'), 0.5);
});

test('validates custom-share input before accepting an expense', () => {
    assert.equal(hasInvalidDecimalAmount(['1,25', '0.75', '']), false);
    assert.equal(hasInvalidDecimalAmount(['1,']), true);
    assert.equal(hasInvalidDecimalAmount(['1,234']), true);
    assert.equal(hasInvalidDecimalAmount(['1,2.3']), true);
    assert.match(html, /<input type="text" inputmode="decimal" autocomplete="off" data-name=/);
    assert.match(html, /hasInvalidDecimalAmount\(customInputs\.map\(i => i\.value\)\)/);
});

test('one-to-one balanced groups use three transfers', () => {
    const result = runOptimizer(
        [['D1', 400], ['D2', 300], ['D3', 200]],
        [['C1', 400], ['C2', 300], ['C3', 200]]
    );
    assert.equal(result.transfers.length, 3);
});

test('does not claim two transfers when the balances cannot be paired', () => {
    const result = runOptimizer([['D1', 600], ['D2', 400]], [['C1', 500], ['C2', 500]]);
    assert.equal(result.transfers.length, 3);
});

test('settles fractional-dollar balances exactly to the cent', () => {
    const debts = [['D1', 137], ['D2', 263], ['D3', 400]];
    const credits = [['C1', 300], ['C2', 500]];
    const result = runOptimizer(debts, credits);
    assertFullySettled(result, debts, credits);
});

test('optimizes only balances remaining after recorded settlements', () => {
    const result = calculateBalancesAndTransfers({
        participants: ['D1', 'D2', 'D3', 'C1', 'C2'].map(name => ({ name })),
        expenses: [
            { id: 'e1', date: '2026-01-01', payer: 'C1', amount: 5, forWhom: ['D1', 'D2'], shares: { D1: 4, D2: 1 } },
            { id: 'e2', date: '2026-01-02', payer: 'C2', amount: 4, forWhom: ['D2', 'D3'], shares: { D2: 2, D3: 2 } }
        ],
        settlements: [{ from: 'D1', to: 'C1', amount: 1 }]
    });

    assert.equal(result.remainingToPay, 8);
    assert.equal(result.transfers.reduce((sum, transfer) => sum + toCents(transfer.amount), 0), 800);
    assert.equal(result.stats.find(({ name }) => name === 'D1').net, -3);
});

test('falls back to greedy transfers when the search-state limit is reached', () => {
    const result = runOptimizer(
        [['D1', 400], ['D2', 300], ['D3', 200]],
        [['C1', 500], ['C2', 400]],
        { maxSearchStates: 1 }
    );
    assert.equal(result.exact, false);
    assert.equal(result.transfers.length, 4);
    assertFullySettled(result, [['D1', 400], ['D2', 300], ['D3', 200]], [['C1', 500], ['C2', 400]]);
});

test('large participant sets fall back safely when the search budget is exhausted', () => {
    const debts = Array.from({ length: 20 }, (_, index) => [`D${index}`, 100]);
    const credits = Array.from({ length: 20 }, (_, index) => [`C${index}`, 100]);
    const result = runOptimizer(debts, credits);

    assert.equal(result.exact, false);
    assert.equal(result.transfers.length, 20);
    assertFullySettled(result, debts, credits);
});

test('matches an exhaustive independent oracle on small balanced inputs', () => {
    let seed = 123456789;
    const random = max => {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff;
        return seed % max;
    };

    for (let trial = 0; trial < 80; trial++) {
        const debtorCount = 1 + random(3);
        const debts = Array.from({ length: debtorCount }, (_, i) => [`D${i}`, 1 + random(7)]);
        const debtTotal = debts.reduce((sum, [, cents]) => sum + cents, 0);
        const creditorCount = 1 + random(Math.min(3, debtTotal));
        const credits = Array.from({ length: creditorCount }, (_, i) => [`C${i}`, 0]);
        credits.forEach(credit => { credit[1] = 1; });
        for (let cents = creditorCount; cents < debtTotal; cents++) credits[random(creditorCount)][1]++;

        const result = runOptimizer(debts, credits);
        assert.equal(result.exact, true);
        assert.equal(result.transfers.length, oracleMinimumTransfers(debts, credits));
        assertFullySettled(result, debts, credits);
    }
});
