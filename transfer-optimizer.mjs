export const DEFAULT_MAX_SEARCH_STATES = 50000;

const SEARCH_LIMIT_REACHED = Symbol('search-limit-reached');

function compareEntries(a, b) {
    return b.cents - a.cents || a.order - b.order;
}

function buildGreedyTransfers(debtors, creditors) {
    const debtorsLeft = debtors.map(item => ({ ...item }));
    const creditorsLeft = creditors.map(item => ({ ...item }));
    const transfers = [];
    let totalTransferCents = 0;

    while (debtorsLeft.length > 0 && creditorsLeft.length > 0) {
        debtorsLeft.sort(compareEntries);
        creditorsLeft.sort(compareEntries);

        const debtor = debtorsLeft[0];
        const creditor = creditorsLeft[0];
        const cents = Math.min(debtor.cents, creditor.cents);

        if (cents <= 0) break;

        transfers.push({ from: debtor.name, to: creditor.name, cents });
        totalTransferCents += cents;
        debtor.cents -= cents;
        creditor.cents -= cents;

        if (debtor.cents === 0) debtorsLeft.shift();
        if (creditor.cents === 0) creditorsLeft.shift();
    }

    return { transfers, totalTransferCents };
}

function settleGroup(debtors, creditors, groupTransfers) {
    const debtorsLeft = debtors.map(item => ({ ...item }));
    const creditorsLeft = creditors.map(item => ({ ...item }));

    while (debtorsLeft.length > 0 && creditorsLeft.length > 0) {
        debtorsLeft.sort(compareEntries);
        creditorsLeft.sort(compareEntries);

        const debtor = debtorsLeft[0];
        const creditor = creditorsLeft[0];
        const cents = Math.min(debtor.cents, creditor.cents);

        if (cents <= 0) break;

        groupTransfers.push({ from: debtor.name, to: creditor.name, cents });
        debtor.cents -= cents;
        creditor.cents -= cents;

        if (debtor.cents === 0) debtorsLeft.shift();
        if (creditor.cents === 0) creditorsLeft.shift();
    }
}

function findOptimalPartition(entries, maxSearchStates) {
    const total = entries.reduce((sum, entry) => sum + entry.signedCents, 0);
    if (total !== 0) return null;

    let searchStates = 0;
    const memo = new Map();
    const spendState = () => {
        searchStates++;
        if (searchStates > maxSearchStates) throw SEARCH_LIMIT_REACHED;
    };

    function solve(remaining) {
        const key = remaining.join(',');
        if (memo.has(key)) return memo.get(key);
        spendState();

        if (remaining.length === 0) {
            memo.set(key, []);
            return [];
        }

        const anchorPosition = remaining.findIndex(index => entries[index].signedCents < 0);
        if (anchorPosition === -1) return null;

        const anchor = remaining[anchorPosition];
        const candidates = remaining.filter((_, index) => index !== anchorPosition);
        const suffixPositive = new Array(candidates.length + 1).fill(0);
        const suffixNegative = new Array(candidates.length + 1).fill(0);

        for (let index = candidates.length - 1; index >= 0; index--) {
            const value = entries[candidates[index]].signedCents;
            suffixPositive[index] = suffixPositive[index + 1] + Math.max(0, value);
            suffixNegative[index] = suffixNegative[index + 1] + Math.min(0, value);
        }

        let best = null;
        const maxPossibleGroups = Math.min(
            remaining.filter(index => entries[index].signedCents < 0).length,
            remaining.filter(index => entries[index].signedCents > 0).length
        );
        let reachedUpperBound = false;

        function considerGroup(group) {
            const selected = new Set(group);
            const rest = remaining.filter(index => !selected.has(index));
            const tail = solve(rest);
            if (tail && (!best || tail.length + 1 > best.length)) {
                best = [group, ...tail];
                if (best.length === maxPossibleGroups) reachedUpperBound = true;
            }
        }

        function enumerate(position, sum, selected) {
            if (reachedUpperBound) return;
            spendState();

            if (sum === 0) {
                considerGroup(selected);
                return;
            }
            if (position === candidates.length) return;
            if (sum + suffixPositive[position] < 0 || sum + suffixNegative[position] > 0) return;

            const candidate = candidates[position];
            enumerate(
                position + 1,
                sum + entries[candidate].signedCents,
                [...selected, candidate]
            );
            enumerate(position + 1, sum, selected);
        }

        enumerate(0, entries[anchor].signedCents, [anchor]);
        if (best) memo.set(key, best);
        return best;
    }

    return solve(entries.map((_, index) => index));
}

function countTransferComponents(transfers) {
    const parent = new Map();
    const find = name => {
        if (!parent.has(name)) parent.set(name, name);
        const root = parent.get(name);
        if (root !== name) parent.set(name, find(root));
        return parent.get(name);
    };
    const union = (a, b) => {
        const rootA = find(a);
        const rootB = find(b);
        if (rootA !== rootB) parent.set(rootB, rootA);
    };

    transfers.forEach(({ from, to }) => union(from, to));
    return new Set([...parent.keys()].map(find)).size;
}

function validateTransfers(debtors, creditors, transfers, totalTransferCents, groupCount) {
    const errors = [];
    const outgoing = new Map(debtors.map(({ name }) => [name, 0]));
    const incoming = new Map(creditors.map(({ name }) => [name, 0]));
    let sumCents = 0;

    transfers.forEach(({ from, to, cents }) => {
        if (!Number.isSafeInteger(cents) || cents <= 0) errors.push('Transfer amount is not positive integer cents.');
        if (from === to) errors.push('A participant cannot transfer money to themselves.');
        if (!outgoing.has(from)) errors.push(`Unknown debtor: ${from}.`);
        if (!incoming.has(to)) errors.push(`Unknown creditor: ${to}.`);
        if (outgoing.has(from) && incoming.has(to) && Number.isSafeInteger(cents) && cents > 0) {
            outgoing.set(from, outgoing.get(from) + cents);
            incoming.set(to, incoming.get(to) + cents);
        }
        if (Number.isSafeInteger(cents)) sumCents += cents;
    });

    debtors.forEach(({ name, cents }) => {
        if (outgoing.get(name) !== cents) errors.push(`Debtor balance mismatch: ${name}.`);
    });
    creditors.forEach(({ name, cents }) => {
        if (incoming.get(name) !== cents) errors.push(`Creditor balance mismatch: ${name}.`);
    });

    const totalDebts = debtors.reduce((sum, item) => sum + item.cents, 0);
    const totalCredits = creditors.reduce((sum, item) => sum + item.cents, 0);
    if (totalDebts !== totalCredits || sumCents !== totalDebts || totalTransferCents !== sumCents) {
        errors.push('Total transfer amount does not match the outstanding balances.');
    }
    if (transfers.length > debtors.length + creditors.length - groupCount) {
        errors.push('Transfer count exceeds the balanced-group upper bound.');
    }

    return errors;
}

export function buildRecommendedTransfers(
    debtorBalances,
    creditorBalances,
    { maxSearchStates = DEFAULT_MAX_SEARCH_STATES, logger = (...args) => console.error(...args) } = {}
) {
    const debtors = debtorBalances.map((item, order) => ({ ...item, order }));
    const creditors = creditorBalances.map((item, order) => ({ ...item, order }));
    const entries = [
        ...debtors.map((item, index) => ({
            name: item.name,
            signedCents: -item.cents,
            debtorIndex: index
        })),
        ...creditors.map((item, index) => ({
            name: item.name,
            signedCents: item.cents,
            creditorIndex: index
        }))
    ];

    let transfers = null;
    let totalTransferCents = 0;
    let balancedGroupCount = 0;
    let exact = false;

    if (Number.isSafeInteger(maxSearchStates) && maxSearchStates > 0) {
        try {
            const partition = findOptimalPartition(entries, maxSearchStates);
            if (partition) {
                transfers = [];
                partition.forEach(group => {
                    const groupDebtors = [];
                    const groupCreditors = [];
                    group.forEach(index => {
                        const entry = entries[index];
                        if (entry.debtorIndex !== undefined) groupDebtors.push(debtors[entry.debtorIndex]);
                        else groupCreditors.push(creditors[entry.creditorIndex]);
                    });
                    settleGroup(groupDebtors, groupCreditors, transfers);
                });
                totalTransferCents = transfers.reduce((sum, transfer) => sum + transfer.cents, 0);
                balancedGroupCount = partition.length;
                exact = true;
            }
        } catch (error) {
            if (error !== SEARCH_LIMIT_REACHED) {
                logger('Exact transfer optimization failed; using greedy fallback.', error);
            }
        }
    }

    if (transfers) {
        const errors = validateTransfers(debtors, creditors, transfers, totalTransferCents, balancedGroupCount);
        if (errors.length === 0) return { transfers, totalTransferCents, balancedGroupCount, exact };
        logger('Optimized transfer validation failed; using greedy fallback.', errors);
    }

    const fallback = buildGreedyTransfers(debtors, creditors);
    const fallbackGroupCount = countTransferComponents(fallback.transfers);
    const fallbackErrors = validateTransfers(
        debtors,
        creditors,
        fallback.transfers,
        fallback.totalTransferCents,
        fallbackGroupCount
    );
    if (fallbackErrors.length > 0) {
        logger('Greedy transfer validation failed.', fallbackErrors);
    }

    return {
        ...fallback,
        balancedGroupCount: fallbackGroupCount,
        exact: false
    };
}
