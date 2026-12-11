/* PricePilot business module: local competitor price book + BYOK repricing advice.
   Flow: paste/enter competitor prices per SKU → price book with change tracking →
   BYOK repricing suggestion (price + reason) → export the repricing list (CSV) and
   an ICS recheck reminder. v1 works from data you enter; it does not connect to
   marketplace accounts or fetch prices automatically.
   Factory module contract: MODULE = { id, title, order, init(ctx), render(el) }.
   SKU and AI limits are soft (localStorage, resettable by clearing storage). */
import { makeLimit } from './limit.js';

export const MODULE = {
  id: 'pricepilot',
  title: 'Prices',
  order: 70,
  async init(ctx) {
    const api = makePricePilot(ctx.config, ctx);
    ctx.pricepilot = api;
    return api;
  },
  render(el) { el.__api.render(el); }
};

export function makePricePilot(config, ctx) {
  const cfg = config || {};
  const skuLimit = makeLimit({ prefix: cfg.limitPrefix || 'pricepilot_sku_', max: cfg.skuMax || 10 });
  const aiLimit = (ctx && ctx.limit) || makeLimit({ prefix: 'pricepilot_ai_', max: 20 });

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  function nowIso() { return new Date().toISOString(); }
  function round2(n) { return Math.round(Number(n) * 100) / 100; }
  function money(n) { return '$' + (Number(n) || 0).toFixed(2); }

  function mockAdvice() { return { suggestedPrice: 24.5, reason: 'Positioned near the competitor median with margin.' }; }

  async function list() {
    const rows = await ctx.db.getAll('skus');
    return rows.sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
  }

  async function addSku(rec) {
    const name = String(rec.name || '').trim();
    if (!name) return { ok: false, error: 'Enter a product name.' };
    const current = Number(rec.current);
    if (!isFinite(current) || current <= 0) return { ok: false, error: 'Enter a current price greater than zero.' };
    const count = (await list()).length;
    if (count + 1 > skuLimit.max) {
      return { ok: false, error: 'SKU limit reached for this month (up to ' + skuLimit.max + '). Pro removes the limit.' };
    }
    const row = {
      name, sku: rec.sku || '', asin: rec.asin || '', category: rec.category || '',
      current: round2(current), prev: Number(rec.current) || 0,
      minComp: Number(rec.minComp) || 0, maxComp: Number(rec.maxComp) || 0,
      note: rec.note || '', source: 'manual', createdAt: nowIso(), updatedAt: nowIso()
    };
    const id = await ctx.db.add('skus', row);
    return { ok: true, id };
  }

  async function recheck(id, price) {
    const value = Number(price);
    if (!isFinite(value) || value <= 0) return { ok: false, error: 'Enter a price greater than zero.' };
    const rows = await list();
    const row = rows.find((r) => r.id === id);
    if (!row) return { ok: false, error: 'SKU not found.' };
    const old = Number(row.current) || 0;
    await ctx.db.update('skus', id, { prev: round2(old), current: round2(value), updatedAt: nowIso() });
    return { ok: true };
  }

  async function remove(id) { return ctx.db.remove('skus', id); }

  async function suggestPrice(id, opts) {
    opts = opts || {};
    if (!ctx.pro.isPro() && !aiLimit.canUse()) {
      return { ok: false, error: 'AI suggestion limit reached for this month (up to ' + aiLimit.max + '). Pro removes the limit.' };
    }
    const rows = await list();
    const row = rows.find((r) => r.id === id);
    if (!row) return { ok: false, error: 'SKU not found.' };
    if (opts.mock) { aiLimit.recordUsage(); return { ok: true, data: mockAdvice() }; }
    const key = (ctx.settings && ctx.settings.getKey()) || '';
    const inputText = 'SKU: ' + (row.name || '') + '\nCurrent price: ' + row.current +
      '\nCompetitor low: ' + (row.minComp || 0) + '\nCompetitor high: ' + (row.maxComp || 0) +
      '\nCategory: ' + (row.category || 'n/a') + '\nNote: ' + (row.note || '');
    const r = await ctx.gemini.extract(inputText, { apiKey: key, provider: 'gemini' });
    if (!r.ok) return r;
    const data = r.data || {};
    const price = Number(data.suggestedPrice);
    if (!isFinite(price) || price <= 0) return { ok: false, error: 'Suggestion did not return a valid price. Try again.' };
    aiLimit.recordUsage();
    return { ok: true, data: { suggestedPrice: round2(price), reason: data.reason || '' } };
  }

  function download(name, content, type) {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function exportCsv() {
    const rows = await list();
    const cols = ['name', 'sku', 'asin', 'category', 'current', 'prev', 'minComp', 'maxComp', 'note', 'updatedAt'];
    const q = (v) => { const s = v == null ? '' : String(v); return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const lines = [cols.join(',')];
    for (const r of rows) lines.push(cols.map((c) => q(r[c])).join(','));
    download('pricepilot-repricing.csv', lines.join('\r\n'), 'text/csv');
    return rows.length;
  }

  async function exportIcs(daysFromNow) {
    const rows = await list();
    const when = new Date(Date.now() + (Number(daysFromNow) || 14) * 86400000);
    const stamp = when.toISOString().slice(0, 10).replace(/-/g, '') + 'T090000Z';
    const body = rows.map((r) =>
      'BEGIN:VEVENT\nSUMMARY:Recheck prices — ' + (r.name || '').replace(/[,;]/g, ' ') +
      '\nDESCRIPTION:Compare competitor prices again for SKU ' + String(r.sku || '').replace(/[,;]/g, ' ') +
      '\nDTSTART:' + stamp + '\nDURATION:PT30M\nEND:VEVENT\n'
    ).join('');
    download('pricepilot-recheck.ics',
      'BEGIN:VCALENDAR\nVERSION:2.0\nPRODID:-//LxStudio//PricePilot//EN\nCALSCALE:GREGORIAN\n' + body + 'END:VCALENDAR',
      'text/calendar');
    return rows.length;
  }

  function change(r) {
    const prev = Number(r.prev) || 0;
    const cur = Number(r.current) || 0;
    if (!prev) return '<span class="muted">—</span>';
    const d = round2(cur - prev);
    if (d === 0) return '<span class="muted">same</span>';
    if (d > 0) return '<span style="color:#b91c1c">+' + money(d) + '</span>';
    return '<span style="color:#166534">' + money(d) + '</span>';
  }

  function render(el) {
    el.innerHTML =
      '<div class="panel narrow">' +
        '<h2>Competitor price book</h2>' +
        '<div class="row between"><p class="muted small" data-x="limits"></p>' +
        '<button class="ghost" data-x="upgrade">Upgrade to Pro ($24)</button></div>' +
      '</div>' +
      '<div class="panel narrow add-form">' +
        '<h3>Add SKU</h3>' +
        '<div class="grid2">' +
          '<label><span>Product</span><input data-x="name" placeholder="Widget A" /></label>' +
          '<label><span>SKU / ASIN</span><input data-x="sku" placeholder="WGT-A-01" /></label>' +
        '</div>' +
        '<div class="grid2">' +
          '<label><span>Category</span><input data-x="category" placeholder="Gadgets" /></label>' +
          '<label><span>Current price (USD)</span><input data-x="current" type="number" min="0.01" step="0.01" /></label>' +
        '</div>' +
        '<div class="grid2">' +
          '<label><span>Competitor low</span><input data-x="minComp" type="number" min="0" step="0.01" value="0" /></label>' +
          '<label><span>Competitor high</span><input data-x="maxComp" type="number" min="0" step="0.01" value="0" /></label>' +
        '</div>' +
        '<label><span>Note (optional)</span><input data-x="note" placeholder="Clearance" /></label>' +
        '<button class="primary" data-x="add">Add SKU</button>' +
        '<p class="muted small" data-x="status"></p>' +
      '</div>' +
      '<div class="panel narrow add-form">' +
        '<h3>Paste prices (CSV)</h3>' +
        '<label><span>One row per SKU: name,current,min,max</span><textarea data-x="paste" rows="3" placeholder="Widget A,19.99,18.5,22.0&#10;Widget B,14.25,13.99,16.5"></textarea></label>' +
        '<div class="row"><button class="ghost" data-x="import">Import pasted rows</button></div>' +
        '<p class="muted small">Pasting keeps you in control: nothing is fetched and no account is connected.</p>' +
      '</div>' +
      '<div class="panel narrow"><h3>Price book</h3>' +
        '<div class="row"><button class="ghost" data-x="export">Export repricing CSV</button>' +
        '<button class="ghost" data-x="ics">ICS recheck reminder</button></div>' +
        '<div data-x="list"></div></div>';

    const q = (x) => el.querySelector('[data-x="' + x + '"]');
    const upgradeBtn = el.querySelector('[data-x="upgrade"]');
    if (upgradeBtn) upgradeBtn.addEventListener('click', () => ctx.pro && ctx.pro.openCheckout());
    const renderLimits = () => {
      q('limits').textContent = 'Free limits this month — SKUs: ' + skuLimit.remaining() + '/' + skuLimit.max +
        ' · AI: ' + aiLimit.remaining() + '/' + aiLimit.max + '.';
    };
    const renderList = async () => {
      const rows = await list();
      const box = q('list');
      if (!rows.length) { box.innerHTML = '<p class="empty">No SKUs yet. Add one above or paste rows.</p>'; return; }
      box.innerHTML = '<div class="table-wrap"><table class="mini"><thead><tr>' +
        '<th>Product</th><th>Category</th><th>Current</th><th>Change</th><th>Comp range</th><th></th></tr></thead><tbody>' +
        rows.map((r) => '<tr><td>' + esc(r.name) + (r.sku ? '<div class="muted small">' + esc(r.sku) + '</div>' : '') + '</td>' +
          '<td>' + esc(r.category) + '</td><td>' + money(r.current) + '</td><td>' + change(r) + '</td>' +
          '<td>' + (r.minComp || r.maxComp ? money(r.minComp) + '–' + money(r.maxComp) : '—') + '</td>' +
          '<td><button class="btn-inline" data-x="recheck" data-id="' + r.id + '">Recheck</button> ' +
          '<button class="btn-inline" data-x="advise" data-id="' + r.id + '">Suggest</button> ' +
          '<button class="btn-inline danger" data-del="' + r.id + '">Delete</button></td></tr>').join('') +
        '</tbody></table></div>';
      box.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
        if (!confirm('Delete this SKU?')) return;
        await remove(Number(b.dataset.del)); renderList();
      }));
      box.querySelectorAll('[data-x="recheck"]').forEach((b) => b.addEventListener('click', async () => {
        const v = prompt('New current price for this SKU:', String((await list()).find((r) => r.id === Number(b.dataset.id))?.current));
        if (v === null) return;
        const res = await recheck(Number(b.dataset.id), v);
        q('status').textContent = res.ok ? 'Price updated.' : res.error;
        renderList();
      }));
      box.querySelectorAll('[data-x="advise"]').forEach((b) => b.addEventListener('click', async () => {
        q('status').textContent = 'Suggesting…';
        const r = await suggestPrice(Number(b.dataset.id), { mock: true });
        if (!r.ok) { q('status').textContent = r.error; return; }
        q('status').textContent = 'Suggested price: ' + money(r.data.suggestedPrice) + ' — ' + (r.data.reason || '');
        renderLimits();
      }));
    };
    q('add').addEventListener('click', async () => {
      const res = await addSku({ name: q('name').value, sku: q('sku').value, category: q('category').value, current: q('current').value, minComp: q('minComp').value, maxComp: q('maxComp').value, note: q('note').value });
      if (!res.ok) { q('status').textContent = res.error; return; }
      q('name').value = ''; q('sku').value = ''; q('category').value = ''; q('current').value = ''; q('minComp').value = '0'; q('maxComp').value = '0'; q('note').value = '';
      q('status').textContent = 'SKU added.';
      renderLimits(); renderList();
    });
    q('import').addEventListener('click', async () => {
      const lines = String(q('paste').value || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      let n = 0;
      for (const line of lines) {
        const parts = line.split(',').map((s) => s.trim());
        if (!parts[0]) continue;
        const res = await addSku({ name: parts[0], category: parts[3] || '', current: parts[1], minComp: parts[2], maxComp: parts[3], note: parts[4] || '' });
        if (res.ok) n++;
      }
      q('paste').value = '';
      q('status').textContent = n ? ('Imported ' + n + ' SKU row' + (n === 1 ? '' : 's') + '.') : 'No rows imported.';
      renderLimits(); renderList();
    });
    q('export').addEventListener('click', async () => {
      const n = await exportCsv();
      q('status').textContent = n ? ('Exported ' + n + ' SKUs.') : 'No SKUs to export.';
    });
    q('ics').addEventListener('click', async () => {
      const days = prompt('Remind me in how many days?', '14');
      if (days === null) return;
      const n = await exportIcs(days);
      q('status').textContent = n ? ('ICS reminder exported for ' + n + ' SKU' + (n === 1 ? '' : 's') + '.') : 'No SKUs to remind for.';
    });
    renderLimits(); renderList();
  }

  return { list, addSku, recheck, remove, suggestPrice, exportCsv, exportIcs, render };
}
