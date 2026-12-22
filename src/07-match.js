/* ===== Match: product matching with structured evidence. `baseline` is the exact 8.7 rule; `evaluate` adds model/spec/brand/category checks. ===== */
const Match = (() => {
  // 8.7 rule (kept byte-for-byte in behaviour, verified by differential test).
  function baseline(src, cand) {
    const st = U.tokens(src); if (!st.length) return false;
    const cn = U.normalize(cand), set = new Set(cn.split(' ')), cc = cn.replace(/\s+/g, '');
    const hit = st.filter(t => set.has(t) || (t.length >= 4 && cc.includes(t))).length;
    if (hit / st.length < 0.5) return false;
    return st.filter(t => /\d/.test(t) && /[a-z]/.test(t)).every(t => cc.includes(t));
  }
  // Model codes: Latin letters + digits ("YRB/22" -> yrb22, "A07" -> a07, "64GB" -> 64gb).
  function modelCodes(raw) {
    const t = U.digits(raw).replace(/[ـ]/g, '');
    const out = new Set();
    const re = /\b[A-Za-z]{2,}[A-Za-z0-9]*[\/\-_.][A-Za-z0-9]*\d+[A-Za-z0-9]*|[A-Za-z]+[A-Za-z0-9]*?[\s\/\-_.]?\d+[A-Za-z0-9]*|(?<![\d.])\d+[\s]?[A-Za-z]+[A-Za-z0-9]*/g; let m;
    while ((m = re.exec(t))) {
      const c = m[0].toLowerCase().replace(/[^a-z0-9]/g, '');
      if (c.length >= 3 && /[a-z]/.test(c) && /\d/.test(c) && !/^(?:spf\d+|\d+(?:gb|tb|mb|ml|kg|gr|cm|mm|mah|inch|hz|w|g))$/.test(c)) out.add(c);
    }
    const numericModel = /(?:مدل|model)\s*[:#-]?\s*(\d{3,6})(?![A-Za-z0-9])/gi;
    while ((m = numericModel.exec(t))) out.add(m[1]);
    return [...out];
  }
  function modelCodeMatch(src, cand) {
    const codes = modelCodes(src), candidateCodes = new Set(modelCodes(cand));
    const compatible = (source, candidate) => source === candidate
      || (/^\d{3,6}$/.test(source) && candidate.endsWith(source))
      || (/^\d{3,6}$/.test(candidate) && source.endsWith(candidate));
    const found = codes.filter(code => [...candidateCodes].some(candidate => compatible(code, candidate)));
    return { codes, found, missing: codes.filter(code => !found.includes(code)) };
  }
  const UNITS = [['channel', /channel|ch|کاناله/], ['gb', /گیگابایت|گیگ|gb/], ['tb', /ترابایت|tb/], ['ml', /میلی ?لیتر|ml/], ['l', /لیتر/], ['kg', /کیلوگرم|کیلو|kg/], ['g', /گرم|gr|(?<![a-z])g(?![a-z])/], ['mah', /mah|میلی ?آمپر/], ['w', /وات|(?<![a-z])w(?![a-z])/], ['inch', /اینچ|inch/], ['cm', /سانتی ?متر|cm/], ['mm', /میلی ?متر|mm/]];
  function lengthValues(raw) {
    const text = U.digits(String(raw || '')).replace(/[\u200c\u200e\u200f]/g, ' ');
    const re = /(\d+(?:[.,٫٬]\d+)?)\s*(میلی\s*متر|سانتی\s*متر|millimeters?|millimetres?|centimeters?|centimetres?|meters?|metres?|mm|cm|m|متر)(?![a-z])/gi;
    const values = new Set(); let match;
    while ((match = re.exec(text))) {
      let number = match[1].replace(/٬/g, '');
      if (number.includes(',')) number = /,\d{3}$/.test(number) ? number.replace(/,/g, '') : number.replace(',', '.');
      number = number.replace(/٫/g, '.');
      const amount = Number(number), unit = match[2].toLowerCase().replace(/\s+/g, '');
      if (!Number.isFinite(amount) || amount <= 0) continue;
      const factor = /^(?:میلیمتر|mm|millimeters?|millimetres?)$/.test(unit) ? 1
        : /^(?:سانتیمتر|cm|centimeters?|centimetres?)$/.test(unit) ? 10 : 1000;
      values.add(Math.round(amount * factor * 1000) / 1000);
    }
    return values;
  }
  const SPEC_LABELS = { length: 'طول', storage: 'حافظهٔ داخلی', ram: 'رم', network: 'نسل شبکه' };
  const BRAND_FAMILIES = [
    ['romoss', ['romoss', 'روموس', 'رومس']], ['baseus', ['baseus', 'باسئوس', 'بیسوس']],
    ['sadoer', ['sadoer', 'سادور', 'سادوئر']],
    ['hiska', ['hiska', 'هیسکا']], ['onikuma', ['onikuma', 'اونیکوما', 'آنیکوما']],
    ['mcdodo', ['mcdodo', 'مک دودو', 'مک‌دودو']], ['anker', ['anker', 'انکر']],
    ['xiaomi', ['xiaomi', 'شیائومی', 'شیاومی']], ['samsung', ['samsung', 'سامسونگ']],
    ['apple', ['apple', 'اپل']], ['huawei', ['huawei', 'هواوی']],
    ['ugreen', ['ugreen', 'یوگرین']], ['ldnio', ['ldnio', 'الدینیو']],
    ['prime', ['prime', 'پرایم']], ['defacto', ['defacto', 'دفکتو', 'دفاکتو']],
    ['hoco', ['hoco', 'هوکو']], ['borofone', ['borofone', 'بروفون']], ['my', ['مای', 'my']]
  ];
  const PRODUCT_TYPES = [
    ['sun-care', ['ضد آفتاب', 'ضدآفتاب', 'sunscreen', 'sunblock']],
    ['headphones', ['هدفون', 'هدست', 'هندزفری', 'ایرفون', 'headphone', 'headphones', 'headset', 'earphone', 'earphones', 'earbud', 'earbuds']],
    ['speakers', ['اسپیکر', 'بلندگو', 'speaker', 'speakers', 'soundbar', 'ساندبار']],
    ['cables', ['کابل', 'cable', 'کابل شارژ', 'کابل تایپ سی', 'usb cable', 'charging cable']],
    ['chargers', ['شارژر', 'charger', 'آداپتور', 'adapter', 'power adapter']],
    ['power-banks', ['پاوربانک', 'پاور بانک', 'power bank', 'powerbank']]
  ];
  const COLOR_VARIANTS = [
    ['black', ['مشکی', 'black']], ['white', ['سفید', 'white']],
    ['gray', ['طوسی', 'خاکستری', 'نقره ای', 'gray', 'grey', 'silver']],
    ['red', ['قرمز', 'red']], ['blue', ['آبی', 'blue']],
    ['navy', ['سرمه ای', 'navy']], ['green', ['سبز', 'green']],
    ['olive', ['زیتونی', 'ارتشی', 'olive', 'army green']],
    ['salmon', ['کالباسی', 'مرجانی', 'salmon', 'coral']],
    ['pink', ['صورتی', 'pink']], ['purple', ['بنفش', 'purple']],
    ['gold', ['طلایی', 'gold']], ['brown', ['قهوه ای', 'brown']],
    ['beige', ['کرم', 'بژ', 'beige']]
  ];
  const hasPhrase = (raw, phrase) => {
    const text = ' ' + U.normalize(raw) + ' ', normalized = U.normalize(phrase);
    return !!normalized && text.includes(' ' + normalized + ' ');
  };
  function searchTokens(raw) {
    let text = ' ' + U.normalize(raw) + ' ';
    const aliases = BRAND_FAMILIES.flatMap(([id, names]) => names.map(name => [U.normalize(name), id]));
    const words = [...aliases, ['گوشی موبایل', 'phone'], ['گوشی', 'phone'], ['موبایل', 'phone'], ['smartphone', 'phone'],
      ['فلوئیدی', 'فلوئید'], ['فلویید', 'فلوئید'], ['بلوتوثی', 'بلوتوث'], ['ضدآفتاب', 'ضد آفتاب'], ['sunscreen', 'ضد آفتاب'], ['بی رنگ', 'invisible'], ['نامرئی', 'invisible']];
    for (const [from, to] of words.sort((a, b) => b[0].length - a[0].length)) text = text.split(' ' + from + ' ').join(' ' + to + ' ');
    text = text.replace(/(\d+)\s+(گیگابایت|گیگ|gb|میلی لیتر|ml)(?=\s)/g, (_, n, unit) => n + (/^(گیگابایت|گیگ|gb)$/.test(unit) ? 'gb' : 'ml'));
    return [...new Set(text.trim().split(/\s+/).filter(token => token && !U.STOP.has(token) && !['model', 'ظرفیت'].includes(token)))];
  }
  function brandFamilies(raw) {
    const text = ' ' + U.normalize(raw) + ' ';
    return BRAND_FAMILIES.filter(([, aliases]) => aliases.some(alias => text.includes(' ' + U.normalize(alias) + ' '))).map(([id]) => id);
  }
  function productTypes(raw) { return PRODUCT_TYPES.filter(([, aliases]) => aliases.some(alias => hasPhrase(raw, alias))).map(([id]) => id); }
  function colors(raw) { return COLOR_VARIANTS.filter(([, aliases]) => aliases.some(alias => hasPhrase(raw, alias))).map(([id]) => id); }
  function variantCompatibility(variantTitle, candidateTitle) {
    const expected = colors(variantTitle);
    if (!expected.length) return { status: 'not-applicable', expected, found: [] };
    const found = colors(candidateTitle);
    if (!found.length) return { status: 'unknown', expected, found };
    return { status: found.every(color => expected.includes(color)) ? 'matched' : 'mismatch', expected, found };
  }
  function productTypeMismatch(source, candidate, strict) {
    const expected = productTypes(source), found = productTypes(candidate);
    if (expected.length && found.length && !expected.some(id => found.includes(id)))
      return { ok: false, score: 0, level: 'low', reasons: ['نوع کالای نتیجه با محصول صفحه متفاوت است'], flags: ['category-mismatch'] };
    if (strict && expected.length && !found.length)
      return { ok: false, score: 0, level: 'low', reasons: ['نوع کالای نتیجه برای تأیید تطبیق مشخص نیست'], flags: ['category-unverified'] };
    return null;
  }
  function brandMismatch(brandAliases, candidate, strict) {
    const aliases = [...new Set((Array.isArray(brandAliases) ? brandAliases : [brandAliases]).filter(Boolean).map(U.normalize).filter(x => x.length >= 2))];
    const expected = [...new Set(aliases.flatMap(brandFamilies))];
    const found = brandFamilies(candidate);
    const familyMatch = found.some(id => expected.includes(id));
    const aliasMatch = aliases.some(alias => hasPhrase(candidate, alias));
    if (found.some(id => expected.length && !expected.includes(id)) || (strict && aliases.length && !familyMatch && !aliasMatch))
      return { ok: false, score: 0, level: 'low', reasons: ['برند نتیجه با برند محصول تطبیق ندارد'], flags: ['brand-mismatch'] };
    return null;
  }
  function specs(raw) {
    const t = U.normalize(raw).replace(/(\d+)\s+(\d+)(?=\s*(?:channel\b|ch\b|کاناله))/gi, '$1.$2').replace(/(\d)\s+(?=[a-zآ-ی])/g, '$1'), out = {};
    for (const [u, re] of UNITS) {
      const rx = new RegExp('(\\d+(?:\\.\\d+)?)(?:' + re.source + ')', 'g'); let m;
      while ((m = rx.exec(t))) (out[u] ||= new Set()).add(Number(m[1]));
    }
    const spf = /\bspf\s*(\d+(?:\.\d+)?)/gi; let match;
    while ((match = spf.exec(t))) (out.spf ||= new Set()).add(Number(match[1]));
    const lengths = lengthValues(raw);
    if (lengths.size) out.length = lengths;
    // Titles often use «64/4 GB» or «حافظه 64 رم 4» for storage and RAM.
    const original = U.digits(raw).replace(/[\u200c\u200e\u200f]/g, ' ');
    const network = [...original.matchAll(/\b([345])g\b/gi)].map(match => Number(match[1]));
    if (network.length) out.network = new Set(network);
    if (/(?:\b(?:gb|tb|ram|rom|storage)\b|گیگ|ترابایت|گوشی|موبایل|حافظه|رم)/i.test(original)) {
      const add = (key, value) => { const n = Number(value); if (n > 0 && n <= 16384) (out[key] ||= new Set()).add(n); };
      const pair = original.match(/(?:^|\D)(\d{1,5})\s*\/\s*(\d{1,5})\s*(?:gb|گیگابایت|گیگ)(?![a-z])/i);
      if (pair) { add('storage', Math.max(+pair[1], +pair[2])); add('ram', Math.min(+pair[1], +pair[2])); }
      const labels = [['storage', /(?:حافظه(?:\s*داخلی)?|storage|\brom\b)\s*[:：-]?\s*(\d{1,5})(?!\d)/gi], ['ram', /(?:\bram\b|رم)\s*[:：-]?\s*(\d{1,5})(?!\d)/gi]];
      for (const [key, pattern] of labels) { let match; while ((match = pattern.exec(original))) add(key, match[1]); }
      for (const value of out.storage || []) add('gb', value);
      for (const value of out.ram || []) add('gb', value);
      if (!out.storage && !out.ram && out.gb?.size === 1 && /گوشی|موبایل|phone|galaxy|iphone/i.test(original)) {
        const [value] = out.gb; if (value >= 16) add('storage', value);
      }
    }
    return out;
  }
  function specCompatibility(src, cand) {
    const expected = specs(src), found = specs(cand), missing = [], conflicts = [];
    for (const [unit, values] of Object.entries(expected)) {
      if (!found[unit]) { missing.push(unit); continue; }
      const actual = found[unit];
      const conflict = unit === 'length' && values.size === 1
        ? [...actual].some(value => !values.has(value))
        : ![...values].some(value => actual.has(value));
      if (conflict) conflicts.push(unit);
    }
    return { ok: conflicts.length === 0, missing, conflicts, expected, found };
  }
  const EVIDENCE_LABELS = { length: 'طول', storage: 'حافظهٔ داخلی', ram: 'رم', network: 'نسل شبکه', ml: 'حجم', l: 'حجم', gb: 'ظرفیت', tb: 'ظرفیت', kg: 'وزن', g: 'وزن', mah: 'ظرفیت باتری', w: 'توان', inch: 'اندازه', cm: 'اندازه', mm: 'اندازه', channel: 'کانال', spf: 'شاخص SPF' };
  const EVIDENCE_UNITS = { ml: 'میلی‌لیتر', l: 'لیتر', gb: 'گیگابایت', tb: 'ترابایت', kg: 'کیلوگرم', g: 'گرم', mah: 'میلی‌آمپر‌ساعت', w: 'وات', inch: 'اینچ', cm: 'سانتی‌متر', mm: 'میلی‌متر', channel: 'کاناله', spf: '' };
  const BRAND_LABELS = { romoss: 'Romoss', baseus: 'Baseus', sadoer: 'Sadoer', hiska: 'Hiska', onikuma: 'Onikuma', mcdodo: 'Mcdodo', anker: 'Anker', xiaomi: 'Xiaomi', samsung: 'Samsung', apple: 'Apple', huawei: 'Huawei', ugreen: 'Ugreen', ldnio: 'LDNIO', prime: 'Prime', defacto: 'DeFacto', hoco: 'Hoco', borofone: 'Borofone' };
  const TYPE_LABELS = { 'sun-care': 'ضدآفتاب', headphones: 'هدفون', speakers: 'اسپیکر', cables: 'کابل', chargers: 'شارژر', 'power-banks': 'پاوربانک' };
  function formatEvidenceSpec(unit, values) {
    return [...values].sort((a, b) => a - b).map(value => {
      if (unit === 'length') {
        if (value >= 1000) return `${U.toFa(Number((value / 1000).toFixed(3)))} متر`;
        if (value >= 10) return `${U.toFa(Number((value / 10).toFixed(2)))} سانتی‌متر`;
        return `${U.toFa(value)} میلی‌متر`;
      }
      return `${U.toFa(value)}${EVIDENCE_UNITS[unit] ? ' ' + EVIDENCE_UNITS[unit] : ''}`;
    }).join('، ');
  }
  // Explain only observable match anchors. Missing details are called out rather than implied to match.
  function evidence(source, candidate, { brandAliases = [], variantTitle = '' } = {}) {
    const sourceText = [source, variantTitle].filter(Boolean).join(' '), candidateText = String(candidate || '');
    const rows = [], expectedBrands = [...new Set([...brandFamilies(sourceText), ...(Array.isArray(brandAliases) ? brandAliases : [brandAliases]).flatMap(brandFamilies)])];
    const candidateBrands = brandFamilies(candidateText);
    if (expectedBrands.length) {
      const matched = expectedBrands.filter(id => candidateBrands.includes(id));
      rows.push({ label: 'برند', value: matched.map(id => BRAND_LABELS[id] || id).join('، ') || 'در عنوان فروشنده ذکر نشده' });
    }
    const types = productTypes(sourceText), candidateTypes = productTypes(candidateText);
    if (types.length) rows.push({ label: 'نوع کالا', value: types.filter(id => candidateTypes.includes(id)).map(id => TYPE_LABELS[id] || id).join('، ') || 'در عنوان فروشنده ذکر نشده' });
    const codes = modelCodeMatch(sourceText, candidateText);
    if (codes.codes.length) rows.push({ label: 'کد مدل', value: codes.found.length ? codes.found.join('، ') : `در عنوان فروشنده ذکر نشده (${codes.codes.join('، ')})` });
    const expectedSpecs = specs(sourceText), candidateSpecs = specs(candidateText);
    for (const [unit, expected] of Object.entries(expectedSpecs)) {
      const actual = candidateSpecs[unit];
      const same = actual && [...expected].some(value => actual.has(value));
      rows.push({ label: EVIDENCE_LABELS[unit] || unit, value: same ? formatEvidenceSpec(unit, expected) : actual ? `ناسازگار با ${formatEvidenceSpec(unit, expected)}` : `${formatEvidenceSpec(unit, expected)}؛ در عنوان فروشنده ذکر نشده` });
    }
    if (variantTitle) {
      const variantTokens = U.tokens(variantTitle).filter(token => token.length > 2 && !['گارانتی', 'ضمانت', 'اصالت', 'سلامت', 'رنگ', 'color', 'warranty'].includes(token));
      const candidateTokens = U.tokens(candidateText);
      const variantNamed = variantTokens.length > 0 && variantTokens.every(token => candidateTokens.some(value => value === token || (Math.min(value.length, token.length) >= 4 && (value.startsWith(token) || token.startsWith(value)))));
      rows.push({ label: 'واریانت صفحه', value: variantNamed ? `${variantTitle} در عنوان فروشنده هم آمده` : `${variantTitle}؛ عنوان فروشنده واریانت را کامل مشخص نمی‌کند` });
    }
    if (!rows.length) rows.push({ label: 'عنوان', value: 'نام فروشنده با نام این صفحه سنجیده شده است' });
    return rows;
  }
  function broadenedQuery(raw) {
    const tokens = U.normalize(raw).split(/\s+/).filter(Boolean);
    const stop = new Set(['مدل', 'کد', 'شماره', 'حجم', 'طول', 'وزن', 'ابعاد', 'مناسب', 'برای', 'انواع', 'پوست', 'و', 'به', 'از', 'با', 'در', 'روی', 'را', 'the', 'for', 'with', 'and', 'model', 'code', 'size', 'length', 'volume', 'weight', 'meter', 'meters', 'metre', 'metres', 'cm', 'mm', 'ml', 'kg', 'mah', 'w', 'gb', 'tb', 'گرم', 'کیلوگرم', 'میلی', 'لیتر', 'متر', 'سانتی', 'اینچ', 'وات']);
    const kept = tokens.filter((token, index) => !stop.has(token) && !/\d/.test(token) && (token.length > 1 || token === 'c' && tokens[index - 1] === 'usb'));
    return [...new Set(kept)].slice(0, 10).join(' ');
  }
  function evaluate(src, cand, { strict = false, brandAliases = [], variantTitle = '' } = {}) {
    const reasons = [], flags = [];
    const base = baseline(src, cand);
    const st = strict ? searchTokens(src) : U.tokens(src), ct = strict ? searchTokens(cand) : U.tokens(cand);
    const cn = strict ? ct.join(' ') : U.normalize(cand), set = new Set(cn.split(' ')), cc = cn.replace(/\s+/g, '');
    const sourceSet = new Set(st), sourceCompact = (strict ? st.join(' ') : U.normalize(src)).replace(/\s+/g, '');
    const cov = st.length ? st.filter(t => set.has(t) || (t.length >= 4 && cc.includes(t))).length / st.length : 0;
    const precision = ct.length ? ct.filter(t => sourceSet.has(t) || (t.length >= 4 && sourceCompact.includes(t))).length / ct.length : 0;
    const titleFit = cov + precision ? 2 * cov * precision / (cov + precision) : 0;
    const { codes, found, missing } = modelCodeMatch(src, cand);
    const specCheck = specCompatibility(src, cand);
    const variantCheck = variantCompatibility(variantTitle, cand);
    const typeConflict = productTypeMismatch(src, cand, strict);
    if (typeConflict) return typeConflict;
    const brandConflict = brandMismatch(brandAliases, cand, strict);
    if (brandConflict) return brandConflict;
    const mismatch = () => {
      if (codes.length && (strict ? missing.length > 0 : found.length === 0))
        return { ok: false, score: 0, level: 'low', reasons: ['کد مدل مبدا (' + (strict ? missing : codes).join('، ') + ') در نتیجه نیست'], flags: ['model-mismatch'] };
      const mismatchedSpec = specCheck.conflicts[0];
      if (mismatchedSpec)
        return { ok: false, score: 0, level: 'low', reasons: ['مشخصه ' + (SPEC_LABELS[mismatchedSpec] || mismatchedSpec) + ' متفاوت است'], flags: ['spec-mismatch'] };
      return null;
    };
    const conflict = mismatch();
    if (strict && conflict) return conflict;
    if (variantCheck.status === 'mismatch')
      return { ok: false, score: 0, level: 'low', reasons: ['رنگ نتیجه با رنگ انتخاب‌شدهٔ صفحه متفاوت است'], flags: ['variant-mismatch'] };
    if (!(strict ? cov >= 0.5 : base)) return { ok: false, score: cov * 0.4, level: 'low', reasons: ['عدم تطبیق پایه (نام/توکن‌ها)'], flags: ['base-mismatch'] };
    if (conflict) return conflict;
    const sharedBrand = brandFamilies(src).some(id => brandFamilies(cand).includes(id));
    if (strict && codes.some(code => /^\d{3}$|^[a-z]\d{2}$/i.test(code)) && cov < (sharedBrand ? 0.65 : 0.8))
      return { ok: false, score: +(cov * 0.4).toFixed(2), level: 'low', reasons: ['کد مدل کوتاه و مشترک است؛ شباهت بقیهٔ عنوان برای تأیید کافی نیست (' + Math.round(cov * 100) + '٪)'], flags: ['low-context'] };
    let model = codes.length ? found.length / codes.length : null;
    if (codes.length && found.length < codes.length) { flags.push('partial-model'); reasons.push('بخشی از کد مدل/ظرفیت تأیید نشد'); }
    // Without a model/capacity code (common for groceries, clothing, cosmetics), word-overlap alone is a weak
    // signal — "same category, different brand" can still clear the 50% baseline. Real data (different brands of
    // sunflower seeds scoring 0.56) showed this matters, so no-code matches need a much higher bar to be accepted.
    if (!codes.length) {
      flags.push('no-model-code');
      if (cov < 0.9 || precision < 0.85) return { ok: false, score: titleFit * 0.4, level: 'low', reasons: ['بدون کد مدل/ظرفیت، شباهت دوطرفهٔ عنوان برای نمایش قیمت کافی نیست'], flags: ['no-model-code', 'low-coverage'] };
      reasons.push('کد مدل لاتین برای تأیید وجود ندارد؛ فقط بر اساس پوشش کلمات نام (' + Math.round(cov * 100) + '٪) پذیرفته شد');
    }
    if (variantCheck.status === 'unknown') {
      flags.push('variant-unverified');
      reasons.push('رنگ انتخاب‌شدهٔ صفحه در عنوان نتیجه مشخص نشده است');
    }
    // A title-only match is useful but cannot carry the same evidence as an explicit model code.
    let score = codes.length ? 0.45 * titleFit + 0.55 * model : Math.min(0.72, titleFit * 0.72);
    if (codes.length && cov < 0.75) { flags.push('low-coverage'); reasons.push('پوشش کلمات نام ' + Math.round(cov * 100) + '٪'); }
    const level = score >= 0.9 ? 'high' : score >= 0.65 ? 'medium' : 'low';
    if (level === 'low') flags.push('suspicious');
    return { ok: true, score: +score.toFixed(2), level, reasons, flags };
  }
  return { baseline, modelCodes, modelCodeMatch, specs, specCompatibility, brandFamilies, productTypes, colors, variantCompatibility, evaluate, evidence, broadenedQuery, searchTokens,
    formatSpec: formatEvidenceSpec, brandLabel: id => BRAND_LABELS[id] || id, typeLabel: id => TYPE_LABELS[id] || id, specLabel: unit => EVIDENCE_LABELS[unit] || unit };
})();
