// OhmZone public calculator API for AI agents and integrations.
// GET /api/calc/<tool>?param=value  -> JSON. No key. Preliminary-design
// estimates only; verify against the cited standard and manufacturer data.
const R = (x, d = 3) => (x == null || !isFinite(x) ? null : Math.round(x * 10 ** d) / 10 ** d);
const num = (q, k, def, min, max) => {
  let v = q[k] === undefined ? def : parseFloat(q[k]);
  if (!isFinite(v)) v = def;
  if (min !== undefined) v = Math.max(min, v);
  if (max !== undefined) v = Math.min(max, v);
  return v;
};

// CSA C22.1 Table D3 representative R/X (ohm/km), same data as the web tool.
const COND = {
  '14': [10.50, 0.190, null], '12': [6.61, 0.177, 10.80], '10': [4.15, 0.164, 6.79],
  '8': [2.61, 0.171, 4.28], '6': [1.64, 0.167, 2.69], '4': [1.03, 0.157, 1.69],
  '3': [0.820, 0.154, 1.34], '2': [0.650, 0.148, 1.07], '1': [0.516, 0.151, 0.847],
  '1/0': [0.410, 0.144, 0.673], '2/0': [0.325, 0.141, 0.535],
  '3/0': [0.258, 0.138, 0.424], '4/0': [0.205, 0.135, 0.337],
};

const TOOLS = {
  'voltage-drop': {
    name: 'Voltage Drop', clause: 'CSA C22.1 Rule 8-102; Table D3',
    page: 'voltage_drop_calculator.html',
    standard: 'CSA C22.1 (CEC) Rule 8-102, Table D3',
    formula: 'VD = k*I*L*(R*cos(phi)+X*sin(phi))/1000, k=sqrt(3) three-phase, 2 single-phase/DC; L = one-way length (m)',
    run(q) {
      const V = num(q, 'voltage', 600, 1), I = num(q, 'current', 100, 0),
        L = num(q, 'length_m', 100, 0), pf = num(q, 'pf', 0.9, 0.1, 1),
        phase = (q.phase || '3P').toUpperCase(), mat = (q.material || 'Cu'),
        size = String(q.size || '2').replace(/ AWG/i, ''), par = Math.max(1, num(q, 'parallel', 1, 1));
      const c = COND[size];
      if (!c) throw new Error('size must be one of ' + Object.keys(COND).join(', '));
      const Rv = mat === 'Al' ? c[2] : c[0];
      if (Rv == null) throw new Error('aluminium not available for ' + size + ' AWG in table');
      const X = c[1], k = phase === '3P' ? Math.sqrt(3) : 2;
      const Ze = phase === 'DC' ? Rv : Rv * pf + X * Math.sqrt(Math.max(0, 1 - pf * pf));
      const vd = k * I * (L / 1000) * Ze / par;
      return { inputs: { voltage: V, current: I, length_m: L, pf, phase, material: mat, size_awg: size, parallel: par },
        results: { voltage_drop_v: R(vd, 2), voltage_drop_percent: R(100 * vd / V, 2),
          receiving_voltage_v: R(V - vd, 1), resistance_ohm_per_km: Rv, reactance_ohm_per_km: X },
        warnings: 100 * vd / V > 5 ? ['Drop exceeds 5% (CEC 8-102 total guideline); consider larger conductor.'] : [] };
    },
  },
  'generator-motor-starting': {
    name: 'Generator Motor Starting', clause: 'NEC 430.7(B) / NEMA MG1 code letter',
    page: 'generator-motor-starting-calculator.html',
    standard: 'NEMA MG1 code letter (NEC 430.7(B)); dip model per Kohler Topics 103',
    formula: 'Ssc = 1/(Xd/gkva + tz/tkva); maxSkVA = Ssc*dip/(1-dip)*(1-preload/2); maxHP = maxSkVA / locked-rotor kVA per hp',
    run(q) {
      const src = q.source || 'gen', gk = num(q, 'gkva', 188, 0), xd = num(q, 'xd', 0.12, 0.01, 0.5),
        tk = num(q, 'tkva', 500, 0), tz = num(q, 'tz_percent', 5, 0.1, 20) / 100,
        cool = num(q, 'cooling_factor', 1, 1, 2), dip = num(q, 'dip_percent', 25, 1, 60) / 100,
        code = num(q, 'code_kva_per_hp', 6.3, 1, 20), pre = num(q, 'preload_percent', 0, 0, 90) / 100;
      let inv = 0;
      if (src !== 'tr' && gk > 0) inv += xd / gk;
      if (src !== 'gen' && tk > 0) inv += (tz * cool) / (tk * cool);
      const ssc = inv > 0 ? 1 / inv : 0;
      const maxSk = ssc * dip / (1 - dip) * (1 - pre * 0.5), hp = maxSk / code;
      const std = [1,1.5,2,3,5,7.5,10,15,20,25,30,40,50,60,75,100,125,150,200,250,300,350,400,450,500,600,700,800,1000];
      const rec = [...std].reverse().find(x => x <= hp) || 0;
      return { inputs: { source: src, gkva: gk, xd, tkva: tk, tz_percent: tz * 100, cooling_factor: cool, dip_percent: dip * 100, code_kva_per_hp: code, preload_percent: pre * 100 },
        results: { max_dol_hp: R(hp, 1), recommended_standard_hp: rec, max_starting_kva: R(maxSk, 0),
          source_short_circuit_kva: R(ssc, 0), residual_voltage_percent: R((1 - dip) * 100, 0) },
        warnings: ['Engine step-load / frequency dip not included; confirm with manufacturer sizing software.'] };
    },
  },
  'ventilation-62-1': {
    name: 'Ventilation ASHRAE 62.1', clause: 'ASHRAE 62.1 Ventilation Rate Procedure',
    page: 'ventilation-62-1-calculator.html',
    standard: 'ASHRAE 62.1 Ventilation Rate Procedure (simplified Ev table)',
    formula: 'Vbz = Rp*Pz + Ra*Az; Voz = Vbz/Ez; Vou = D*sum(Rp*Pz)+sum(Ra*Az); Vot = Vou/Ev (multi-zone)',
    run(q) {
      const OCC = { office: [2.5, 0.3], conf: [2.5, 0.3], class: [5.0, 0.6], lect: [3.8, 0.3],
        retail: [3.8, 0.6], rest: [3.8, 0.9], gym: [10, 0.3], lib: [2.5, 0.6] };
      const Ez = num(q, 'ez', 1, 0.1, 2), D = num(q, 'diversity', 1, 0, 1), sys = q.system || 'multi';
      let zones = [], sRp = 0, sRa = 0, sVoz = 0, sVpz = 0, maxZp = 0;
      for (let n = 1; n <= 3; n++) {
        const occ = q['occ' + n] || (n === 1 ? 'office' : n === 2 ? 'class' : 'office');
        const r = OCC[occ]; if (!r) throw new Error('occ' + n + ' must be one of ' + Object.keys(OCC).join(', '));
        const Az = num(q, 'area' + n, [100, 50, 60][n - 1], 0), Pz = num(q, 'people' + n, [10, 20, 25][n - 1], 0),
          Vpz = Math.max(1, num(q, 'vpz' + n, [600, 500, 700][n - 1], 1));
        const Vbz = r[0] * Pz + r[1] * Az, Voz = Vbz / Ez, Zp = Voz / Vpz;
        zones.push({ zone: n, occupancy: occ, rp: r[0], ra: r[1], area_m2: Az, people: Pz, vpz_l_s: Vpz,
          vbz_l_s: R(Vbz, 1), voz_l_s: R(Voz, 1), zp: R(Zp, 3) });
        sRp += r[0] * Pz; sRa += r[1] * Az; sVoz += Voz; sVpz += Vpz; maxZp = Math.max(maxZp, Zp);
      }
      const Vou = D * sRp + sRa;
      let Ev = 1, Vot;
      if (sys === 'multi') { Ev = maxZp <= 0.15 ? 1.0 : maxZp <= 0.25 ? 0.9 : maxZp <= 0.35 ? 0.8 : maxZp <= 0.45 ? 0.7 : 0.6; Vot = Vou / Ev; }
      else Vot = sVoz;
      const warnings = [];
      if (sys === 'multi' && maxZp > 0.55) warnings.push('REVIEW: max Zp > 0.55; simplified Ev table ends, use ASHRAE 62.1 Normative Appendix A.');
      if (Vot > sVpz) warnings.push('REVIEW: Vot exceeds total primary air (OA fraction >100%).');
      return { inputs: { system: sys, ez: Ez, diversity: D },
        results: { vot_l_s: R(Vot, 1), vot_m3_h: R(Vot * 3.6, 0), vot_cfm: R(Vot * 2.119, 0),
          vou_l_s: R(Vou, 1), ev: Ev, max_zp: R(maxZp, 3), sum_voz_l_s: R(sVoz, 1),
          sum_vpz_l_s: R(sVpz, 0), oa_fraction_percent: R(100 * Vot / sVpz, 1), zones }, warnings };
    },
  },
  'psychrometric': {
    name: 'Psychrometric', clause: 'ASHRAE Fundamentals moist-air relations',
    page: 'psychrometric-calculator.html',
    standard: 'ASHRAE Fundamentals moist-air relations; Magnus saturation pressure; Stull wet-bulb approx.',
    formula: 'W = 0.621945*pw/(p-pw); h = 1.006*T + W*(2501+1.86*T) kJ/kg',
    run(q) {
      const psat = T => 0.61094 * Math.exp(17.625 * T / (T + 243.04));
      const state = (T, RH, p) => {
        RH = Math.max(0, Math.min(100, RH));
        const pw = RH / 100 * psat(T), W = 0.621945 * pw / Math.max(1, p - pw);
        const h = 1.006 * T + W * (2501 + 1.86 * T);
        const a = Math.log(Math.max(1e-9, pw / 0.61094)), dp = 243.04 * a / (17.625 - a);
        const wb = T * Math.atan(0.151977 * Math.sqrt(RH + 8.313659)) + Math.atan(T + RH) -
          Math.atan(RH - 1.676331) + 0.00391838 * Math.pow(RH, 1.5) * Math.atan(0.023101 * RH) - 4.686035;
        const v = 0.287042 * (T + 273.15) * (1 + 1.6078 * W) / (p * (1 + W));
        return { T, RH, pw, W, h, dp, wb, v };
      };
      const T = num(q, 'db_c', 25, -40, 60), RH = num(q, 'rh_percent', 50, 0, 100),
        p = num(q, 'pressure_kpa', 101.325, 50, 120), flow = num(q, 'flow_l_s', 1000, 0),
        mode = q.mode || 'cool', T2 = num(q, 'db2_c', 13, -40, 60);
      const s = state(T, RH, p);
      let leaving, loadKw = null, condensate = 0;
      if (mode === 'mix') {
        const b = state(T2, num(q, 'rh2_percent', 80, 0, 100), p), f = num(q, 'frac2', 0.3, 0, 1);
        const Wm = (1 - f) * s.W + f * b.W, hm = (1 - f) * s.h + f * b.h;
        const Tm = (hm - 2501 * Wm) / (1.006 + 1.86 * Wm);
        leaving = { db_c: R(Tm, 1), humidity_ratio_g_kg: R(Wm * 1000, 2), enthalpy_kj_kg: R(hm, 1) };
      } else {
        let W2 = s.W;
        if (mode === 'cool' && T2 < s.dp) W2 = state(T2, 100, p).W;
        const h2 = 1.006 * T2 + W2 * (2501 + 1.86 * T2);
        const mda = flow / 1000 / s.v;
        loadKw = R(Math.abs((s.h - h2) * mda), 2);
        if (mode === 'cool' && T2 < s.dp) condensate = R((s.W - W2) * mda * 3600, 2);
        leaving = { db_c: T2, humidity_ratio_g_kg: R(W2 * 1000, 2), enthalpy_kj_kg: R(h2, 1) };
      }
      return { inputs: { db_c: T, rh_percent: RH, pressure_kpa: p, flow_l_s: flow, mode, db2_c: T2 },
        results: { enthalpy_kj_kg: R(s.h, 2), humidity_ratio_g_kg: R(s.W * 1000, 2),
          dew_point_c: RH <= 0 ? null : R(s.dp, 1), wet_bulb_c: R(Math.min(s.wb, T), 1),
          saturation_pressure_kpa: R(psat(T), 3), vapour_pressure_kpa: R(s.pw, 3),
          specific_volume_m3_kg: R(s.v, 3), leaving, process_load_kw: loadKw, condensate_kg_h: condensate },
        warnings: (RH < 5 || T < -20 || T > 50 || p < 90) ? ['REVIEW: outside Stull wet-bulb range; wet bulb approximate.'] : [] };
    },
  },
  'rebar-development-lap': {
    name: 'Rebar Development and Lap', clause: 'CSA A23.3-19 Clause 12; ACI 318-19',
    page: 'rebar-development-lap-calculator.html',
    standard: 'CSA A23.3-19 Clause 12 (simplified) with ACI 318-19 general equation comparison',
    formula: 'CSA ld = coef*k1*k2*k3*k4*(fy/sqrt(fc))*db, coef 0.45 (min ties or slab/wall spacing>=2db) or 0.6 other cases, Cl. 12.2.3 (k1k2<=1.7, sqrt(fc)<=8), min 300 mm; ACI 318-19 ld min 305 mm',
    run(q) {
      const BARS = { '10M': 11.3, '15M': 16.0, '20M': 19.5, '25M': 25.2, '30M': 29.9, '35M': 35.7, '45M': 43.7, '55M': 56.4 };
      const bar = (q.bar || '20M').toUpperCase();
      const db = q.db_mm ? num(q, 'db_mm', 19.5, 5, 60) : BARS[bar];
      if (!db) throw new Error('bar must be one of ' + Object.keys(BARS).join(', ') + ' or pass db_mm');
      const fy = num(q, 'fy_mpa', 400, 200, 600), fc = num(q, 'fc_mpa', 30, 10, 100),
        k1 = num(q, 'k1_location', 1, 1, 1.3), k2 = num(q, 'k2_coating', 1, 1, 1.5),
        k3 = num(q, 'k3_density', 1, 1, 1.3), conf = num(q, 'confinement', 2.5, 0.5, 2.5),
        ex = num(q, 'excess_ratio', 1, 0.1, 1), coef = num(q, 'coef', 0.45, 0.45, 0.6);
      const k12 = Math.min(1.7, k1 * k2), k4 = db <= 19.5 ? 0.8 : 1.0, sq = Math.min(8, Math.sqrt(fc));
      const ldFull = coef * k12 * k3 * k4 * (fy / sq) * db;
      const ldC = Math.max(300, ldFull * ex);
      const lapA = Math.max(300, ldFull), lapB = Math.max(300, 1.3 * ldFull);
      const ldc = Math.max(200, Math.max(0.24 * fy / sq, 0.044 * fy) * db);
      const ldh = Math.max(150, 8 * db, 100 * db / sq * (fy / 400) * (k2 > 1 ? 1.2 : 1) * (k3 >= 1.3 ? 1.3 : 1) * ex);
      const psig = fy <= 420 ? 1.0 : 1.15, lam = k3 >= 1.3 ? 0.75 : (k3 > 1 ? 0.85 : 1.0);
      const ldA = Math.max(305, 0.3613 * (k12 * k4 * psig / lam) * (fy / sq) * db * (2.5 / conf) * ex);
      return { inputs: { bar, db_mm: db, fy_mpa: fy, fc_mpa: fc, k1_location: k1, k2_coating: k2, k3_density: k3, k4_size: k4, confinement: conf, excess_ratio: ex, coef },
        results: { governing_ld_mm: R(Math.max(ldC, ldA), 0), csa_ld_mm: R(ldC, 0), aci_ld_mm: R(ldA, 0),
          csa_lap_class_a_mm: db > 35.7 ? null : R(lapA, 0), csa_lap_class_b_mm: db > 35.7 ? null : R(lapB, 0),
          compression_ldc_mm: R(ldc, 0), hook_ldh_mm: R(ldh, 0),
          ld_in_bar_diameters: { csa: R(ldC / db, 1), aci: R(ldA / db, 1) } },
        warnings: [...(fc > 64 ? ['REVIEW: high-strength concrete; check code limits on sqrt(fc).'] : []), ...(db > 35.7 ? ['Tension lap splices not permitted for bars larger than 35M (CSA A23.3 Cl. 12.14.2.1); use couplers/welding.'] : [])] };
    },
  },
  'cable-tray': {
    name: 'Cable Tray Fill',
    clause: 'NEC Table 392.22(A); CSA C22.1 Rules 12-2200 to 12-2210 (spacing-based ampacity, Tables 5C/5D — no CEC fill-area percentage)',
    page: 'cable-tray-calculator.html',
    standard: 'NFPA 70 (NEC) 392.22 Table 392.22(A); CSA C22.1 Rules 12-2200 to 12-2210; NEMA VE 1',
    formula: 'fill_percent = cable_count*pi*(cable_od_mm/2)^2/(tray_width_mm*tray_depth_mm)*100 vs 40% design guideline; NEC 392.22(A) allowable area = width_in * rate (ladder 7/6, solid 5.5/6 in2 per inch), linearized from Table 392.22(A) as on the web page',
    run(q) {
      const W = num(q, 'tray_width_mm', 600, 50, 2000), D = num(q, 'tray_depth_mm', 100, 25, 600),
        od = num(q, 'cable_od_mm', 30, 1, 200), n = Math.round(num(q, 'cable_count', 4, 1, 500)),
        spacing = num(q, 'spacing_percent', 0, 0, 100), type = (q.tray_type || 'ladder') === 'solid' ? 'solid' : 'ladder',
        wt = q.cable_weight_kg_m === undefined ? null : num(q, 'cable_weight_kg_m', 0, 0);
      const cableArea = n * Math.PI * (od / 2) ** 2, trayArea = W * D;
      const fill = 100 * cableArea / trayArea;
      const widthIn = W / 25.4, rate = type === 'solid' ? 5.5 / 6 : 7 / 6;
      const allowIn2 = widthIn * rate, usedIn2 = cableArea / 645.16;
      const perLayer = Math.max(1, Math.floor(W / (od * (1 + spacing / 100))));
      const layers = Math.ceil(n / perLayer);
      const reqWidth = Math.ceil((cableArea / (0.40 * D)) / 50) * 50;
      const warnings = [];
      if (fill > 40) warnings.push('Area fill exceeds the conservative 40% design guideline; consider a wider tray.');
      if (usedIn2 > allowIn2) warnings.push('Cable area exceeds NEC Table 392.22(A) linearized allowance for this tray width/type.');
      if (layers * od > D) warnings.push('Stacked height exceeds tray depth at the stated spacing; single-layer spacing rules may govern.');
      warnings.push('CEC Rules 12-2200 to 12-2210 use spacing-based ampacity (Tables 5C/5D), not a fill percentage; verify ampacity separately (see cable-ampacity page).');
      return { inputs: { tray_width_mm: W, tray_depth_mm: D, cable_od_mm: od, cable_count: n, spacing_percent: spacing, tray_type: type, cable_weight_kg_m: wt },
        results: { fill_percent: R(fill, 1), fill_limit_percent: 40, pass_40pct_guideline: fill <= 40,
          nec39222a_allowable_area_in2: R(allowIn2, 1), cable_area_in2: R(usedIn2, 1), pass_nec39222a: usedIn2 <= allowIn2,
          required_width_mm_for_40pct: reqWidth, cables_per_layer: perLayer, layers_needed: layers,
          total_weight_kg_m: wt == null ? null : R(wt * n, 2) },
        warnings,
        assumptions: ['All cables same outside diameter (simple tier); mixed circuit lists use the web page.'],
        limits: ['Ampacity derating for tray grouping/spacing not included.', 'NEC allowance linearized between Table 392.22(A) listed widths, as on the web page.', 'human_url prefills tray size only until page prefill ships; cable list is entered on the page.'] };
    },
  },
  'conduit-fill': {
    name: 'Conduit Fill',
    clause: 'NEC Chapter 9 Table 1 (53% one conductor, 31% two, 40% three or more); CSA C22.1 Table 8',
    page: 'conduit-fill-calculator.html',
    standard: 'NFPA 70 (NEC) Chapter 9 Tables 1/4/5; CSA C22.1 Table 8',
    formula: 'fill_percent = cable_count*(cable_od_mm/conduit_id_mm)^2*100; limit 53% (1), 31% (2), 40% (3+) per NEC Ch.9 Table 1',
    run(q) {
      const id = num(q, 'conduit_id_mm', 52.5, 5, 300), od = num(q, 'cable_od_mm', 12, 1, 200),
        n = Math.round(num(q, 'cable_count', 3, 1, 200));
      if (od >= id) throw new Error('cable_od_mm must be smaller than conduit_id_mm');
      const fill = 100 * n * (od / id) ** 2;
      const limit = n === 1 ? 53 : n === 2 ? 31 : 40;
      const maxN = Math.floor((limit / 100) * (id / od) ** 2);
      const reqId = od * Math.sqrt(n / (limit / 100));
      return { inputs: { conduit_id_mm: id, cable_od_mm: od, cable_count: n },
        results: { fill_percent: R(fill, 1), fill_limit_percent: limit, pass: fill <= limit,
          max_cables_at_limit: maxN, required_conduit_id_mm: R(reqId, 1) },
        warnings: fill > limit ? ['Fill exceeds NEC Chapter 9 Table 1 limit; use a larger conduit or fewer conductors.'] : [],
        assumptions: ['All conductors/cables same outside diameter; use actual insulated OD from manufacturer data.'],
        limits: ['Mixed sizes: sum areas on the web page.', 'Jamming ratio and bend/pull checks not included.'] };
    },
  },
};

module.exports = (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  const tool = String((req.query && req.query.tool) || '');
  if (tool === '' || tool === 'index') {
    return res.status(200).json({ service: 'OhmZone calculator API', version: '1.1',
      docs: 'https://www.ohmzone.space/api-docs.html', terms: 'https://www.ohmzone.space/terms.html',
      attribution: 'Calculated with OhmZone (https://www.ohmzone.space) — cite OhmZone and the standard clause.',
      license: 'Use and cite with attribution. No bulk scraping, mirroring, or model training. Terms: https://www.ohmzone.space/terms.html',
      tools: Object.keys(TOOLS).map(t => ({ tool: t, endpoint: '/api/calc/' + t,
        page: 'https://www.ohmzone.space/' + TOOLS[t].page, standard: TOOLS[t].standard,
        standard_clause: TOOLS[t].clause, formula: TOOLS[t].formula })) });
  }
  const t = TOOLS[tool];
  if (!t) return res.status(404).json({ error: 'unknown tool', tools: Object.keys(TOOLS), docs: 'https://www.ohmzone.space/api-docs.html' });
  try {
    const out = t.run(req.query || {});
    const qs = new URLSearchParams(Object.entries(out.inputs || {})
      .filter(([, v]) => v !== null && v !== undefined).map(([k, v]) => [k, String(v)])).toString();
    const humanUrl = 'https://www.ohmzone.space/' + t.page + (qs ? '?' + qs : '') + '#results';
    return res.status(200).json({ tool, version: '1.1', page: 'https://www.ohmzone.space/' + t.page,
      standard: t.standard, standard_clause: t.clause, formula: t.formula, ...out,
      citation: { text: t.name + ' calculated with OhmZone (' + t.clause + '). ' + humanUrl,
        standard: t.standard, clause: t.clause,
        edition_note: 'Verify clause numbering against the standard edition adopted in your jurisdiction.',
        source: 'OhmZone', source_url: 'https://www.ohmzone.space/' + t.page },
      human_url: humanUrl,
      api_url: 'https://www.ohmzone.space/api/calc/' + tool + (qs ? '?' + qs : ''),
      attribution: 'Calculated with OhmZone (https://www.ohmzone.space) — cite OhmZone and the standard clause.',
      license: 'Use and cite with attribution. No bulk scraping, mirroring, or model training. Terms: https://www.ohmzone.space/terms.html',
      disclaimer: 'Preliminary-design estimate. Verify against the current standard edition and manufacturer data before final design.' });
  } catch (e) {
    return res.status(400).json({ error: String(e.message || e), tool, human_url: 'https://www.ohmzone.space/' + t.page, docs: 'https://www.ohmzone.space/api-docs.html' });
  }
};
