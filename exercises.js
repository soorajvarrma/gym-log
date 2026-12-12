// Exercise library, default plan, illustrations and descriptions.
// Everything here works offline.

const CATS = {
  heavy:    { label: 'Heavy compound', repMin: 6,  repMax: 10, rest: 180 },
  compound: { label: 'Compound',       repMin: 8,  repMax: 12, rest: 150 },
  iso:      { label: 'Isolation',      repMin: 10, repMax: 15, rest: 90 },
  small:    { label: 'Small muscle',   repMin: 12, repMax: 20, rest: 75 },
};

const MUSCLES = {
  chest: 'Chest', back: 'Back (lats & upper back)', frontdelt: 'Front delts', sidedelt: 'Side delts',
  reardelt: 'Rear delts', biceps: 'Biceps', triceps: 'Triceps', quads: 'Quads',
  hams: 'Hamstrings', glutes: 'Glutes', calves: 'Calves',
};

// m = muscle contribution per set (1 = main target, 0.5 = helper)
const EX = {
  bench_bb: { name: 'Barbell bench press', ill: 'bench_press', impl: 'bar', cat: 'heavy', inc: 2.5, m: { chest: 1, triceps: .5, frontdelt: .5 }, alts: ['bench_db', 'chest_press_machine', 'incline_bb'] },
  bench_db: { name: 'Dumbbell bench press', ill: 'bench_press', impl: 'db', cat: 'compound', inc: 2, m: { chest: 1, triceps: .5, frontdelt: .5 }, alts: ['bench_bb', 'chest_press_machine'] },
  incline_db: { name: 'Incline dumbbell press', ill: 'incline_press', impl: 'db', cat: 'compound', inc: 2, m: { chest: 1, frontdelt: .5, triceps: .5 }, alts: ['incline_bb', 'incline_machine', 'bench_db'] },
  incline_bb: { name: 'Incline barbell press', ill: 'incline_press', impl: 'bar', cat: 'heavy', inc: 2.5, m: { chest: 1, frontdelt: .5, triceps: .5 }, alts: ['incline_db', 'incline_machine'] },
  incline_machine: { name: 'Incline machine press', ill: 'incline_press', impl: 'handle', cat: 'compound', inc: 2.5, m: { chest: 1, frontdelt: .5, triceps: .5 }, alts: ['incline_db', 'incline_bb'] },
  chest_press_machine: { name: 'Machine chest press', ill: 'chest_press_machine', impl: 'handle', cat: 'compound', inc: 2.5, m: { chest: 1, triceps: .5, frontdelt: .5 }, alts: ['bench_db', 'bench_bb'] },
  pec_deck: { name: 'Pec deck fly', ill: 'pec_deck', impl: 'handle', cat: 'iso', inc: 2.5, m: { chest: 1 }, alts: ['cable_fly', 'db_fly'] },
  cable_fly: { name: 'Cable fly', ill: 'pec_deck', impl: 'handle', cat: 'iso', inc: 2.5, m: { chest: 1 }, alts: ['pec_deck', 'db_fly'] },
  db_fly: { name: 'Dumbbell fly', ill: 'pec_deck', impl: 'db', cat: 'iso', inc: 2, m: { chest: 1 }, alts: ['pec_deck', 'cable_fly'] },

  pulldown_wide: { name: 'Lat pulldown (overhand grip)', ill: 'pulldown_wide', impl: 'bar', cat: 'compound', inc: 2.5, m: { back: 1, biceps: .5 }, alts: ['pulldown_neutral', 'pullup_assisted', 'single_arm_pulldown'] },
  pulldown_neutral: { name: 'Lat pulldown (neutral grip)', ill: 'pulldown_neutral', impl: 'handle', cat: 'compound', inc: 2.5, m: { back: 1, biceps: .5 }, alts: ['pulldown_wide', 'single_arm_pulldown', 'pullup_assisted'] },
  pullup_assisted: { name: 'Assisted pull-up', ill: 'pulldown_wide', impl: 'bar', cat: 'compound', inc: 2.5, m: { back: 1, biceps: .5 }, alts: ['pulldown_wide', 'pulldown_neutral'] },
  single_arm_pulldown: { name: 'Single-arm cable pulldown', ill: 'pulldown_neutral', impl: 'handle', cat: 'compound', inc: 2.5, m: { back: 1, biceps: .5 }, alts: ['pulldown_neutral', 'pulldown_wide'] },
  row_cs_neutral: { name: 'Chest-supported row (neutral grip)', ill: 'row_cs', impl: 'handle', cat: 'compound', inc: 5, m: { back: 1, biceps: .5, reardelt: .5 }, alts: ['row_cs_wide', 'db_row_incline', 'seated_cable_row'] },
  row_cs_wide: { name: 'Chest-supported row (overhand, elbows out)', ill: 'row_cs', impl: 'handle', cat: 'compound', inc: 5, m: { back: 1, reardelt: .5, biceps: .5 }, alts: ['row_cs_neutral', 'db_row_incline', 'seated_cable_row'] },
  db_row_incline: { name: 'Incline dumbbell row', ill: 'row_cs', impl: 'db', cat: 'compound', inc: 2, m: { back: 1, biceps: .5, reardelt: .5 }, alts: ['row_cs_neutral', 'row_cs_wide'] },
  seated_cable_row: { name: 'Seated cable row', ill: 'row_cable', impl: 'cable', cat: 'compound', inc: 2.5, m: { back: 1, biceps: .5, reardelt: .5 }, alts: ['row_cs_neutral', 'row_cs_wide'] },

  db_shoulder_press: { name: 'Dumbbell shoulder press', ill: 'shoulder_press', impl: 'db', cat: 'compound', inc: 2, m: { frontdelt: 1, triceps: .5, sidedelt: .25 }, alts: ['machine_shoulder_press', 'bb_ohp'] },
  machine_shoulder_press: { name: 'Machine shoulder press', ill: 'shoulder_press', impl: 'handle', cat: 'compound', inc: 2.5, m: { frontdelt: 1, triceps: .5, sidedelt: .25 }, alts: ['db_shoulder_press', 'bb_ohp'] },
  bb_ohp: { name: 'Barbell overhead press', ill: 'shoulder_press', impl: 'bar', cat: 'heavy', inc: 2.5, m: { frontdelt: 1, triceps: .5, sidedelt: .25 }, alts: ['db_shoulder_press', 'machine_shoulder_press'] },
  lat_raise_machine: { name: 'Lateral raise machine', ill: 'lat_raise', impl: 'pad', cat: 'small', inc: 2.5, m: { sidedelt: 1 }, alts: ['lat_raise_cable', 'lat_raise_db'] },
  lat_raise_cable: { name: 'Cable lateral raise', ill: 'lat_raise', impl: 'cable', cat: 'small', inc: 2.5, m: { sidedelt: 1 }, alts: ['lat_raise_machine', 'lat_raise_db'] },
  lat_raise_db: { name: 'Dumbbell lateral raise', ill: 'lat_raise', impl: 'db', cat: 'small', inc: 1, m: { sidedelt: 1 }, alts: ['lat_raise_machine', 'lat_raise_cable'] },
  reverse_fly_machine: { name: 'Reverse fly (pec deck machine)', ill: 'reverse_fly', impl: 'handle', cat: 'small', inc: 2.5, m: { reardelt: 1 }, alts: ['reverse_fly_db', 'face_pull'] },
  reverse_fly_db: { name: 'Bent-over dumbbell reverse fly', ill: 'reverse_fly', impl: 'db', cat: 'small', inc: 1, m: { reardelt: 1 }, alts: ['reverse_fly_machine', 'face_pull'] },
  face_pull: { name: 'Cable face pull', ill: 'reverse_fly', impl: 'handle', cat: 'small', inc: 2.5, m: { reardelt: 1, back: .25 }, alts: ['reverse_fly_machine', 'reverse_fly_db'] },

  pushdown: { name: 'Cable pushdown', ill: 'pushdown', impl: 'cable', cat: 'iso', inc: 2.5, m: { triceps: 1 }, alts: ['rope_pushdown', 'cable_oh_ext', 'db_oh_ext'] },
  rope_pushdown: { name: 'Rope pushdown', ill: 'pushdown', impl: 'cable', cat: 'iso', inc: 2.5, m: { triceps: 1 }, alts: ['pushdown', 'cable_oh_ext'] },
  db_oh_ext: { name: 'Dumbbell overhead triceps extension', ill: 'oh_ext', impl: 'db', cat: 'iso', inc: 2, m: { triceps: 1 }, alts: ['cable_oh_ext', 'pushdown'] },
  cable_oh_ext: { name: 'Cable overhead triceps extension', ill: 'oh_ext_cable', impl: 'cable', cat: 'iso', inc: 2.5, m: { triceps: 1 }, alts: ['db_oh_ext', 'pushdown', 'rope_pushdown'] },
  hammer_curl: { name: 'Hammer curl', ill: 'curl_standing', impl: 'db', cat: 'iso', inc: 1, m: { biceps: 1 }, alts: ['db_curl', 'cable_curl', 'ez_curl'] },
  db_curl: { name: 'Dumbbell curl', ill: 'curl_standing', impl: 'db', cat: 'iso', inc: 1, m: { biceps: 1 }, alts: ['hammer_curl', 'cable_curl', 'incline_db_curl'] },
  ez_curl: { name: 'EZ-bar curl', ill: 'curl_standing', impl: 'bar', cat: 'iso', inc: 2.5, m: { biceps: 1 }, alts: ['db_curl', 'cable_curl'] },
  cable_curl: { name: 'Cable curl', ill: 'curl_cable', impl: 'cable', cat: 'iso', inc: 2.5, m: { biceps: 1 }, alts: ['db_curl', 'ez_curl', 'hammer_curl'] },
  incline_db_curl: { name: 'Incline dumbbell curl', ill: 'curl_incline', impl: 'db', cat: 'iso', inc: 1, m: { biceps: 1 }, alts: ['db_curl', 'cable_curl'] },

  squat_bb: { name: 'Barbell back squat', ill: 'squat', impl: 'bar', cat: 'heavy', inc: 2.5, m: { quads: 1, glutes: .5 }, alts: ['smith_squat', 'hack_squat', 'leg_press'] },
  smith_squat: { name: 'Smith machine squat', ill: 'squat', impl: 'bar', cat: 'heavy', inc: 2.5, m: { quads: 1, glutes: .5 }, alts: ['squat_bb', 'hack_squat'] },
  hack_squat: { name: 'Hack squat', ill: 'hack_squat', impl: 'none', cat: 'heavy', inc: 5, m: { quads: 1, glutes: .5 }, alts: ['pendulum_squat', 'leg_press', 'smith_squat'] },
  pendulum_squat: { name: 'Pendulum squat', ill: 'hack_squat', impl: 'none', cat: 'heavy', inc: 5, m: { quads: 1, glutes: .5 }, alts: ['hack_squat', 'leg_press'] },
  leg_press: { name: 'Leg press', ill: 'leg_press', impl: 'none', cat: 'compound', inc: 5, m: { quads: 1, glutes: .5 }, alts: ['hack_squat', 'pendulum_squat'] },
  leg_ext: { name: 'Leg extension', ill: 'leg_ext', impl: 'none', cat: 'iso', inc: 2.5, m: { quads: 1 }, alts: [] },
  seated_leg_curl: { name: 'Seated leg curl', ill: 'leg_curl_seated', impl: 'none', cat: 'iso', inc: 2.5, m: { hams: 1 }, alts: ['lying_leg_curl'] },
  lying_leg_curl: { name: 'Lying leg curl', ill: 'leg_curl_lying', impl: 'none', cat: 'iso', inc: 2.5, m: { hams: 1 }, alts: ['seated_leg_curl'] },
  rdl_bb: { name: 'Romanian deadlift (barbell)', ill: 'rdl', impl: 'bar', cat: 'heavy', inc: 2.5, m: { hams: 1, glutes: .5 }, alts: ['rdl_db'] },
  rdl_db: { name: 'Romanian deadlift (dumbbell)', ill: 'rdl', impl: 'db', cat: 'compound', inc: 2, m: { hams: 1, glutes: .5 }, alts: ['rdl_bb'] },
  bss: { name: 'Bulgarian split squat', ill: 'bss', impl: 'db', cat: 'compound', inc: 2, perSide: true, m: { quads: 1, glutes: 1 }, alts: ['walking_lunge', 'reverse_lunge'] },
  walking_lunge: { name: 'Walking lunge', ill: 'lunge', impl: 'db', cat: 'compound', inc: 2, perSide: true, m: { quads: 1, glutes: 1 }, alts: ['bss', 'reverse_lunge'] },
  reverse_lunge: { name: 'Reverse lunge', ill: 'lunge', impl: 'db', cat: 'compound', inc: 2, perSide: true, m: { quads: 1, glutes: 1 }, alts: ['bss', 'walking_lunge'] },
  calf_standing_db: { name: 'Standing calf raise (dumbbell)', ill: 'calf_standing', impl: 'db', cat: 'small', inc: 2, m: { calves: 1 }, alts: ['calf_standing_machine', 'calf_seated'] },
  calf_standing_machine: { name: 'Standing calf raise (machine)', ill: 'calf_standing', impl: 'shoulderpad', cat: 'small', inc: 5, m: { calves: 1 }, alts: ['calf_standing_db', 'calf_seated'] },
  calf_seated: { name: 'Seated calf raise', ill: 'calf_seated', impl: 'none', cat: 'small', inc: 5, m: { calves: 1 }, alts: ['calf_standing_machine', 'calf_standing_db'] },
};

const DAYS = {
  UA: 'Upper A', UB: 'Upper B', LA: 'Lower A', LB: 'Lower B',
};

// g = superset group letter (exercises sharing a letter are done back to back)
const DEFAULT_PLAN = {
  UA: [
    { ex: 'bench_bb', sets: 3 }, { ex: 'pulldown_wide', sets: 3 }, { ex: 'db_shoulder_press', sets: 3 },
    { ex: 'row_cs_neutral', sets: 3 }, { ex: 'lat_raise_machine', sets: 3 }, { ex: 'reverse_fly_machine', sets: 3 },
    { ex: 'pushdown', sets: 2, g: 'A' }, { ex: 'hammer_curl', sets: 2, g: 'A' },
  ],
  UB: [
    { ex: 'incline_db', sets: 3 }, { ex: 'pulldown_neutral', sets: 3 }, { ex: 'row_cs_wide', sets: 3 },
    { ex: 'pec_deck', sets: 3 }, { ex: 'lat_raise_machine', sets: 3 },
    { ex: 'incline_db_curl', sets: 2, g: 'A' }, { ex: 'db_oh_ext', sets: 2, g: 'A' },
  ],
  LA: [
    { ex: 'squat_bb', sets: 3 }, { ex: 'seated_leg_curl', sets: 3 }, { ex: 'leg_ext', sets: 3 },
    { ex: 'calf_standing_db', sets: 3 },
    { ex: 'lat_raise_cable', sets: 3, g: 'A' }, { ex: 'reverse_fly_machine', sets: 3, g: 'A' },
  ],
  LB: [
    { ex: 'rdl_bb', sets: 3 }, { ex: 'hack_squat', sets: 3 }, { ex: 'seated_leg_curl', sets: 3 },
    { ex: 'walking_lunge', sets: 3 }, { ex: 'calf_seated', sets: 3 },
    { ex: 'cable_curl', sets: 3, g: 'A' }, { ex: 'cable_oh_ext', sets: 3, g: 'A' },
  ],
};

// ---------- Illustrations ----------
// Panels are 300 x 240. Points: H head, S shoulder, E elbow, W hand, P hip, K knee, A ankle, T toe.
// view: side | front (mirrored) | top (seen from above, mirrored)
const r = (x, y, w, h) => ({ t: 'rect', x, y, w, h });
const ln = (x1, y1, x2, y2, w) => ({ t: 'line', x1, y1, x2, y2, w });
const ci = (x, y, rr) => ({ t: 'circle', x, y, r: rr });

const STAND = { H: [142, 40], S: [140, 62], P: [136, 124], K: [141, 174], A: [136, 220], T: [152, 226] };
const INCLINE_BODY = { H: [76, 84], S: [88, 102], P: [140, 156], K: [190, 150], A: [196, 220], T: [212, 226] };
const INCLINE_PROPS = [r(118, 165, 62, 10), ln(130, 165, 70, 95, 10), r(140, 175, 8, 53)];
const SEAT_SIDE = [r(70, 150, 72, 10), r(64, 70, 10, 82), r(100, 160, 8, 68)];
const SEATED_SIDE = { H: [90, 62], S: [86, 84], P: [90, 142], K: [140, 145], E: [96, 116], W: [116, 138] };
const FRONT_SEATED = { H: [150, 62], S: [127, 84], P: [138, 155], K: [132, 176], A: [132, 218], T: [128, 226] };

const ILL = {
  bench_press: {
    view: 'side', props: [r(40, 167, 180, 12), r(60, 179, 8, 49), r(195, 179, 8, 49)],
    base: { H: [55, 150], S: [78, 150], P: [165, 152], K: [210, 135], A: [228, 215], T: [246, 222] },
    panels: [
      { t: 'Start: arms locked', pose: { E: [80, 116], W: [82, 84] } },
      { t: 'Bottom: bar to lower chest', pose: { E: [98, 180], W: [104, 140] }, arrow: 'M140 128 L134 70' },
    ],
  },
  incline_press: {
    view: 'side', props: INCLINE_PROPS, base: INCLINE_BODY,
    panels: [
      { t: 'Start: arms locked', pose: { E: [92, 68], W: [96, 36] } },
      { t: 'Bottom: weight to upper chest', pose: { E: [100, 132], W: [108, 96] }, arrow: 'M142 100 L134 42' },
    ],
  },
  chest_press_machine: {
    view: 'side', props: [r(98, 150, 62, 10), r(88, 68, 10, 84), r(120, 160, 8, 68)],
    base: { H: [117, 62], S: [112, 84], P: [112, 142], K: [165, 142], A: [168, 215], T: [184, 222] },
    panels: [
      { t: 'Start: handles at chest', pose: { E: [98, 106], W: [132, 90] }, arrow: 'M140 52 L196 52' },
      { t: 'End: arms pushed out', pose: { E: [146, 92], W: [182, 88] } },
    ],
  },
  pec_deck: {
    view: 'top', props: [r(80, 217, 140, 12)], base: { S: [100, 200] },
    panels: [
      { t: 'Start: arms open (top view)', pose: { E: [50, 190], W: [35, 155] }, arrow: ['M43 128 Q70 86 125 88', 'M257 128 Q230 86 175 88'] },
      { t: 'End: hands meet (top view)', pose: { E: [105, 143], W: [140, 110] } },
    ],
  },
  reverse_fly: {
    view: 'top', props: [r(110, 166, 80, 12)], base: { S: [100, 200] },
    panels: [
      { t: 'Start: arms in front (top view)', pose: { E: [118, 150], W: [138, 118] }, arrow: ['M118 100 Q50 105 28 168', 'M182 100 Q250 105 272 168'] },
      { t: 'End: arms out wide (top view)', pose: { E: [60, 198], W: [26, 196] } },
    ],
  },
  pulldown_wide: {
    view: 'front', props: [r(105, 160, 90, 10), r(100, 128, 100, 9)], cableTop: true, base: { H: [150, 48], S: [127, 70], P: [138, 150], K: [132, 172], A: [132, 218], T: [128, 226] },
    panels: [
      { t: 'Start: arms up, wide grip', pose: { E: [106, 40], W: [94, 12] } },
      { t: 'End: bar to upper chest', pose: { E: [100, 104], W: [104, 74] }, arrow: 'M250 28 L250 92' },
    ],
  },
  pulldown_neutral: {
    view: 'front', props: [r(105, 160, 90, 10), r(100, 128, 100, 9)], cableTop: true, base: { H: [150, 48], S: [127, 70], P: [138, 150], K: [132, 172], A: [132, 218], T: [128, 226] },
    panels: [
      { t: 'Start: arms up, palms facing', pose: { E: [126, 40], W: [138, 14] } },
      { t: 'End: elbows down to sides', pose: { E: [108, 108], W: [128, 80] }, arrow: 'M250 28 L250 92' },
    ],
  },
  row_cs: {
    view: 'side', props: [r(68, 165, 52, 10), r(152, 84, 12, 42), r(90, 175, 8, 53), ln(158, 126, 150, 175, 6)],
    base: { H: [160, 78], S: [142, 96], P: [95, 157], K: [140, 160], A: [150, 216], T: [166, 223] },
    panels: [
      { t: 'Start: arms reaching forward', pose: { E: [172, 112], W: [200, 126] }, arrow: 'M205 150 L135 150' },
      { t: 'End: elbows pulled back', pose: { E: [112, 114], W: [148, 120] } },
    ],
  },
  row_cable: {
    view: 'side', props: [r(60, 168, 80, 10), r(205, 128, 8, 44)], cable: [250, 150],
    base: { H: [100, 80], S: [100, 100], P: [95, 160], K: [150, 150], A: [200, 160], T: [208, 146] },
    panels: [
      { t: 'Start: arms forward, chest up', pose: { E: [132, 106], W: [166, 110] }, arrow: 'M175 66 L112 66' },
      { t: 'End: handle to belly', pose: { E: [74, 120], W: [110, 114] } },
    ],
  },
  shoulder_press: {
    view: 'front', props: [r(105, 160, 90, 10)], base: FRONT_SEATED,
    panels: [
      { t: 'Start: hands at ear level', pose: { E: [98, 106], W: [100, 74] }, arrow: 'M250 104 L250 34' },
      { t: 'End: arms overhead', pose: { E: [110, 50], W: [112, 18] } },
    ],
  },
  lat_raise: {
    view: 'front', props: [], cable: [150, 226], base: { H: [150, 40], S: [128, 62], P: [140, 128], K: [138, 176], A: [138, 220], T: [132, 226] },
    panels: [
      { t: 'Start: arms by your sides', pose: { E: [120, 98], W: [118, 132] }, arrow: ['M100 150 Q52 150 48 94', 'M200 150 Q248 150 252 94'] },
      { t: 'End: arms out to shoulder height', pose: { E: [92, 66], W: [58, 70] } },
    ],
  },
  pushdown: {
    view: 'side', props: [], cable: [176, 6], base: STAND,
    panels: [
      { t: 'Start: forearms up, elbows pinned', pose: { E: [140, 100], W: [170, 90] }, arrow: 'M196 88 L192 138' },
      { t: 'End: arms straight down', pose: { E: [140, 100], W: [146, 134] } },
    ],
  },
  curl_standing: {
    view: 'side', props: [], base: STAND,
    panels: [
      { t: 'Start: arms straight down', pose: { E: [140, 100], W: [143, 134] }, arrow: 'M168 142 Q198 110 176 72' },
      { t: 'End: weight curled up', pose: { E: [140, 100], W: [160, 70] } },
    ],
  },
  curl_cable: {
    view: 'side', props: [], cable: [205, 224], base: STAND,
    panels: [
      { t: 'Start: arms straight down', pose: { E: [140, 100], W: [143, 134] }, arrow: 'M168 142 Q198 110 176 72' },
      { t: 'End: handle curled up', pose: { E: [140, 100], W: [160, 70] } },
    ],
  },
  curl_incline: {
    view: 'side', props: INCLINE_PROPS, base: INCLINE_BODY,
    panels: [
      { t: 'Start: arms hanging behind you', pose: { E: [80, 136], W: [74, 168] }, arrow: 'M58 170 Q56 120 92 98' },
      { t: 'End: weight curled up', pose: { E: [80, 136], W: [100, 106] } },
    ],
  },
  oh_ext: {
    view: 'side', props: [r(108, 170, 62, 10), r(135, 180, 8, 48)],
    base: { H: [142, 80], S: [138, 102], P: [133, 162], K: [183, 162], A: [188, 220], T: [204, 226], E: [146, 66] },
    panels: [
      { t: 'Start: weight behind head', pose: { W: [124, 92] }, arrow: 'M182 96 L178 36' },
      { t: 'End: arms straight up', pose: { W: [150, 30] } },
    ],
  },
  oh_ext_cable: {
    view: 'side', props: [r(108, 170, 62, 10), r(135, 180, 8, 48)], cable: [60, 216],
    base: { H: [142, 80], S: [138, 102], P: [133, 162], K: [183, 162], A: [188, 220], T: [204, 226], E: [146, 66] },
    panels: [
      { t: 'Start: hands behind head', pose: { W: [124, 92] }, arrow: 'M182 96 L178 36' },
      { t: 'End: arms straight up', pose: { W: [150, 30] } },
    ],
  },
  squat: {
    view: 'side', props: [],
    panels: [
      { t: 'Start: standing tall', pose: { H: [152, 40], S: [146, 62], P: [140, 124], K: [146, 174], A: [140, 220], T: [156, 226], E: [162, 84], W: [138, 58] } },
      { t: 'Bottom: hips to knee height', pose: { H: [162, 104], S: [150, 124], P: [110, 180], K: [174, 178], A: [140, 220], T: [156, 226], E: [172, 146], W: [146, 120] }, arrow: 'M222 180 L216 96' },
    ],
  },
  hack_squat: {
    view: 'side', props: [ln(72, 32, 132, 200, 10), ln(150, 224, 215, 216, 6)],
    panels: [
      { t: 'Start: legs almost straight', pose: { H: [80, 46], S: [90, 66], P: [112, 130], K: [146, 174], A: [168, 214], T: [184, 220], E: [106, 92], W: [100, 68] } },
      { t: 'Bottom: knees forward, deep', pose: { H: [100, 90], S: [108, 110], P: [132, 174], K: [184, 156], A: [168, 214], T: [184, 220], E: [124, 136], W: [118, 112] }, arrow: 'M232 170 L222 90' },
    ],
  },
  leg_press: {
    view: 'side', props: [ln(30, 110, 82, 182, 10), ln(82, 186, 128, 186, 10), ln(150, 210, 265, 88, 4)],
    base: { H: [40, 98], S: [52, 120], P: [95, 174], E: [72, 150], W: [96, 168] },
    panels: [
      { t: 'Start: knees bent toward chest', pose: { K: [138, 118], A: [176, 140], T: [186, 128] }, props: [ln(168, 108, 200, 160, 8)], arrow: 'M200 182 L244 140' },
      { t: 'End: legs pushed out', pose: { K: [155, 140], A: [214, 108], T: [224, 96] }, props: [ln(206, 76, 238, 130, 8)] },
    ],
  },
  leg_ext: {
    view: 'side', props: SEAT_SIDE, base: SEATED_SIDE,
    panels: [
      { t: 'Start: knees bent', pose: { A: [142, 200], T: [158, 206] }, props: [ci(150, 196, 7)], arrow: 'M172 216 Q216 202 210 152' },
      { t: 'End: legs straight', pose: { A: [192, 138], T: [198, 122] }, props: [ci(192, 150, 7)] },
    ],
  },
  leg_curl_seated: {
    view: 'side', props: [...SEAT_SIDE, r(100, 124, 50, 8)], base: SEATED_SIDE,
    panels: [
      { t: 'Start: legs straight', pose: { A: [192, 140], T: [198, 124] }, props: [ci(190, 153, 7)], arrow: 'M206 166 Q200 216 145 216' },
      { t: 'End: heels pulled under', pose: { A: [120, 194], T: [132, 206] }, props: [ci(130, 184, 7)] },
    ],
  },
  leg_curl_lying: {
    view: 'side', props: [r(40, 152, 190, 10), r(60, 162, 8, 66), r(200, 162, 8, 66)],
    base: { H: [50, 132], S: [72, 141], P: [150, 141], K: [198, 141], E: [70, 162], W: [48, 170] },
    panels: [
      { t: 'Start: legs straight', pose: { A: [245, 139], T: [256, 152] }, props: [ci(242, 130, 7)], arrow: 'M262 118 Q262 78 226 72' },
      { t: 'End: heels toward glutes', pose: { A: [218, 94], T: [232, 86] }, props: [ci(226, 102, 7)] },
    ],
  },
  rdl: {
    view: 'side', props: [],
    panels: [
      { t: 'Start: standing tall', pose: { H: [152, 40], S: [146, 62], P: [140, 124], K: [143, 174], A: [140, 220], T: [156, 226], E: [150, 96], W: [152, 130] } },
      { t: 'Bottom: hips back, flat back', pose: { H: [198, 92], S: [178, 102], P: [118, 120], K: [148, 172], A: [140, 220], T: [156, 226], E: [178, 136], W: [178, 168] }, arrow: 'M230 170 L230 104' },
    ],
  },
  bss: {
    view: 'side', props: [r(18, 168, 72, 12), r(30, 180, 8, 48), r(70, 180, 8, 48)],
    panels: [
      { t: 'Start: back foot on bench', pose: { H: [146, 40], S: [144, 62], P: [140, 122], K: [148, 172], A: [150, 220], T: [166, 226], E: [142, 96], W: [142, 130], x: [[140, 122, 110, 168, 17], [110, 168, 80, 166, 13], [80, 166, 66, 162, 7]] } },
      { t: 'Bottom: back knee low', pose: { H: [142, 82], S: [138, 104], P: [128, 160], K: [172, 174], A: [150, 220], T: [166, 226], E: [134, 138], W: [134, 170], x: [[128, 160, 118, 208, 17], [118, 208, 80, 168, 13], [80, 168, 66, 163, 7]] }, arrow: 'M226 170 L226 108' },
    ],
  },
  lunge: {
    view: 'side', props: [],
    panels: [
      { t: 'Start: step forward', pose: { H: [146, 40], S: [144, 62], P: [140, 122], K: [166, 170], A: [176, 220], T: [192, 226], E: [142, 96], W: [142, 130], x: [[140, 122, 120, 172, 17], [120, 172, 100, 220, 13], [100, 220, 84, 226, 7]] } },
      { t: 'Bottom: back knee near floor', pose: { H: [140, 84], S: [138, 106], P: [134, 166], K: [182, 172], A: [176, 220], T: [192, 226], E: [134, 140], W: [134, 172], x: [[134, 166, 128, 216, 17], [128, 216, 94, 222, 13], [94, 222, 82, 226, 7]] }, arrow: 'M236 172 L236 110' },
    ],
  },
  calf_standing: {
    view: 'side', props: [r(128, 212, 60, 16)],
    panels: [
      { t: 'Start: heels down, stretched', pose: { H: [148, 40], S: [146, 62], P: [140, 124], K: [143, 172], A: [141, 220], T: [164, 212], E: [148, 96], W: [150, 130] } },
      { t: 'End: up on your toes', pose: { H: [152, 26], S: [150, 48], P: [146, 110], K: [149, 158], A: [149, 200], T: [166, 212], E: [152, 82], W: [154, 116] }, arrow: 'M216 205 L216 150' },
    ],
  },
  calf_seated: {
    view: 'side', props: [r(68, 150, 72, 10), r(62, 70, 10, 82), r(150, 206, 40, 14)],
    base: { H: [88, 62], S: [84, 84], P: [90, 142], E: [96, 116], W: [118, 128] },
    panels: [
      { t: 'Start: heels down, stretched', pose: { K: [145, 140], A: [146, 214], T: [170, 206] }, props: [r(126, 122, 44, 9)] },
      { t: 'End: heels up high', pose: { K: [147, 128], A: [150, 196], T: [170, 206] }, props: [r(128, 110, 44, 9)], arrow: 'M212 200 L212 150' },
    ],
  },
};

const C = { body: '#4F9CF0', body2: '#3A73B5', equip: '#8A8A85', plate: '#55534E', hub: '#B4B2A9', arrow: '#2EC48E', floor: '#3a3a38' };

function drawImpl(impl, view, W, E, S) {
  if (!W) return '';
  const [x, y] = W;
  if (impl === 'bar' && view === 'side') return `<circle cx="${x}" cy="${y}" r="17" fill="${C.plate}" stroke="${C.equip}" stroke-width="2"/><circle cx="${x}" cy="${y}" r="4" fill="${C.hub}"/>`;
  if (impl === 'db') return `<g fill="${C.plate}" stroke="${C.equip}" stroke-width="1.5"><rect x="${x - 12}" y="${y - 3}" width="24" height="6"/><rect x="${x - 15}" y="${y - 8}" width="7" height="16" rx="2"/><rect x="${x + 8}" y="${y - 8}" width="7" height="16" rx="2"/></g>`;
  if (impl === 'pad' && E) return `<rect x="${E[0] - 7}" y="${E[1] - 14}" width="14" height="28" rx="4" fill="${C.plate}" stroke="${C.equip}" stroke-width="2"/>`;
  if (impl === 'shoulderpad' && S) return `<rect x="${S[0] - 16}" y="${S[1] - 16}" width="32" height="9" rx="3" fill="${C.plate}" stroke="${C.equip}" stroke-width="2"/>`;
  if (impl === 'handle' || impl === 'cable') return `<rect x="${x - 6}" y="${y - 10}" width="12" height="20" rx="3" fill="${C.plate}" stroke="${C.equip}" stroke-width="1.5"/>`;
  return '';
}

function seg(a, b, w, col) {
  if (!a || !b) return '';
  return `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="${col || C.body}" stroke-width="${w}" stroke-linecap="round"/>`;
}

function drawProp(p) {
  if (p.t === 'rect') return `<rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" rx="3" fill="${C.equip}"/>`;
  if (p.t === 'line') return `<line x1="${p.x1}" y1="${p.y1}" x2="${p.x2}" y2="${p.y2}" stroke="${C.equip}" stroke-width="${p.w}" stroke-linecap="round"/>`;
  if (p.t === 'circle') return `<circle cx="${p.x}" cy="${p.y}" r="${p.r}" fill="${C.equip}"/>`;
  return '';
}

function panelSVG(key, idx, impl) {
  const tpl = ILL[key];
  const panel = tpl.panels[idx];
  const p = Object.assign({}, tpl.base || {}, panel.pose);
  const mir = (pt) => pt ? [300 - pt[0], pt[1]] : null;
  let s = `<svg viewBox="0 0 300 240" class="ill" xmlns="http://www.w3.org/2000/svg">`;
  if (tpl.view !== 'top') s += `<line x1="0" y1="229" x2="300" y2="229" stroke="${C.floor}" stroke-width="2"/>`;
  [...(tpl.props || []), ...(panel.props || [])].forEach(pr => { s += drawProp(pr); });
  const useCable = impl === 'cable' && tpl.cable;
  if (tpl.view === 'side') {
    (p.x || []).forEach(xx => { s += seg([xx[0], xx[1]], [xx[2], xx[3]], xx[4], C.body2); });
    if (useCable) s += `<line x1="${p.W[0]}" y1="${p.W[1]}" x2="${tpl.cable[0]}" y2="${tpl.cable[1]}" stroke="${C.equip}" stroke-width="1.5"/><circle cx="${tpl.cable[0]}" cy="${tpl.cable[1]}" r="4" fill="${C.equip}"/>`;
    s += seg(p.P, p.K, 17) + seg(p.K, p.A, 13) + seg(p.A, p.T, 7) + seg(p.S, p.P, 22) + seg(p.S, p.E, 11) + seg(p.E, p.W, 10);
    s += `<circle cx="${p.H[0]}" cy="${p.H[1]}" r="13" fill="${C.body}"/>`;
    s += drawImpl(impl, 'side', p.W, p.E, p.S);
  } else if (tpl.view === 'front') {
    const S2 = mir(p.S), E2 = mir(p.E), W2 = mir(p.W), P2 = mir(p.P), K2 = mir(p.K), A2 = mir(p.A), T2 = mir(p.T);
    if (tpl.cableTop && p.W) s += `<line x1="150" y1="0" x2="150" y2="${p.W[1]}" stroke="${C.equip}" stroke-width="1.5"/>`;
    if (useCable) { s += `<line x1="${p.W[0]}" y1="${p.W[1]}" x2="${tpl.cable[0]}" y2="${tpl.cable[1]}" stroke="${C.equip}" stroke-width="1.5"/><line x1="${W2[0]}" y1="${W2[1]}" x2="${tpl.cable[0]}" y2="${tpl.cable[1]}" stroke="${C.equip}" stroke-width="1.5"/>`; }
    if (p.P) s += seg(p.P, p.K, 17) + seg(p.K, p.A, 13) + seg(p.A, p.T, 7) + seg(P2, K2, 17) + seg(K2, A2, 13) + seg(A2, T2, 7);
    s += seg([150, p.S[1] + 6], [150, (p.P || [0, p.S[1] + 60])[1] - 4], 40);
    s += seg(p.S, S2, 14);
    s += seg(p.S, p.E, 11) + seg(p.E, p.W, 10) + seg(S2, E2, 11) + seg(E2, W2, 10);
    s += `<circle cx="${p.H[0]}" cy="${p.H[1]}" r="13" fill="${C.body}"/>`;
    if (impl === 'bar') {
      const y = p.W[1];
      s += `<line x1="${p.W[0] - 26}" y1="${y}" x2="${W2[0] + 26}" y2="${y}" stroke="${C.equip}" stroke-width="4" stroke-linecap="round"/>`;
      if (!tpl.cableTop) s += `<rect x="${p.W[0] - 32}" y="${y - 17}" width="8" height="34" rx="2" fill="${C.plate}" stroke="${C.equip}"/><rect x="${W2[0] + 24}" y="${y - 17}" width="8" height="34" rx="2" fill="${C.plate}" stroke="${C.equip}"/>`;
    } else {
      s += drawImpl(impl, 'front', p.W, p.E, p.S) + drawImpl(impl, 'front', W2, E2, S2);
      if (tpl.cableTop && p.W) s += `<line x1="${p.W[0]}" y1="${p.W[1]}" x2="${W2[0]}" y2="${W2[1]}" stroke="${C.equip}" stroke-width="3"/>`;
    }
  } else {
    const S2 = mir(p.S), E2 = mir(p.E), W2 = mir(p.W);
    s += seg(p.S, S2, 24) + seg(p.S, p.E, 12) + seg(p.E, p.W, 11) + seg(S2, E2, 12) + seg(E2, W2, 11);
    s += `<circle cx="150" cy="${p.S[1] - 2}" r="17" fill="${C.body}"/>`;
    s += drawImpl(impl, 'top', p.W) + drawImpl(impl, 'top', W2);
  }
  const arrows = panel.arrow ? (Array.isArray(panel.arrow) ? panel.arrow : [panel.arrow]) : [];
  arrows.forEach(d => { s += `<path d="${d}" fill="none" stroke="${C.arrow}" stroke-width="2" stroke-dasharray="5 4" marker-end="url(#ah)"/>`; });
  s += `<defs><marker id="ah" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M2 1L8 5L2 9" fill="none" stroke="${C.arrow}" stroke-width="1.6" stroke-linecap="round"/></marker></defs>`;
  return s + '</svg>';
}

function illustrationHTML(exId) {
  const e = EX[exId];
  const tpl = ILL[e.ill];
  return `<div class="ill-row">${tpl.panels.map((pn, i) => `<figure>${panelSVG(e.ill, i, e.impl)}<figcaption>${pn.t}</figcaption></figure>`).join('')}</div>`;
}

// ---------- Descriptions ----------
const D = (setup, steps, feel, mistakes, tip) => ({ setup, steps, feel, mistakes, tip });
const DESC = {
  bench_bb: D('Lie on the bench with your eyes under the bar. Feet flat on the floor, squeeze your shoulder blades together and down, and keep a small arch in your lower back. Grip a little wider than shoulder width.',
    ['Unrack the bar and hold it straight above your shoulders, arms locked.', 'Lower it slowly (about 2 seconds) to your lower chest, elbows at about 45° from your body.', 'Touch the chest lightly, no bounce.', 'Press back up and slightly back toward your face until your arms are locked.'],
    'Chest doing most of the work, with front shoulders and triceps helping.',
    ['Bouncing the bar off your chest', 'Elbows flared out to 90°, which strains the shoulders', 'Butt lifting off the bench'],
    'Use the safety bars or a spotter when you push close to failure.'),
  bench_db: D('Sit on a flat bench with dumbbells on your thighs, then lie back and kick them up to your chest. Shoulder blades squeezed, feet flat.',
    ['Press the dumbbells up until arms are straight, palms facing your feet.', 'Lower them slowly to the sides of your chest, elbows at about 45°.', 'Go down until you feel a good stretch across your chest.', 'Press back up, bringing them slightly together at the top.'],
    'A deeper chest stretch than the barbell version.',
    ['Dropping the dumbbells too fast at the bottom', 'Clanking them together at the top']),
  incline_db: D('Set the bench to about 30°. Sit back with dumbbells on your thighs, lie back and bring them to your shoulders. Shoulder blades squeezed, feet flat.',
    ['Press the dumbbells up over your upper chest until arms are straight.', 'Lower slowly to the sides of your upper chest, elbows at about 45°.', 'Get a deep stretch at the bottom.', 'Press back up.'],
    'Upper chest and front shoulders.',
    ['Bench set too steep (45°+ turns it into a shoulder press)', 'Shortening the range at the bottom']),
  incline_bb: D('Bench at about 30°. Eyes under the bar, shoulder blades squeezed, feet flat. Grip slightly wider than shoulders.',
    ['Unrack and hold the bar over your upper chest.', 'Lower it slowly to your upper chest, just below the collarbone.', 'Touch lightly without bouncing.', 'Press back up until arms are locked.'],
    'Upper chest, front shoulders and triceps.',
    ['Bench too steep', 'Bar drifting toward the stomach']),
  incline_machine: D('Adjust the seat so the handles line up with your upper chest. Sit back with your shoulder blades squeezed.',
    ['Grip the handles and press them out until your arms are straight.', 'Let them come back slowly until you feel a stretch in your chest.', 'Press again without letting the weight stack touch.'],
    'Upper chest.', ['Seat too low, so you press with your shoulders', 'Letting the weights crash between reps']),
  chest_press_machine: D('Adjust the seat so the handles are level with the middle of your chest. Sit tall, back against the pad, shoulder blades squeezed.',
    ['Press the handles forward until your arms are almost straight.', 'Bring them back slowly until you feel a stretch across your chest.', 'Keep your shoulders down away from your ears.'],
    'Chest, with triceps helping.', ['Shoulders shrugging up', 'Short, bouncy reps']),
  pec_deck: D('Set the seat so the handles are at mid-chest height. Sit tall with your back on the pad and hold the handles with a slight bend in your elbows.',
    ['Start with arms open wide, feeling a stretch across your chest.', 'Bring the handles together in a wide arc in front of your chest.', 'Pause and squeeze for 1 second when they meet.', 'Open back slowly, about 2 seconds.'],
    'A deep stretch and a strong squeeze in your chest.',
    ['Bending and straightening the elbows (turns it into a press)', 'Shoulders rolling forward', 'Letting the weights slam at the start']),
  cable_fly: D('Set both pulleys at shoulder height. Grab a handle in each hand and take a step forward, with a slight bend in your elbows.',
    ['Start with arms open wide and a stretch across your chest.', 'Bring your hands together in a wide hugging arc in front of your chest.', 'Squeeze for 1 second.', 'Open back slowly.'],
    'Chest squeeze at the end, stretch at the start.', ['Bending the elbows more as you go', 'Leaning too far forward']),
  db_fly: D('Lie on a flat bench holding dumbbells above your chest, palms facing each other, elbows slightly bent.',
    ['Open your arms out to the sides in a wide arc.', 'Go down until you feel a strong chest stretch (hands near chest level).', 'Bring them back up along the same arc.', 'Stop just before they touch.'],
    'A big stretch in the chest at the bottom.', ['Going too heavy and turning it into a press', 'Dropping too deep and straining the shoulders']),

  pulldown_wide: D('Set the knee pad so your thighs are locked in. Grip the bar with palms facing away, a bit wider than shoulder width.',
    ['Start with arms fully stretched up and lean back very slightly.', 'Pull the bar down to your upper chest, driving your elbows down and back.', 'Squeeze your back at the bottom for a moment.', 'Let the bar go back up slowly until your arms are straight.'],
    'The sides of your back (lats). Think "elbows to your pockets."',
    ['Leaning way back and turning it into a row', 'Pulling with your arms instead of your elbows', 'Not going all the way up at the top']),
  pulldown_neutral: D('Use the close grip handle with palms facing each other. Lock your thighs under the pad.',
    ['Start with arms fully stretched up.', 'Pull the handle down to your upper chest, keeping elbows close to your body.', 'Squeeze at the bottom.', 'Return slowly to a full stretch.'],
    'Lats, with a stronger stretch at the top than the wide grip.', ['Cutting the stretch short', 'Rocking your body to move the weight']),
  pullup_assisted: D('Set the assist weight (more weight = easier). Kneel or stand on the platform and grip the bar a bit wider than your shoulders.',
    ['Hang with arms straight.', 'Pull your chest up toward the bar, driving elbows down.', 'Get your chin over the bar.', 'Lower slowly to a full hang.'],
    'Lats and biceps.', ['Half reps', 'Swinging']),
  single_arm_pulldown: D('Set a cable high with a single handle. Kneel or sit facing it.',
    ['Start with your arm fully stretched up.', 'Pull your elbow down to your side.', 'Squeeze, then let it go back up slowly.', 'Do all reps on one side, then switch.'],
    'A strong stretch and squeeze on one side of your back.', ['Twisting your body to move the weight']),
  row_cs_neutral: D('Set the seat so the handles are level with your lower chest. Press your chest into the pad and use the vertical (palms facing) part of the grip.',
    ['Start with arms reaching forward and shoulders stretched.', 'Pull the handles back, keeping elbows close to your body.', 'Squeeze your shoulder blades together for a moment.', 'Let the handles go forward slowly.'],
    'Lats and middle of the back.', ['Lifting your chest off the pad', 'Seat too high, so you feel it mostly in your arms']),
  row_cs_wide: D('Same machine, but use the horizontal (overhand) part of the grip. Chest pressed into the pad.',
    ['Start with arms reaching forward.', 'Pull back with your elbows flared out about 45° from your body.', 'Squeeze your shoulder blades together.', 'Return slowly.'],
    'Upper back and rear shoulders.', ['Shrugging your shoulders up', 'Lifting your chest off the pad']),
  db_row_incline: D('Set a bench to about 30° and lie face down on it with a dumbbell in each hand.',
    ['Let the dumbbells hang straight down.', 'Row them up toward your hips, elbows close to your body.', 'Squeeze at the top.', 'Lower slowly.'],
    'Middle back and lats.', ['Lifting your head and chest off the bench']),
  seated_cable_row: D('Sit with feet on the platform and knees slightly bent. Grab the handle with a straight back.',
    ['Start with arms forward and a slight stretch in your back.', 'Pull the handle to your belly, chest up.', 'Squeeze your shoulder blades together.', 'Let it go forward slowly without rounding your lower back.'],
    'Middle back and lats.', ['Rocking back and forth', 'Rounding the lower back']),

  db_shoulder_press: D('Sit on a bench set upright (or nearly upright). Bring the dumbbells to shoulder height, palms facing forward.',
    ['Start with the dumbbells at ear level, elbows under your wrists.', 'Press up until your arms are straight overhead.', 'Lower slowly back to ear level.'],
    'Front shoulders, with triceps helping.', ['Arching your back a lot', 'Only coming down halfway']),
  machine_shoulder_press: D('Adjust the seat so the handles start at shoulder height. Sit tall, back on the pad.',
    ['Press the handles up until your arms are straight.', 'Lower slowly to shoulder height.'],
    'Front shoulders.', ['Seat too low or too high', 'Arching away from the pad']),
  bb_ohp: D('Stand with the bar on the front of your shoulders, grip just outside shoulder width. Squeeze your glutes and brace your stomach.',
    ['Press the bar straight up, moving your head back slightly so it clears.', 'Push your head through once the bar passes your forehead.', 'Lock out overhead.', 'Lower slowly to your shoulders.'],
    'Front shoulders and triceps.', ['Leaning far back', 'Pressing the bar forward instead of up']),
  lat_raise_machine: D('Adjust the seat so your shoulders line up with the machine\'s pivot point. Pads rest on the outside of your upper arms.',
    ['Start with arms by your sides.', 'Raise your elbows out to the sides until they reach shoulder height.', 'Pause for a moment.', 'Lower slowly, about 2 seconds.'],
    'The side of your shoulders.', ['Shoulder joint not lined up with the pivot', 'Shrugging the weight up with your traps']),
  lat_raise_cable: D('Set a cable at the lowest position. Stand side-on and hold the handle in the hand farther from the machine (or use two cables).',
    ['Start with your arm across your body.', 'Raise it out to the side to shoulder height.', 'Lower slowly.', 'Do all reps, then switch sides.'],
    'Side shoulder, with constant tension.', ['Leaning far away from the machine', 'Shrugging']),
  lat_raise_db: D('Stand with a dumbbell in each hand at your sides, slight lean forward.',
    ['Raise the dumbbells out to the sides, leading with your elbows.', 'Stop at shoulder height.', 'Lower slowly.'],
    'Side shoulders.', ['Swinging the weight up', 'Going above shoulder height with heavy weight']),
  reverse_fly_machine: D('Sit facing the pec deck pad. Set the handles to the rear position and grip them with arms straight in front of you.',
    ['Start with arms straight out in front.', 'Open your arms out wide and back in an arc.', 'Pause when your arms are in line with your body.', 'Return slowly.'],
    'The back of your shoulders.', ['Squeezing your shoulder blades hard (turns it into a back exercise)', 'Bending the elbows a lot']),
  reverse_fly_db: D('Hinge forward at the hips with a flat back, dumbbells hanging under your chest.',
    ['Raise the dumbbells out to the sides with a slight bend in the elbows.', 'Stop when arms are in line with your body.', 'Lower slowly.'],
    'Back of the shoulders.', ['Standing up as you lift', 'Using momentum']),
  face_pull: D('Set a cable at face height with a rope. Grab it with palms facing each other.',
    ['Start with arms straight in front.', 'Pull the rope toward your face, spreading your hands apart.', 'Finish with hands beside your ears.', 'Return slowly.'],
    'Rear shoulders and upper back.', ['Pulling to the chest instead of the face']),

  pushdown: D('Set the cable at the top position with a straight bar. Stand close, elbows pinned to your sides.',
    ['Start with forearms around parallel to the floor.', 'Push the bar down until your arms are fully straight.', 'Squeeze your triceps.', 'Let it come back up slowly, elbows staying still.'],
    'Back of your upper arms.', ['Elbows drifting forward', 'Leaning over and using bodyweight']),
  rope_pushdown: D('Set the cable at the top with a rope. Elbows pinned to your sides.',
    ['Push the rope down.', 'Spread your hands apart at the bottom.', 'Squeeze your triceps.', 'Return slowly.'],
    'Triceps.', ['Elbows moving forward']),
  db_oh_ext: D('Sit on an upright bench and hold one dumbbell with both hands over your head.',
    ['Lower the dumbbell slowly behind your head, elbows pointing up.', 'Get a deep stretch at the bottom.', 'Straighten your arms back up.'],
    'A strong stretch in the back of your arms.', ['Elbows flaring way out', 'Arching your back']),
  cable_oh_ext: D('Set a cable low with a rope. Face away from the machine with the rope behind your head.',
    ['Start with hands behind your head and elbows pointing forward.', 'Straighten your arms up and forward.', 'Squeeze at the top.', 'Return slowly to a deep stretch.'],
    'Triceps, with a big stretch.', ['Moving your elbows a lot']),
  hammer_curl: D('Stand tall with dumbbells at your sides, palms facing each other.',
    ['Keep your elbows at your sides.', 'Curl the dumbbells up, palms still facing each other.', 'Squeeze at the top.', 'Lower slowly to full arm length.'],
    'Biceps and forearms.', ['Swinging your body', 'Elbows moving forward']),
  db_curl: D('Stand tall with dumbbells at your sides, palms facing forward.',
    ['Curl the dumbbells up, keeping elbows by your sides.', 'Squeeze at the top.', 'Lower slowly all the way down.'],
    'Biceps.', ['Swinging', 'Half reps']),
  ez_curl: D('Hold an EZ bar on the angled grips, arms straight.',
    ['Curl the bar up, keeping elbows at your sides.', 'Squeeze at the top.', 'Lower slowly.'],
    'Biceps.', ['Leaning back to swing the weight']),
  cable_curl: D('Set a cable at the lowest position with a straight bar or handle. Stand facing it.',
    ['Start with arms straight down.', 'Curl up, keeping elbows by your sides.', 'Squeeze at the top.', 'Lower slowly.'],
    'Biceps, with tension the whole way.', ['Elbows drifting forward']),
  incline_db_curl: D('Set a bench to about 45-60° and lie back with dumbbells hanging straight down behind your body.',
    ['Let your arms hang so you feel a stretch in your biceps.', 'Curl up without moving your elbows forward.', 'Squeeze at the top.', 'Lower slowly to the full stretch.'],
    'A deep biceps stretch at the bottom.', ['Bringing elbows forward as you curl', 'Lifting your head off the bench']),

  squat_bb: D('Set the bar at upper chest height. Step under it so it sits on your upper back (not your neck). Feet about shoulder width, toes turned out slightly.',
    ['Brace your stomach and stand up to unrack.', 'Sit down and back, knees going out over your toes.', 'Go down until your hips are at least level with your knees.', 'Drive back up through your whole foot.'],
    'Quads and glutes.', ['Knees caving inward', 'Heels lifting', 'Chest collapsing forward'],
    'Always set the safety bars just below your bottom position.'),
  smith_squat: D('Set the bar on your upper back. Place your feet slightly in front of the bar.',
    ['Unlock the bar.', 'Squat down until hips are at knee height or lower.', 'Drive back up.'],
    'Quads and glutes.', ['Feet directly under the bar (strains the knees)']),
  hack_squat: D('Stand on the platform with your back flat on the pad and shoulders under the pads. Feet about shoulder width, in the middle of the platform.',
    ['Release the safety handles.', 'Lower slowly, letting your knees travel forward.', 'Go as deep as you can with your back flat on the pad.', 'Push back up without fully locking your knees.'],
    'Quads, a lot.', ['Half reps', 'Heels lifting off the platform', 'Lower back coming off the pad']),
  pendulum_squat: D('Stand on the platform with your back on the pad and shoulders under the pads.',
    ['Lower as deep as you can.', 'Keep your back on the pad.', 'Push back up.'],
    'Quads.', ['Short range of motion']),
  leg_press: D('Sit with your back flat on the pad. Feet shoulder width in the middle of the platform.',
    ['Release the safeties.', 'Lower the platform until your knees come toward your chest.', 'Stop before your lower back rounds off the pad.', 'Push back up without locking your knees.'],
    'Quads and glutes.', ['Lower back rolling off the pad', 'Locking knees hard at the top']),
  leg_ext: D('Adjust the back pad so your knees line up with the machine\'s pivot. The ankle pad sits just above your feet.',
    ['Start with knees bent.', 'Straighten your legs fully.', 'Squeeze your quads for 1 second at the top.', 'Lower slowly.'],
    'Front of your thighs.', ['Swinging the weight up', 'Lifting your hips off the seat']),
  seated_leg_curl: D('Adjust the back pad so your knees line up with the pivot. Lock the thigh pad down firmly. The leg pad sits just above your heels.',
    ['Start with legs straight out.', 'Pull your heels down and under the seat as far as you can.', 'Squeeze for 1 second.', 'Return slowly to straight legs.'],
    'Back of your thighs (hamstrings), with a stretch at the start.', ['Thigh pad too loose', 'Short reps that skip the stretch']),
  lying_leg_curl: D('Lie face down with your knees just past the edge of the pad and the leg pad just above your heels.',
    ['Curl your heels toward your glutes.', 'Squeeze at the top.', 'Lower slowly.'],
    'Hamstrings.', ['Hips lifting off the bench']),
  rdl_bb: D('Hold the bar at your thighs with an overhand grip (use straps if your grip fails first). Feet hip width, knees slightly bent.',
    ['Push your hips back as if closing a car door with your butt.', 'Let the bar slide down your thighs, back flat.', 'Go down until you feel a strong hamstring stretch (usually mid-shin).', 'Drive your hips forward to stand up.'],
    'A big stretch in your hamstrings, then glutes as you stand.', ['Rounding your back', 'Bending the knees a lot (turns it into a squat)', 'Bar drifting away from your legs']),
  rdl_db: D('Hold a dumbbell in each hand in front of your thighs. Knees slightly bent.',
    ['Push your hips back, dumbbells close to your legs.', 'Lower until you feel a strong hamstring stretch.', 'Drive your hips forward to stand.'],
    'Hamstrings and glutes.', ['Rounding the back']),
  bss: D('Stand about two steps in front of a bench. Place the top of your back foot on the bench. Dumbbells at your sides (straps help).',
    ['Lower straight down until your back knee is close to the floor.', 'Keep most of your weight on the front foot.', 'Push through your front heel to stand.', 'Do all reps on one leg, then switch.'],
    'Front leg quads and glutes. A slight forward lean works the glutes more.', ['Front foot too close to the bench', 'Pushing off the back leg']),
  walking_lunge: D('Stand tall with dumbbells at your sides (straps help). You need a clear path.',
    ['Take a long step forward.', 'Lower until your back knee nearly touches the floor.', 'Push through your front heel and step the back foot forward into the next lunge.', 'Each step counts as one rep for that leg.'],
    'Quads and glutes of the front leg.', ['Short steps that make it all knee', 'Front knee caving inward']),
  reverse_lunge: D('Stand tall with dumbbells at your sides.',
    ['Step one foot back.', 'Lower until your back knee is near the floor.', 'Push through your front heel to return.', 'Alternate legs or do one side at a time.'],
    'Glutes and quads, easy on the knees.', ['Leaning far forward']),
  calf_standing_db: D('Stand on a step or plate with the balls of your feet on the edge. Hold a dumbbell in one hand and something for balance with the other.',
    ['Lower your heels as far as you can and pause 1-2 seconds in the stretch.', 'Rise up onto your toes as high as you can.', 'Squeeze at the top.', 'Lower slowly.'],
    'Calves, especially the big upper calf muscle.', ['Bouncing at the bottom', 'Bending the knees to help']),
  calf_standing_machine: D('Step under the shoulder pads with the balls of your feet on the edge of the platform.',
    ['Lower your heels fully and pause in the stretch.', 'Rise as high as you can onto your toes.', 'Lower slowly.'],
    'Calves.', ['Short, bouncy reps']),
  calf_seated: D('Sit with the balls of your feet on the platform and the pad snug on top of your thighs near the knees.',
    ['Release the safety.', 'Lower your heels as far as you can and pause in the stretch.', 'Push up onto your toes as high as you can.', 'Lower slowly.'],
    'Lower calf (soleus), which standing raises don\'t hit well.', ['Bouncing', 'Short range of motion']),
};
