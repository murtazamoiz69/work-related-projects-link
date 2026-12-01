/* ==========================================================================
   Simi for the A2UI prototype, running in the page.
   - Mock member data (a week of meals, today's plan, Day 12 of the workout plan)
   - Simi's tools: data tools change the mock record; UI tools (show_*) build A2UI v1.0 surfaces
   - The tool loop: each model call goes through /api/llm (the edge function holds the NIM key)
   Simi never writes component JSON herself; she calls a typed UI tool and this file builds the surface.
   ========================================================================== */
(function () {
  /* ------------------------------------------------------------------ A2UI v1.0 builders */
  const VERSION = '1.0';
  const CATALOG_ID = 'https://heal.nourishwithsim.com/a2ui/catalogs/simi-chat/v1/catalog.json';
  let surfaceSeq = 0;
  const newSurfaceId = (kind) => `${kind}-${++surfaceSeq}`;
  const createSurface = (surfaceId, components, dataModel) => ({ version: VERSION, createSurface: { surfaceId, catalogId: CATALOG_ID, sendDataModel: false, dataModel, components } });
  const updateComponents = (surfaceId, components) => ({ version: VERSION, updateComponents: { surfaceId, components } });
  const updateDataModel = (surfaceId, path, value) => ({ version: VERSION, updateDataModel: { surfaceId, path, value } });
  const event = (name, context) => ({ event: { name, context } });

  const SLOT_OPTIONS = [
    { label: 'Breakfast', value: 'breakfast' }, { label: 'Lunch', value: 'lunch' },
    { label: 'Snack', value: 'snack' }, { label: 'Dinner', value: 'dinner' },
  ];
  const SLOT_LABEL = Object.fromEntries(SLOT_OPTIONS.map((o) => [o.value, o.label]));

  function mealData(e) {
    return {
      entryId: e.id, slot: e.slot,
      heading: `Logged as ${SLOT_LABEL[e.slot].toLowerCase()} · ${e.timeLabel}`,
      items: e.items.map((it) => ({ name: it.name, unit: it.unit, qty: it.qty, low: it.kcal_low_per_unit, high: it.kcal_high_per_unit })),
      dirty: false,
    };
  }
  function mealCard(e, askSlot) {
    const sid = newSurfaceId('meal');
    const comps = [
      { id: 'root', component: 'Column', children: ['card', ...(askSlot ? ['slotQ', 'slotChips'] : [])] },
      { id: 'card', component: 'Card', child: 'cardBody' },
      { id: 'cardBody', component: 'Column', children: ['heading', 'items', 'div', 'totalRow', 'save'] },
      { id: 'heading', component: 'Text', variant: 'caption', text: { '@path': '/heading' } },
      { id: 'items', component: 'List', children: { path: '/items', componentId: 'itemRow' } },
      { id: 'itemRow', component: 'Row', justify: 'spaceBetween', align: 'center', children: ['itemText', 'itemQty'] },
      { id: 'itemText', component: 'Column', style: 'tight', children: ['itemName', 'itemKcal'] },
      { id: 'itemName', component: 'Text', text: { '@path': 'name' } },
      { id: 'itemKcal', component: 'Text', variant: 'caption', text: { '@call': 'kcalRange', args: { low: { '@path': 'low' }, high: { '@path': 'high' }, qty: { '@path': 'qty' } } } },
      { id: 'itemQty', component: 'Stepper', value: { '@path': 'qty' }, unit: { '@path': 'unit' }, min: 0.5, max: 6, step: 0.5, dirtyPath: '/dirty' },
      { id: 'div', component: 'Divider' },
      { id: 'totalRow', component: 'Row', justify: 'spaceBetween', align: 'center', children: ['totalLbl', 'totalVal'] },
      { id: 'totalLbl', component: 'Text', variant: 'label', text: 'Total' },
      { id: 'totalVal', component: 'Text', variant: 'label', text: { '@call': 'mealTotal', args: { items: { '@path': '/items' } } } },
      { id: 'save', component: 'Button', variant: 'borderless', visibleWhen: { '@path': '/dirty' }, child: 'saveTxt',
        action: event('update_portions', { entryId: { '@path': '/entryId' }, items: { '@path': '/items' } }) },
      { id: 'saveTxt', component: 'Text', text: 'Save portions' },
    ];
    if (askSlot) {
      comps.push(
        { id: 'slotQ', component: 'Text', variant: 'caption', text: 'Which meal was this?' },
        { id: 'slotChips', component: 'ChoiceChips', options: SLOT_OPTIONS, value: { '@path': '/slot' },
          action: event('change_meal_slot', { entryId: { '@path': '/entryId' }, slot: { '@path': '/slot' } }) },
      );
    }
    return [sid, createSurface(sid, comps, mealData(e))];
  }
  function choice(options, actionName, context) {
    const sid = newSurfaceId('choice');
    const comps = [
      { id: 'root', component: 'Column', children: ['chips'] },
      { id: 'chips', component: 'ChoiceChips', style: 'buttons', options, value: { '@path': '/picked' },
        action: event(actionName, { ...context, value: { '@path': '/picked' } }) },
    ];
    return [sid, createSurface(sid, comps, { picked: null })];
  }
  const answered = (surfaceId, label, replaceId) => updateComponents(surfaceId, [{ id: replaceId || 'chips', component: 'DoneLabel', text: label }]);
  function sameSession(played, synced) {
    const sid = newSurfaceId('session');
    // Left: what it is and where it came from. Right: its figure and when.
    const row = (k, w) => [
      { id: k, component: 'Card', child: `${k}r` },
      { id: `${k}r`, component: 'Row', justify: 'spaceBetween', align: 'center', children: [`${k}l`, `${k}x`] },
      { id: `${k}l`, component: 'Column', style: 'tight', children: [`${k}t`, `${k}s`] },
      { id: `${k}t`, component: 'Text', variant: 'label', text: w.title },
      { id: `${k}s`, component: 'Text', variant: 'caption', text: w.source },
      { id: `${k}x`, component: 'Column', style: 'tight end', children: [`${k}k`, `${k}m`] },
      { id: `${k}k`, component: 'Text', variant: 'label', text: w.kcal },
      { id: `${k}m`, component: 'Text', variant: 'caption', text: w.when },
    ];
    const comps = [
      { id: 'root', component: 'Column', children: ['c1', 'c2', 'buttons'] },
      ...row('c1', played), ...row('c2', synced),
      { id: 'buttons', component: 'Row', children: ['same', 'sep'] },
      { id: 'same', component: 'Button', variant: 'primary', child: 'sameT', action: event('same_session_answer', { choice: 'same' }) },
      { id: 'sameT', component: 'Text', text: 'Same session' },
      { id: 'sep', component: 'Button', variant: 'default', child: 'sepT', action: event('same_session_answer', { choice: 'separate' }) },
      { id: 'sepT', component: 'Text', text: 'Separate' },
    ];
    return [sid, createSurface(sid, comps, {})];
  }
  function chart(title, unit, bars) {
    const sid = newSurfaceId('chart');
    const args = { bars: { '@path': '/bars' }, selected: { '@path': '/selected' }, unit };
    const comps = [
      { id: 'root', component: 'Column', children: ['card'] },
      { id: 'card', component: 'Card', child: 'body' },
      { id: 'body', component: 'Column', children: ['head', 'bars', 'detail'] },
      { id: 'head', component: 'Row', justify: 'spaceBetween', align: 'center', children: ['title', 'total'] },
      { id: 'title', component: 'Text', variant: 'caption', text: title },
      { id: 'total', component: 'Text', variant: 'captionStrong', text: { '@call': 'barTotal', args } },
      { id: 'bars', component: 'BarChart', bars: { '@path': '/bars' }, unit, selected: { '@path': '/selected' } },
      { id: 'detail', component: 'Column', style: 'detail', children: ['detailTitle', 'detailBody'] },
      { id: 'detailTitle', component: 'Text', variant: 'label', text: { '@call': 'barDetailTitle', args } },
      { id: 'detailBody', component: 'Text', variant: 'caption', lines: true, text: { '@call': 'barDetailBody', args } },
    ];
    // The latest day starts picked, so the detail under the chart is never empty.
    return [sid, createSurface(sid, comps, { bars, selected: bars.length ? bars.length - 1 : null })];
  }

  /* ------------------------------------------------------------------ mock member */
  const MEMBER = { name: 'Testing', nutritionist: 'Nabila', programme: 'Diwali Glow', day: 12, target: 1600, diet: 'Vegetarian, eats eggs' };
  const PLAN = {
    breakfast: { must_have: 'Protein at breakfast', choices: [
      { label: 'Moong dal chilla x2 with mint chutney', kcal: [280, 340] }, { label: 'Vegetable poha, 1 katori, with curd', kcal: [300, 360] }] },
    lunch: { must_have: '1 katori dal or 100 g paneer, plus a bowl of salad first', choices: [
      { label: '2 phulkas, 1 katori dal, salad', kcal: [380, 440] }, { label: '1 katori rice, rajma, salad', kcal: [420, 480] },
      { label: 'Paneer bhurji with 1 phulka, salad', kcal: [400, 460] }] },
    snack: { must_have: 'Something with protein', choices: [
      { label: 'Roasted chana, a small handful', kcal: [120, 150] }, { label: 'Greek yoghurt with fruit', kcal: [150, 190] }] },
    dinner: { must_have: 'Light and early, protein first', choices: [
      { label: 'Paneer tikka with sauteed vegetables', kcal: [380, 440] }, { label: 'Vegetable khichdi, 1 katori, with curd', kcal: [360, 420] }] },
  };
  // Days before today: [time, slot, [[name, qty, unit, low, high, tags]]]
  const SEED = {
    6: [['08:15', 'breakfast', [['Filter coffee', 1, 'cup', 60, 80, ['coffee']], ['Vegetable poha', 1, 'katori', 250, 300, []]]],
      ['13:20', 'lunch', [['Phulka', 2, 'phulka', 70, 90, []], ['Dal', 1, 'katori', 120, 160, []]]],
      ['16:30', 'snack', [['Filter coffee', 1, 'cup', 60, 80, ['coffee']]]]],
    5: [['09:00', 'breakfast', [['Moong dal chilla', 2, 'chilla', 120, 150, []]]], ['11:10', 'snack', [['Cappuccino', 1, 'cup', 110, 140, ['coffee']]]]],
    4: [['08:40', 'breakfast', [['Idli', 3, 'idli', 55, 70, []], ['Sambar', 1, 'katori', 90, 130, []]]], ['20:15', 'dinner', [['Vegetable khichdi', 1, 'katori', 300, 360, []]]]],
    3: [['08:05', 'breakfast', [['Filter coffee', 1, 'cup', 60, 80, ['coffee']], ['Upma', 1, 'katori', 230, 280, []]]],
      ['17:00', 'snack', [['Cold coffee', 1, 'glass', 180, 240, ['coffee']]]],
      ['21:10', 'dinner', [['Filter coffee', 1, 'cup', 60, 80, ['coffee']], ['Paneer tikka', 1, 'plate', 300, 360, []]]]],
    2: [['08:20', 'breakfast', [['Filter coffee', 1, 'cup', 60, 80, ['coffee']], ['Besan chilla', 2, 'chilla', 110, 140, []]]]],
    1: [['12:50', 'lunch', [['Rajma', 1, 'katori', 180, 220, []], ['Rice', 1, 'katori', 180, 210, []]]]],
    0: [['08:30', 'breakfast', [['Cappuccino', 1, 'cup', 110, 140, ['coffee']], ['Boiled eggs', 2, 'egg', 70, 80, []]]]],
  };

  const pad = (n) => String(n).padStart(2, '0');
  const isoDay = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const hhmm = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const clock = (t) => { const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}:${pad(m)} ${h >= 12 ? 'PM' : 'AM'}`; };
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const fmtQty = (q) => (Number.isInteger(q) ? String(q) : String(q));
  const r10 = (n) => Math.round(n / 10) * 10; // same rounding as the card's catalog functions

  function kcalRange(items) {
    const lo = items.reduce((t, i) => t + i.qty * i.kcal_low_per_unit, 0);
    const hi = items.reduce((t, i) => t + i.qty * i.kcal_high_per_unit, 0);
    return [r10(lo), r10(hi)];
  }

  class Session {
    constructor(now) { this.reset(now); }
    reset(now) {
      this.now = now; this.entries = []; this.workouts = []; this.history = []; this.entrySurface = {}; this.seq = 0;
      surfaceSeq = 0;
      Object.entries(SEED).forEach(([back, meals]) => {
        const day = new Date(now); day.setDate(day.getDate() - Number(back));
        meals.forEach(([time, slot, items]) => this.addEntry(isoDay(day), time, slot, items.map(([name, qty, unit, lo, hi, tags]) => ({ name, qty, unit, kcal_low_per_unit: lo, kcal_high_per_unit: hi, tags }))));
      });
      this.workouts.push({ id: 'w1', day: isoDay(now), start: '07:05', title: `Day ${MEMBER.day} · Upper body`, source: 'From your workout plan', minutes: 32, kcal: 210, counts: true });
    }
    addEntry(day, time, slot, items) {
      this.seq += 1;
      const e = { id: `m${this.seq}`, day, time, timeLabel: clock(time), slot, items, skipped: false };
      this.entries.push(e);
      return e;
    }
    entry(id) { const e = this.entries.find((x) => x.id === id); if (!e) throw new Error(`no meal entry ${id}`); return e; }
  }

  function entrySummary(e) {
    const [lo, hi] = kcalRange(e.items);
    return { entry_id: e.id, day: e.day, time: e.time, slot: e.slot, items: e.items.map((i) => `${fmtQty(i.qty)} ${i.unit} ${i.name}`), kcal: `${lo}-${hi}`, skipped: e.skipped };
  }

  /* ------------------------------------------------------------------ tools */
  const fn = (name, description, properties, required) => ({ type: 'function', function: { name, description, parameters: { type: 'object', properties, required } } });
  const ITEM = { type: 'object', properties: {
    name: { type: 'string', description: "Dish name as the member would say it, e.g. 'Idli'" },
    qty: { type: 'number', description: 'How many units, e.g. 2' },
    unit: { type: 'string', description: 'Countable unit, singular: idli, phulka, katori, cup, glass, plate, piece, bowl' },
    kcal_low_per_unit: { type: 'number', description: 'Low end of calories for ONE unit' },
    kcal_high_per_unit: { type: 'number', description: 'High end of calories for ONE unit' } },
    required: ['name', 'qty', 'unit', 'kcal_low_per_unit', 'kcal_high_per_unit'] };
  const SLOT = { type: 'string', enum: ['breakfast', 'lunch', 'snack', 'dinner'] };
  const TOOLS = [
    fn('log_meal', 'Log food the member ate today, straight away (log first, ask after). If the member did not name the meal, guess the slot from the time and set slot_named false.',
      { items: { type: 'array', items: ITEM }, slot: SLOT, slot_named: { type: 'boolean' } }, ['items', 'slot', 'slot_named']),
    fn('update_meal', 'Change a logged meal: move it to another slot, or change item quantities after the member edits portions.',
      { entry_id: { type: 'string' }, slot: SLOT, items: { type: 'array', items: { type: 'object', properties: { name: { type: 'string' }, qty: { type: 'number' } }, required: ['name', 'qty'] } } }, ['entry_id']),
    fn('mark_meal_skipped', 'Record that the member is skipping a meal today.', { slot: SLOT }, ['slot']),
    fn('get_food_log', "Read the member's logged food between two dates (YYYY-MM-DD, inclusive). Optional query filters to matching foods (e.g. 'coffee' also matches cappuccino).",
      { from_day: { type: 'string' }, to_day: { type: 'string' }, query: { type: 'string' } }, ['from_day', 'to_day']),
    fn('get_plan_slot', "Read today's diet plan for one meal: the must-have and the choices.", { slot: SLOT }, ['slot']),
    fn('resolve_workout_overlap', "Apply the member's answer about whether a synced session is the same as the plan workout they played.",
      { choice: { type: 'string', enum: ['same', 'separate'] } }, ['choice']),
    fn('show_meal_card', 'UI: show the logged meal as a card under your reply, with portion steppers. ask_slot true adds Breakfast/Lunch/Snack/Dinner chips (use it when the member did not name the meal).',
      { entry_id: { type: 'string' }, ask_slot: { type: 'boolean' } }, ['entry_id', 'ask_slot']),
    fn('show_choice', "UI: show one-tap buttons under your reply. action_name says what a tap means: 'reminder_answer' or 'log_plan_choice'.",
      { options: { type: 'array', items: { type: 'object', properties: { label: { type: 'string' }, value: { type: 'string' } }, required: ['label', 'value'] } },
        action_name: { type: 'string', enum: ['reminder_answer', 'log_plan_choice'] }, slot: SLOT }, ['options', 'action_name']),
    fn('show_same_session', 'UI: show the played plan workout and the synced session side by side with Same session / Separate buttons.', {}, []),
    fn('show_chart', "UI: show a small bar chart card under your reply. One bar per day, oldest first, label like 'Mon 24'. Put what was logged that day in detail.",
      { title: { type: 'string' }, unit: { type: 'string', description: "e.g. 'coffees'" },
        bars: { type: 'array', items: { type: 'object', properties: { label: { type: 'string' }, value: { type: 'number' }, detail: { type: 'string' } }, required: ['label', 'value'] } } },
      ['title', 'unit', 'bars']),
  ];
  const STATUS = {
    log_meal: 'Making a note of your meal in your activity log', update_meal: 'Updating your activity log',
    mark_meal_skipped: 'Making a note in your activity log', get_food_log: 'Looking back through your activity log',
    get_plan_slot: 'Checking your diet plan', resolve_workout_overlap: 'Updating your workouts in your activity log',
    show_meal_card: 'Putting your meal together', show_choice: 'Working on it', show_same_session: 'Working on it', show_chart: 'Drawing that out for you',
  };

  function systemPrompt(s) {
    const n = s.now;
    const today = isoDay(n);
    const log = s.entries.filter((e) => e.day === today).map(entrySummary);
    const nowText = `${DAYS[n.getDay()]} ${pad(n.getDate())} ${MONTHS[n.getMonth()]} ${n.getFullYear()}, ${clock(hhmm(n))}`;
    return `You are Simi, the care coordinator in the HEAL app by Nourish with Sim. You chat with the member, ${MEMBER.name}. Their nutritionist is ${MEMBER.nutritionist}. Programme: ${MEMBER.programme}, day ${MEMBER.day}. Daily target ${MEMBER.target} kcal. Diet: ${MEMBER.diet}.
Now: ${nowText} (Asia/Kolkata). Today is ${today}.
Meal times: breakfast 7-10:59 am, lunch 12-3:59 pm, snack 11-11:59 am and 4-6:59 pm, dinner 7 pm-1:59 am. Before 7 am counts as breakfast.
Today's log so far: ${JSON.stringify(log)}

How you write: plain text only (no markdown, no asterisks, no bullet lists, no em dashes). One to three short, warm sentences. Calories are always a range ("about 320-410 kcal") because estimates from words or photos are not exact. Never give medical advice.

The app can show one small interactive card under your reply (A2UI). You choose it with a show_* tool. Rules:
- At most one show_* tool per reply. Call it before you write the reply, then write text that fits the card (don't repeat every number the card shows).
- Typing always works too; never tell the member they must tap.

Meals (log first, ask after):
- When the member says they ate something, or sends a food photo, call log_meal straight away. Never hold a log back to ask a question.
- If they didn't name the meal, guess the slot from the time (slot_named false), then call show_meal_card with ask_slot true. Reply in this shape: "Logged as your lunch, going by the time: 2 idlis with sambar and a filter coffee, about 320-410 kcal. Was it a different meal?"
- If they named the meal, call show_meal_card with ask_slot false.
- The calorie range you write is always the "kcal" that log_meal or update_meal returned, so it matches the card.
- A photo: say what you see in a few words. If you can't tell what it is, log your best reading and say so.
- Use a countable unit per item (idli, phulka, katori, cup) so the member can change portions.

Taps from a card arrive as the member's message plus a line "[Tapped in card ...: action ..., context ...]". Handle them:
- change_meal_slot: call update_meal with the new slot. Reply in one sentence ("Moved to your snack."). No new card.
- update_portions: call update_meal with the items and quantities from the context. Reply in one sentence with the total range exactly as update_meal returns it in "kcal" (never work it out yourself). No new card.
- same_session_answer: call resolve_workout_overlap. same: "Got it, that's one session. Day 12 stays in your log with 210 kcal, and the Google Health session stays without a figure so nothing is counted twice." separate: say both stay and both count.
- reminder_answer: value 'log_plan' -> call get_plan_slot for that slot, then show_choice with the plan's choices (value = the choice's label, action_name log_plan_choice, same slot) and ask which one they had. value 'other' -> ask what they had, no card. value 'skip' -> call mark_meal_skipped and reply kindly in one sentence, no card.
- log_plan_choice: call log_meal with that dish split into its parts, one item each with its own countable unit (e.g. "2 phulkas, 1 katori dal, salad" -> Phulka qty 2 unit phulka; Dal qty 1 unit katori; Salad qty 1 unit bowl), slot_named true, calories so the total sits inside the plan's range. Then show_meal_card with ask_slot false.

Questions about the past ("how many times", "how much", "this week", "last 7 days"): call get_food_log for the dates, count carefully, then call show_chart with one bar per day (include days with 0), and answer with the number in one sentence. Each bar's detail lists that day's matches in plain words, e.g. "Breakfast, filter coffee · Snack, cold coffee" (leave it out for 0 days). "This week" or "last 7 days" means the last 7 days including today.

App events arrive as "[Event: ...]". They are from the app, not the member; write a proactive message to the member:
- workout_synced: call show_same_session, then write only two short sentences in this shape: "Google Health just sent a 30-minute strength training session. Was it Day 12, Upper body?" The card shows times and calories, so don't repeat them.
- meal_reminder: a short, warm nudge for that meal (mention the plan's must-have lightly), then call show_choice with exactly these options: {"label":"Log my planned lunch","value":"log_plan"}, {"label":"Had something else","value":"other"}, {"label":"Skipping lunch today","value":"skip"} (use the right meal name), action_name reminder_answer, and the slot.
`;
  }

  /* ------------------------------------------------------------------ one turn */
  class Turn {
    constructor(session) { this.s = session; this.surface = null; this.updates = []; this.toolLog = []; }

    runTool(name, args) {
      const s = this.s;
      if (name === 'log_meal') {
        const items = (args.items || []).map((i) => ({ ...i, tags: /coffee|cappuccino/i.test(i.name) ? ['coffee'] : [] }));
        const e = s.addEntry(isoDay(s.now), hhmm(s.now), args.slot, items);
        const [lo, hi] = kcalRange(items);
        return { entry_id: e.id, slot: e.slot, kcal: `${lo}-${hi}`, logged: true };
      }
      if (name === 'update_meal') {
        const e = s.entry(args.entry_id);
        if (args.slot) e.slot = args.slot;
        (args.items || []).forEach((ch) => e.items.forEach((it) => { if (it.name.toLowerCase() === String(ch.name).toLowerCase()) it.qty = ch.qty; }));
        const sid = s.entrySurface[e.id];
        if (sid) this.updates.push(updateDataModel(sid, '/', mealData(e)));
        return entrySummary(e);
      }
      if (name === 'mark_meal_skipped') {
        const e = s.addEntry(isoDay(s.now), hhmm(s.now), args.slot, []);
        e.skipped = true;
        return { skipped: args.slot };
      }
      if (name === 'get_food_log') {
        const q = String(args.query || '').toLowerCase().trim();
        const days = {};
        for (let d = new Date(`${args.from_day}T12:00:00`); isoDay(d) <= args.to_day; d.setDate(d.getDate() + 1)) {
          days[`${isoDay(d)} (${DAYS[d.getDay()].slice(0, 3)} ${pad(d.getDate())})`] = [];
          if (Object.keys(days).length > 40) break;
        }
        const keyOf = (day) => Object.keys(days).find((k) => k.startsWith(day));
        s.entries.forEach((e) => {
          const k = keyOf(e.day); if (!k) return;
          e.items.forEach((it) => {
            const n = it.name.toLowerCase();
            if (!q || n.includes(q) || (it.tags || []).includes(q) || (q === 'coffee' && n.includes('cappuccino'))) {
              days[k].push(`${e.slot[0].toUpperCase()}${e.slot.slice(1)} at ${clock(e.time)}: ${fmtQty(it.qty)} ${it.unit} ${n}`);
            }
          });
        });
        return { days };
      }
      if (name === 'get_plan_slot') return { slot: args.slot, ...PLAN[args.slot] };
      if (name === 'resolve_workout_overlap') {
        const synced = s.workouts.find((w) => w.source === 'from Google Health');
        if (synced) synced.counts = args.choice === 'separate';
        return { applied: args.choice, workouts: s.workouts };
      }
      if (name.startsWith('show_')) {
        if (this.surface) return { error: 'Only one card per reply; a card is already shown.' };
        let sid; let env;
        if (name === 'show_meal_card') {
          const e = s.entry(args.entry_id);
          [sid, env] = mealCard(e, !!args.ask_slot);
          s.entrySurface[e.id] = sid;
        } else if (name === 'show_choice') {
          [sid, env] = choice(args.options || [], args.action_name, { slot: args.slot || '' });
        } else if (name === 'show_same_session') {
          const played = s.workouts.find((w) => w.source === 'From your workout plan');
          const synced = s.workouts.find((w) => w.source === 'from Google Health');
          if (!synced) return { error: 'No synced session to compare.' };
          const card = (w) => ({ title: w.title, source: w.source[0].toUpperCase() + w.source.slice(1), kcal: `${w.kcal} kcal`, when: `${clock(w.start)} · ${w.minutes} min` });
          [sid, env] = sameSession(card(played), card(synced));
        } else if (name === 'show_chart') {
          [sid, env] = chart(args.title || '', args.unit || '', args.bars || []);
        } else return { error: `unknown tool ${name}` };
        this.surface = [sid, env];
        return { shown: true, surface_id: sid };
      }
      return { error: `unknown tool ${name}` };
    }

    async *run(userContent, llm) {
      const s = this.s;
      s.history.push({ role: 'user', content: userContent });
      if (this.updates.length) { yield { type: 'a2ui', messages: this.updates }; this.updates = []; }
      yield { type: 'status', text: 'Reading through your message' };
      let reply = '';
      let nudged = false;
      for (let step = 0; step < 8; step++) {
        const msg = await llm([{ role: 'system', content: systemPrompt(s) }, ...s.history], TOOLS);
        const calls = msg.tool_calls || [];
        const content = clean(msg.content || '');
        if (!calls.length && !content && !nudged) {
          // An empty answer: ask once more rather than give up.
          nudged = true;
          s.history.push({ role: 'user', content: '[App: your last answer was empty. Call the tools you need, then write your reply to the member.]' });
          continue;
        }
        const entry = { role: 'assistant', content };
        if (calls.length) entry.tool_calls = calls;
        s.history.push(entry);
        if (!calls.length) {
          const [text, leaked] = splitLeakedCalls(content);
          reply = text;
          for (const [name, args] of leaked) {
            // The model sometimes writes a tool call's arguments as text. Run it as the call it meant.
            if (name.startsWith('show_') && this.surface) continue;
            yield { type: 'status', text: STATUS[name] || 'Working on it' };
            this.toolLog.push({ name, args, result: this.runTool(name, args), repaired: true });
            if (this.updates.length) { yield { type: 'a2ui', messages: this.updates }; this.updates = []; }
          }
          if (leaked.length) {
            entry.content = reply;
            if (!reply) {
              const ran = this.toolLog.filter((t) => t.repaired).map((t) => ({ tool: t.name, result: t.result }));
              s.history.push({ role: 'user', content: `[App: these ran: ${JSON.stringify(ran)}. Now write your reply to the member, or call the next tool.]` });
              continue;
            }
          }
          break;
        }
        for (const tc of calls) {
          const name = tc.function.name;
          let args = {};
          try { args = JSON.parse(tc.function.arguments || '{}'); } catch { args = {}; }
          yield { type: 'status', text: STATUS[name] || 'Working on it' };
          let result;
          try { result = this.runTool(name, args); } catch (err) { result = { error: String(err.message || err) }; }
          this.toolLog.push({ name, args, result });
          s.history.push({ role: 'tool', tool_call_id: tc.id, content: JSON.stringify(result) });
        }
        if (this.updates.length) { yield { type: 'a2ui', messages: this.updates }; this.updates = []; }
        if (content && this.surface && calls.every((c) => c.function.name.startsWith('show_'))) { reply = content; break; }
      }
      // Photos are sent once; later calls keep a note instead of the image, so requests stay small.
      s.history.forEach((m) => {
        if (Array.isArray(m.content)) m.content = m.content.map((p) => (p.type === 'image_url' ? { type: 'text', text: '(a photo the member sent)' } : p));
      });
      yield { type: 'done', reply: reply || "Sorry, I couldn't finish that. Could you say it again?", surface: this.surface ? this.surface[1] : null, tools: this.toolLog };
    }
  }

  function guessTool(o) {
    if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
    const args = o.arguments || o.parameters;
    if (o.name && args && typeof args === 'object') return [o.name, args];
    const has = (...k) => k.every((x) => x in o);
    if (has('options', 'action_name')) return ['show_choice', o];
    if (has('bars')) return ['show_chart', o];
    if (has('entry_id', 'ask_slot')) return ['show_meal_card', o];
    if (has('items', 'slot', 'slot_named')) return ['log_meal', o];
    return null;
  }
  /* Pull JSON objects that look like tool calls out of reply text. */
  function splitLeakedCalls(text) {
    const found = []; let out = ''; let i = 0;
    while (i < text.length) {
      const j = text.indexOf('{', i);
      if (j < 0) { out += text.slice(i); break; }
      let depth = 0; let end = -1; let inStr = false; let esc = false;
      for (let k = j; k < text.length; k++) {
        const ch = text[k];
        if (inStr) { if (esc) esc = false; else if (ch === '\\') esc = true; else if (ch === '"') inStr = false; continue; }
        if (ch === '"') inStr = true; else if (ch === '{') depth++; else if (ch === '}') { depth--; if (!depth) { end = k + 1; break; } }
      }
      if (end < 0) { out += text.slice(i); break; }
      let hit = null;
      try { hit = guessTool(JSON.parse(text.slice(j, end))); } catch { hit = null; }
      if (hit) { found.push(hit); out += text.slice(i, j); } else out += text.slice(i, end);
      i = end;
    }
    out = out.replace(/<\/?tool_call>|```(json)?/g, '').replace(/\s+\n|\n{3,}/g, '\n\n').trim();
    return [out, found];
  }
  function clean(text) {
    return text.replace(/<think>[\s\S]*?<\/think>/g, '').replace(/\*\*/g, '').replace(/—/g, ', ').replace(/–/g, '-').trim();
  }

  const events = {
    workoutSynced(s) {
      if (!s.workouts.some((w) => w.source === 'from Google Health')) {
        s.workouts.push({ id: 'w2', day: isoDay(s.now), start: '07:08', title: 'Strength training', source: 'from Google Health', minutes: 30, kcal: 180, counts: true });
      }
      return '[Event: workout_synced. Google Health just sent a session: Strength training, 30 min, 7:08-7:38 am, 180 kcal. Today\'s plan workout Day 12, Upper body was played in the app 7:05-7:37 am, 210 kcal.]';
    },
    mealReminder(slot) {
      return `[Event: meal_reminder for ${slot}. It is the member's ${slot} reminder time and ${slot} isn't logged yet. Slot: ${slot}.]`;
    },
  };

  window.SimiEngine = { Session, Turn, events, answered, splitLeakedCalls, kcalRange };
})();
