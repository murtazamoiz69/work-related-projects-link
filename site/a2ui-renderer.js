/* ==========================================================================
   A2UI v1.0 renderer for Simi's chat (prototype).
   Takes the envelopes Simi sends (createSurface, updateComponents, updateDataModel)
   and draws them with the Heal app's own chat styles (see app.css: .a2-*).
   Catalog: HEAL "simi-chat" v1 = basic-catalog names (Column, Row, Text, Card, List,
   Button, Divider) + HEAL components (ChoiceChips, Stepper, BarChart, DoneLabel)
   + catalog functions (kcalRange, mealTotal, barDetail).
   A tap becomes an A2UI `action` envelope handed to onAction(envelope, userMessage).
   ========================================================================== */
(function () {
  const CATALOG_ID = 'https://heal.nourishwithsim.com/a2ui/catalogs/simi-chat/v1/catalog.json';
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const r10 = (n) => Math.round(n / 10) * 10;
  const qtyText = (q) => (Number.isInteger(q) ? String(q) : String(q).replace(/^0\./, '0.'));
  function plural(unit, q) {
    if (!unit) return '';
    if (q <= 1) return unit;
    if (/(s|sh|ch|x)$/.test(unit)) return unit + 'es';
    return unit + 's';
  }

  /* ---- JSON Pointer ---- */
  const parts = (p) => p.split('/').slice(1).map((x) => x.replace(/~1/g, '/').replace(/~0/g, '~'));
  function getPtr(obj, p) {
    if (!p || p === '/') return obj;
    return parts(p).reduce((o, k) => (o == null ? undefined : o[k]), obj);
  }
  function setPtr(obj, p, v) {
    const ks = parts(p); let o = obj;
    ks.slice(0, -1).forEach((k) => { if (o[k] == null) o[k] = {}; o = o[k]; });
    const last = ks[ks.length - 1];
    if (v === null) delete o[last]; else o[last] = v;
  }

  /* ---- catalog functions (run locally, never sent code) ---- */
  const FUNCTIONS = {
    kcalRange: ({ low, high, qty }) => `${r10(low * qty)}-${r10(high * qty)} kcal`,
    mealTotal: ({ items }) => {
      let lo = 0, hi = 0;
      (items || []).forEach((i) => { lo += i.low * i.qty; hi += i.high * i.qty; });
      return `about ${r10(lo)}-${r10(hi)} kcal`;
    },
    barTotal: ({ bars, unit }) => {
      const n = (bars || []).reduce((t, b) => t + (Number(b.value) || 0), 0);
      return `${n} in total`;
    },
    barDetailTitle: ({ bars, selected, unit }) => {
      if (selected == null || !bars || !bars[selected]) return 'Tap a day to see what you had';
      const b = bars[selected];
      return `${b.label} · ${b.value} ${b.value === 1 ? singular(unit) : unit}`;
    },
    barDetailBody: ({ bars, selected }) => {
      if (selected == null || !bars || !bars[selected]) return '';
      const b = bars[selected];
      if (!b.value) return 'Nothing logged';
      return String(b.detail || '').split(/\s*·\s*/).filter(Boolean).join('\n');
    },
  };
  function singular(unit) {
    const u = String(unit || '');
    if (/ies$/.test(u)) return u.replace(/ies$/, 'y');
    if (/(ches|shes|sses|xes)$/.test(u)) return u.slice(0, -2);
    return u.replace(/s$/, '');
  }

  class Surface {
    constructor(env, opts) {
      const c = env.createSurface;
      if (c.catalogId && c.catalogId !== CATALOG_ID) console.warn('Unknown catalog', c.catalogId);
      this.id = c.surfaceId;
      this.data = structuredClone(c.dataModel || {});
      this.comps = {};
      (c.components || []).forEach((x) => { this.comps[x.id] = x; });
      this.onAction = opts.onAction;
      this.icon = opts.icon;
      this.el = document.createElement('div');
      this.el.className = 'a2-surface';
      this.el.dataset.surface = this.id;
      this.el.addEventListener('click', (e) => this.click(e));
      this.render();
    }
    updateComponents(list) { list.forEach((x) => { this.comps[x.id] = x; }); this.render(); }
    updateDataModel(path, value) {
      if (!path || path === '/') this.data = structuredClone(value ?? {});
      else setPtr(this.data, path, structuredClone(value));
      this.render();
    }

    /* resolve a dynamic value: literal | {@path} | {@call} ; scope = base pointer for List items */
    val(v, scope) {
      if (v && typeof v === 'object' && !Array.isArray(v)) {
        if ('@path' in v) return getPtr(this.data, this.abs(v['@path'], scope));
        if ('@call' in v) {
          const fn = FUNCTIONS[v['@call']];
          const args = {};
          Object.entries(v.args || {}).forEach(([k, a]) => { args[k] = this.val(a, scope); });
          return fn ? fn(args) : '';
        }
      }
      return v;
    }
    abs(p, scope) { return p.startsWith('/') ? p : `${scope || ''}/${p}`; }
    ctx(context, scope) {
      const out = {};
      Object.entries(context || {}).forEach(([k, v]) => { out[k] = structuredClone(this.val(v, scope)); });
      return out;
    }

    render() {
      this.el.innerHTML = this.node('root', '');
    }
    node(id, scope) {
      const c = this.comps[id];
      if (!c) return '<span class="a2-placeholder"></span>';
      const kids = (list) => (list || []).map((k) => this.node(k, scope)).join('');
      const at = `data-id="${esc(id)}" data-scope="${esc(scope)}"`;
      switch (c.component) {
        case 'Column': return `<div class="a2-col${c.style ? ` a2-${esc(c.style)}` : ''}" ${at}>${kids(c.children)}</div>`;
        case 'Row': return `<div class="a2-row ${c.justify === 'spaceBetween' ? 'between' : ''}" ${at}>${kids(c.children)}</div>`;
        case 'Card': return `<div class="a2-card" ${at}>${this.node(c.child, scope)}</div>`;
        case 'Divider': return `<div class="a2-divider"></div>`;
        case 'Text': {
          const cls = { caption: 't-cap c2', captionStrong: 't-cap cs semi', label: 't-bs semi', body: 't-bs' }[c.variant || 'body'] || 't-bs';
          const txt = this.val(c.text, scope);
          if (txt === '' || txt == null) return '';
          return `<p class="a2-text ${cls}${c.lines ? ' lines' : ''}" ${at}>${esc(txt)}</p>`;
        }
        case 'List': {
          const t = c.children;
          if (Array.isArray(t)) return `<div class="a2-list">${kids(t)}</div>`;
          const base = this.abs(t.path, scope);
          const arr = getPtr(this.data, base) || [];
          return `<div class="a2-list">${arr.map((_, i) => this.node(t.componentId, `${base}/${i}`)).join('')}</div>`;
        }
        case 'Button': {
          if (c.visibleWhen && !this.val(c.visibleWhen, scope)) return '';
          const label = this.textOf(c.child, scope);
          const cls = { primary: 'a2-btn primary', borderless: 'a2-link', default: 'a2-btn outline' }[c.variant || 'default'];
          return `<button type="button" class="${cls}" ${at} data-kind="button">${esc(label)}${c.variant === 'borderless' ? ' →' : ''}</button>`;
        }
        case 'ChoiceChips': {
          const cur = this.val(c.value, scope);
          if (c.style === 'buttons') {
            return `<div class="a2-options" ${at}>${c.options.map((o) => `<button type="button" class="a2-btn outline" data-kind="chip" data-id="${esc(id)}" data-scope="${esc(scope)}" data-value="${esc(o.value)}" data-label="${esc(o.label)}">${esc(o.label)}</button>`).join('')}</div>`;
          }
          // 2-4 options sit on an even grid (4 = 2 x 2), so no chip is left alone on a row.
          const cols = { 2: 2, 3: 3, 4: 2 }[c.options.length];
          return `<div class="a2-pills${cols ? ' grid' : ''}" style="${cols ? `--cols:${cols}` : ''}" ${at}>${c.options.map((o) => {
            const on = o.value === cur;
            return `<button type="button" class="a2-pill${on ? ' on' : ''}" aria-pressed="${on}" data-kind="chip" data-id="${esc(id)}" data-scope="${esc(scope)}" data-value="${esc(o.value)}" data-label="${esc(o.label)}">${on ? this.icon('check', 13, 'var(--p)') : ''}<span>${esc(o.label)}</span></button>`;
          }).join('')}</div>`;
        }
        case 'Stepper': {
          const q = Number(this.val(c.value, scope)) || 0;
          const unit = this.val(c.unit, scope);
          return `<div class="a2-stepper" ${at}>
            <button type="button" class="a2-step" data-kind="step" data-id="${esc(id)}" data-scope="${esc(scope)}" data-dir="-1" aria-label="Less" ${q <= c.min ? 'disabled' : ''}>&minus;</button>
            <span class="a2-qty t-cap">${qtyText(q)} ${esc(plural(unit, q))}</span>
            <button type="button" class="a2-step" data-kind="step" data-id="${esc(id)}" data-scope="${esc(scope)}" data-dir="1" aria-label="More" ${q >= c.max ? 'disabled' : ''}>+</button></div>`;
        }
        case 'BarChart': {
          const bars = this.val(c.bars, scope) || [];
          const sel = this.val(c.selected, scope);
          const max = Math.max(1, ...bars.map((b) => b.value));
          // Room under the chart for the busiest day's list, so a tap never changes the card's height.
          const lines = Math.max(1, ...bars.map((b) => (b.value ? String(b.detail || '').split(/\s*·\s*/).filter(Boolean).length : 1)));
          this.el.style.setProperty('--detail-lines', lines);
          // Fixed grid: one equal column per bar; day name and date always on their own lines.
          return `<div class="a2-chart${sel != null ? ' picked' : ''}" style="--n:${bars.length}" ${at}>${bars.map((b, i) => {
            const [day, ...rest] = String(b.label).split(/\s+/);
            return `<button type="button" class="a2-bar${sel === i ? ' on' : ''}${b.value ? '' : ' zero'}" data-kind="bar" data-id="${esc(id)}" data-scope="${esc(scope)}" data-index="${i}" aria-pressed="${sel === i}" aria-label="${esc(b.label)}: ${b.value} ${esc(c.unit || '')}">
              <span class="a2-plot"><span class="a2-bar-val t-over">${b.value}</span><i style="--r:${b.value ? (b.value / max).toFixed(4) : 0}"></i></span>
              <span class="a2-bar-lbl"><span class="t-over">${esc(day)}</span><span class="t-over">${esc(rest.join(' '))}</span></span></button>`;
          }).join('')}</div>`;
        }
        case 'DoneLabel':
          return `<div class="a2-done" ${at}>${this.icon('check', 14, 'var(--c-success)')}<span class="t-cap">${esc(this.val(c.text, scope))}</span></div>`;
        default:
          return `<span class="a2-placeholder" title="Not in catalog: ${esc(c.component)}"></span>`;
      }
    }
    textOf(id, scope) {
      const c = this.comps[id];
      return c && c.component === 'Text' ? this.val(c.text, scope) : '';
    }

    click(e) {
      const t = e.target.closest('[data-kind]');
      if (!t || t.disabled || !this.el.contains(t)) return;
      const c = this.comps[t.dataset.id];
      const scope = t.dataset.scope;
      const kind = t.dataset.kind;
      if (kind === 'step') {
        const p = this.abs(c.value['@path'], scope);
        const q = Number(getPtr(this.data, p)) + Number(t.dataset.dir) * (c.step || 1);
        setPtr(this.data, p, Math.min(c.max, Math.max(c.min, q)));
        if (c.dirtyPath) setPtr(this.data, c.dirtyPath, true);
        this.render();
        return;
      }
      if (kind === 'bar') {
        const p = this.abs(c.selected['@path'], scope);
        const i = Number(t.dataset.index);
        setPtr(this.data, p, i);
        this.render();
        return;
      }
      if (kind === 'chip') {
        if (c.value && c.value['@path']) setPtr(this.data, this.abs(c.value['@path'], scope), t.dataset.value);
        this.render();
        this.fire(c, scope, t.dataset.label);
        return;
      }
      if (kind === 'button') {
        if (c.id === 'save') setPtr(this.data, '/dirty', false);
        this.fire(c, scope, this.textOf(c.child, scope));
        this.render();
      }
    }
    fire(c, scope, userMessage) {
      if (!c.action || !c.action.event) return;
      const env = {
        version: '1.0',
        action: {
          name: c.action.event.name,
          surfaceId: this.id,
          sourceComponentId: c.id,
          timestamp: new Date().toISOString(),
          context: this.ctx(c.action.event.context, scope),
        },
      };
      this.onAction(env, userMessage, this);
    }
  }

  window.A2UI = { Surface, CATALOG_ID, FUNCTIONS };
})();
