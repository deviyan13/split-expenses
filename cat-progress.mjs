// Кот-прогрессбар: сколько долга уже погашено. 10% = 1 секунда.
const PAW = "<ellipse cy='2.5' rx='4' ry='3.2'/><circle cx='-5' cy='-1.5' r='1.7'/><circle cx='-2' cy='-4.5' r='1.8'/><circle cx='2' cy='-4.5' r='1.8'/><circle cx='5' cy='-1.5' r='1.7'/>";
const PAWS = `url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='44' height='28' fill='%23b85f1c'><g transform='translate(11 9) rotate(90)'>${PAW}</g><g transform='translate(33 19) rotate(90)'>${PAW}</g></svg>")`;
const STRIDE = 30, DUTY = .65, GROUND = 150;

const style = document.createElement('style');
style.textContent = `
#catProgress{--w:clamp(84px,22vw,130px);padding:0 calc(var(--w)/2);margin-top:8px}
#catProgress[hidden]{display:none}
.cp-stage{position:relative;height:calc(var(--w)*.8)}
.cp-cat{position:absolute;bottom:-7px;left:0;width:var(--w);margin-left:calc(var(--w)/-2);overflow:visible;z-index:1;pointer-events:none}
.cp-track{height:28px;margin:0 -14px;border-radius:20px;background:#e2e8f0;overflow:hidden;box-shadow:inset 0 2px 5px #0f172a1f}
.cp-fill{height:100%;width:0;border-radius:20px;background:${PAWS} left center repeat-x #f59a45;box-shadow:inset 0 3px 0 #fff5}
.cp-label{margin-top:8px;text-align:center;font-size:13px;font-weight:600;color:#64748b;font-variant-numeric:tabular-nums}
.cp-leg{fill:none;stroke-width:13;stroke-linecap:round}`;
document.head.append(style);

const root = document.createElement('div');
root.id = 'catProgress';
root.hidden = true;
root.setAttribute('role', 'progressbar');
root.setAttribute('aria-label', 'Оплата долгов');
root.setAttribute('aria-valuemin', '0');
root.setAttribute('aria-valuemax', '100');
root.innerHTML = `
<div class="cp-stage"><svg class="cp-cat" viewBox="0 0 200 160" aria-hidden="true">
  <path class="cp-tail" fill="none" stroke="#f59a45" stroke-width="13" stroke-linecap="round"/>
  <path class="cp-tip" fill="none" stroke="#fff3e2" stroke-width="13" stroke-linecap="round"/>
  <g class="cp-far"></g>
  <g class="cp-body">
    <path d="M42 97C42 76 61 70 82 74C100 78 112 72 130 73C151 74 161 87 156 103C151 119 132 119 108 117C85 115 72 122 56 117C46 113 42 107 42 97Z" fill="#f59a45"/>
    <path d="M62 114C82 109 92 111 112 111C132 111 146 108 154 101C152 116 134 119 108 117C87 115 74 121 62 114Z" fill="#ffd9ad"/>
    <path d="M68 75q7 10 1 21M85 76q7 9 2 18M102 77q6 8 2 15" fill="none" stroke="#d9742c" stroke-width="6" stroke-linecap="round"/>
  </g>
  <g class="cp-near"></g>
  <g class="cp-head">
    <path d="M133 56L134 26Q136 21 141 25L158 42ZM164 41L183 24Q188 22 188 28L186 58Z" fill="#f59a45" stroke="#f59a45" stroke-width="4" stroke-linejoin="round"/>
    <path d="M138 47L139 32L151 43ZM172 42L183 32L182 49Z" fill="#ff9fb4"/>
    <path d="M130 67C130 48 144 38 161 38C180 38 193 50 193 68C197 73 195 77 190 78C185 90 174 95 160 95C142 95 130 83 130 67Z" fill="#f59a45"/>
    <path d="M153 40l3 13M162 39v15M171 40l-3 13" stroke="#d9742c" stroke-width="4" stroke-linecap="round"/>
    <ellipse cx="170" cy="80" rx="18" ry="12" fill="#fff3e2"/>
    <g class="cp-eyes" fill="#2b2140">
      <ellipse cx="155" cy="66" rx="4.5" ry="6"/><ellipse cx="182" cy="66" rx="4" ry="6"/>
      <circle cx="156.5" cy="63.5" r="1.8" fill="#fff"/><circle cx="183.5" cy="63.5" r="1.8" fill="#fff"/>
    </g>
    <path class="cp-happy" d="M149 68q6-9 12 0M177 68q5-9 10 0" fill="none" stroke="#2b2140" stroke-width="3" stroke-linecap="round"/>
    <path d="M167 74h8l-4 5Z" fill="#e8678a"/>
    <path d="M171 79q-1 6-7 4M171 79q1 6 7 4" fill="none" stroke="#7a3f35" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M153 78l-22-4M154 83l-21 4M188 78l14-4M187 83l13 4" stroke="#e9b98a" stroke-width="1.4" stroke-linecap="round"/>
  </g>
  <path class="cp-heart" d="M180 20c-14-9-14-22-6-22q5 0 6 6q1-6 6-6c8 0 8 13-6 22Z" fill="#ef6fae"/>
</svg></div>
<div class="cp-track"><div class="cp-fill"></div></div>
<div class="cp-label"></div>`;

const q = c => root.querySelector('.cp-' + c);
const [stage, cat, fill, label] = ['stage', 'cat', 'fill', 'label'].map(q);

// bend: куда смотрит сустав; phase: очередность лап
const legs = [[66, 0, 1, 'far'], [141, .25, -1, 'far'], [54, .5, 1, 'near'], [130, .75, -1, 'near']].map(([hx, phase, bend, side]) => {
    const make = tag => q(side).appendChild(document.createElementNS('http://www.w3.org/2000/svg', tag));
    const path = make('path'), paw = make('ellipse');
    path.setAttribute('class', 'cp-leg');
    path.setAttribute('stroke', side === 'far' ? '#c96f2e' : '#f59a45');
    paw.setAttribute('fill', side === 'far' ? '#dcc3a8' : '#fff3e2');
    paw.setAttribute('rx', 9);
    paw.setAttribute('ry', 5.5);
    return { hx, phase, bend, path, paw };
});

function drawLeg(l, cycle, walk, bob, sit) {
    const t = (cycle + l.phase) % 1;
    let dx = STRIDE / 2 - STRIDE * t / DUTY, lift = 0;
    if (t >= DUTY) {
        const s = (t - DUTY) / (1 - DUTY);
        dx = -STRIDE / 2 + STRIDE * (1 - Math.cos(Math.PI * s)) / 2;
        lift = Math.sin(Math.PI * s) * 11;
    }
    const hind = l.bend > 0;
    const [hx, hy] = sitPoint(l.hx, 108 + bob, sit);
    const fx = mix(l.hx + dx * walk, hind ? (l.hx === 66 ? 108 : 101) : l.hx + 6, sit), fy = GROUND - 5 - lift * walk;
    const vx = fx - hx, vy = fy - hy, d = Math.hypot(vx, vy);
    const h = Math.sqrt(Math.max(0, 529 - d * d / 4)) * l.bend * (1 - sit);
    l.path.setAttribute('d', `M${hx} ${hy}Q${hx + vx / 2 - vy / d * h} ${hy + vy / 2 + vx / d * h} ${fx} ${fy}`);
    l.paw.setAttribute('cx', fx + 3);
    l.paw.setAttribute('cy', fy);
}

// ---- поза сидя: s от 0 (стоит) до 1 (сидит) ----
const mix = (a, b, s) => a + (b - a) * s;
function sitPoint(x, y, s) { // поворот вокруг плеч: попа опускается
    const a = -24 * s * Math.PI / 180, dx = x - 140, dy = y - 100;
    return [140 + dx * Math.cos(a) - dy * Math.sin(a), 100 + dx * Math.sin(a) + dy * Math.cos(a)];
}
function tailPath(s, w) {
    const stand = [49,95, 24,93, 18+w/2,72, 26+w,52], seat = [56,137, 32,156, 8,146, 16+w/2,122];
    const p = stand.map((v, i) => mix(v, seat[i], s));
    const at = (i, t) => (1-t)**3*p[i] + 3*(1-t)**2*t*p[i+2] + 3*(1-t)*t*t*p[i+4] + t**3*p[i+6];
    return [`M${p[0]} ${p[1]}C${p.slice(2).join(' ')}`, `M${at(0,.94)} ${at(1,.94)}L${p[6]} ${p[7]}`];
}
function makeHaunch(group, paw) {
    const h = group.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'g'));
    h.setAttribute('opacity', 0);
    h.innerHTML = `
        <path d="M82 141C92 138 103 139 108 143C112 147 109 151 102 151L84 151C78 150 77 144 82 141Z" fill="#f59a45"/>
        <path d="M55 138C50 122 61 108 77 107C94 106 106 119 102 132C100 139 93 141 90 145C84 151 62 151 55 138Z" fill="#f59a45"/>
        <path d="M70 108C88 103 105 116 102 131C100 139 92 140 89 146" fill="none" stroke="#d9742c" stroke-width="3" stroke-linecap="round"/>
        <path d="M62 116q10 3 12 13M55 128q8 1 11 9" fill="none" stroke="#d9742c" stroke-width="5" stroke-linecap="round"/>`;
    group.appendChild(paw); // задняя лапка поверх бедра
    return h;
}
const haunch = makeHaunch(q('near'), legs[2].paw);
let sit = 1;

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
let tripId = null, target = 0, shown = 0, walk = 0, dist = 0, dir = 1, last = 0;

function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(now - last, 50);
    last = now;
    // вкладка скрыта: ждём, чтобы анимацию было видно
    if (!stage.clientWidth) return;

    // пока открыт котик после оплаты, стоим на месте
    const busy = document.getElementById('memeOverlay');
    let diff = busy ? 0 : target - shown;
    // сначала встаёт, потом идёт; остановился — садится
    const rest = !diff && !walk;
    sit = calm ? (diff ? 0 : 1) : Math.max(0, Math.min(1, sit + (rest ? dt / 600 : -dt / 300)));
    if (sit > 0 && !calm) diff = 0;
    const step = calm ? diff : Math.sign(diff) * Math.min(Math.abs(diff), dt / 10000);
    shown += step;
    const moving = step !== 0 && !calm;
    walk = moving ? Math.min(1, walk + dt / 300) : Math.max(0, walk - dt / 400);
    dir = moving ? Math.sign(step) : 1; // при отмене оплаты кот идёт назад

    const width = stage.clientWidth;
    const scale = cat.getBoundingClientRect().width / 200;
    const x = width * shown;
    dist += Math.abs(step) * width / scale;
    const cycle = dist / (STRIDE / DUTY);
    const bob = Math.sin(cycle * Math.PI * 4) * 1.6 * walk;

    cat.style.transform = `translateX(${x}px) scaleX(${dir})`;
    fill.style.width = shown ? `${x + 14}px` : '0';
    const percent = Math.floor(shown * 100 + 1e-6);
    label.textContent = percent === 100 ? 'Все долги закрыты' : `Оплачено ${percent}%`;
    root.setAttribute('aria-valuenow', percent);

    legs.forEach(l => drawLeg(l, cycle, walk, bob, sit));
    haunch.setAttribute('opacity', sit);
    haunch.setAttribute('transform', `translate(78 151) scale(${.6 + .4 * sit}) translate(-78 -151)`);
    legs[2].path.setAttribute('opacity', 1 - sit);
    q('body').setAttribute('transform', `rotate(${-24 * sit} 140 100) translate(0 ${bob})`);
    q('head').setAttribute('transform', `translate(${-3 * sit} ${bob * .7 - 5 * sit})`);
    const w = calm ? 0 : Math.sin(now / 320) * 9;
    const [tail, tip] = tailPath(sit, w);
    q('tail').setAttribute('d', tail);
    q('tip').setAttribute('d', tip);

    const done = shown >= 1;
    q('eyes').style.display = done ? 'none' : '';
    q('eyes').style.transformOrigin = '0 66px';
    q('eyes').style.transform = !calm && now % 3200 < 130 ? 'scaleY(.12)' : 'none';
    q('happy').style.display = done ? '' : 'none';
    q('heart').style.display = done ? '' : 'none';
}
requestAnimationFrame(frame);

// debt: весь долг без учёта переводов, remaining: сколько осталось перевести
export function setCatProgress(id, debt, remaining) {
    if (!root.isConnected) document.querySelector('#tab-summary > .grid').after(root);
    if (id !== tripId) { tripId = id; shown = 0; dist = 0; }
    root.hidden = debt <= 0 && remaining <= 0;
    target = remaining <= 0 ? 1 : Math.max(0, Math.min(.99, 1 - remaining / debt)) || 0;
}
