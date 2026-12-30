/**
 * M5 5.4 — Historical price & wage presets strictly grounded in DATA §9.5,
 * docs/research/C_economy_prices.md §4.6, data-src/econ/unitconv-song.yaml,
 * data-src/econ/maddison-china-song.yaml, and public/data/econ-nc (citation-only).
 *
 * Red line: GPIH / 彭信威 derived figures keep redistributable: false.
 * Never fabricate missing wage data or extrapolate outside documented eras.
 */
import type { HistoricalPricePreset } from './types';

export const HISTORICAL_PRICE_PRESETS: readonly HistoricalPricePreset[] = [
  {
    id: 'tang-kaiyuan-725',
    title: '唐开元十三年 · 关中/两京 · 米价与庸绢',
    eraRange: [713, 755],
    representativeYear: 725,
    yearLabel: '开元十三年（725）',
    region: '关中 / 两京',
    quote:
      '「米斗至十三文，青、齊穀斗至五文……兩京米斗不至二十文，麵三十二文，絹一疋二百一十二文」（《通典》卷7）；「不役者日為絹三尺」（唐庸法）',
    quoteSource: {
      id: 'tongdian-vol7',
      license: 'PD',
      kind: 'primary',
      locator: '《通典》卷7《食货七·历代盛衰户口》开元十三年；参《新唐书》卷51《食货志》',
    },
    defaultUnit: 'wen',
    unitSpec: {
      shengL: { lo: 0.594, hi: 0.6 },
      douL: { lo: 5.94, hi: 5.94 },
      shiL: { lo: 59.4, hi: 59.4 },
      source: {
        id: 'qiuguangming',
        license: 'LicenseRef-citation-only',
        kind: 'secondary-compilation',
        locator: 'DATA §9.5 唐大升 594–600 ml（1 斗 = 5.94 L，1 石 = 10 斗 = 59.4 L）',
      },
    },
    riceQuotes: [
      {
        label: '开元十三年关中/两京斗米 13 文',
        basis: 'wen_per_dou',
        rateLo: 13,
        rateHi: 13,
        yearLabel: '725',
        confidence: 'medium',
        source: {
          id: 'tongdian-vol7',
          license: 'PD',
          kind: 'primary',
          locator: '《通典》卷7「米斗至十三文」；《新唐书》卷51「米斗之價錢十三」',
        },
        redistributable: true,
      },
    ],
    wageQuote: {
      label: '唐庸法「日为绢三尺」折钱',
      basis: 'wen_per_day',
      rateLo: 15,
      rateHi: 15.9,
      yearLabel: '725',
      confidence: 'low',
      explanation: '唐庸法「不役者日为绢三尺」，绢 1 匹（40 尺）值 200–212 文，折日工 15–15.9 文',
      source: {
        id: 'tongdian-vol7',
        license: 'PD',
        kind: 'primary',
        locator:
          '《通典》卷7「絹一疋二百一十二文」、《新唐书》卷51「絹一匹錢二百」及唐庸法「日為絹三尺」',
      },
      redistributable: true,
    },
    exchangeRates: {
      wenPerJuanPi: {
        lo: 200,
        hi: 212,
        yearLabel: '725–755',
        source: {
          id: 'tongdian-vol7',
          license: 'PD',
          kind: 'primary',
          locator: '《通典》卷7 绢一疋 212 文；《新唐书》卷51 绢一匹 200 文',
        },
      },
      wenPerShiRice: {
        lo: 130,
        hi: 130,
        yearLabel: '725',
        source: {
          id: 'tongdian-vol7',
          license: 'PD',
          kind: 'primary',
          locator: '《通典》卷7 斗米 13 文（1 石 = 10 斗 = 130 文）',
        },
      },
    },
    unitChainSummary:
      '唐 1 斗 = 5.94 L × 容重 0.75–0.85 kg/L（≈ 4.5–5.0 kg） · 1 匹绢 = 40 尺 ≈ 200–212 文',
    gapExplanation:
      '前现代粮食相对便宜、劳动力相对低廉：同样 1 文钱在开元十三年按米价法约 1.7–2.5 元、按庸法工资折算约 11–15 元（相差约 6 倍）；关心口粮看米价法，关心劳动日看工资法。',
  },
  {
    id: 'song-xining-1071',
    title: '北宋熙宁（1071–1080）· 米价与宋制币货',
    eraRange: [1068, 1085],
    representativeYear: 1075,
    yearLabel: '北宋熙宁（1071–1080 十年平均）',
    region: '北宋全国 / 汴京',
    quote:
      '彭信威→刘光临→GPIH 十年平均（1071–1080）：米价 55.1 克银/百升（= 0.551 克银/升）；宋两 = 37.68 g，宋升 ≈ 670 ml（《宋史·食货志》省陌「以七十七为百」）。',
    quoteSource: {
      id: 'gpih-peng-rice',
      license: 'LicenseRef-citation-only',
      kind: 'secondary-compilation',
      locator:
        'public/data/econ-nc/econ-observations.json decade=1071-80 (0.551 g silver/L; redistributable: false)',
    },
    defaultUnit: 'liang_silver',
    unitSpec: {
      shengL: { lo: 0.67, hi: 0.67 },
      douL: { lo: 6.7, hi: 6.7 },
      shiL: { lo: 67, hi: 67 },
      liangG: { lo: 37.68, hi: 37.68 },
      source: {
        id: 'wu-chengluo',
        license: 'LicenseRef-citation-only',
        kind: 'secondary-compilation',
        locator: 'data-src/econ/unitconv-song.yaml：宋升 670 ml（1 石 = 67 L）、宋两 37.68 g',
      },
    },
    riceQuotes: [
      {
        label: '彭信威→刘光临→GPIH（1071–1080 十年平均）',
        basis: 'silver_g_per_liter',
        rateLo: 0.551,
        rateHi: 0.551,
        yearLabel: '1071–1080',
        confidence: 'low',
        source: {
          id: 'gpih-peng-rice',
          license: 'LicenseRef-citation-only',
          kind: 'secondary-compilation',
          locator: 'derived g_silver_per_liter decade=1071-80 (0.551 g/L; redistributable: false)',
        },
        redistributable: false,
      },
    ],
    wageQuote: null,
    wageMissingNote: '宋代非熟练工日工资资料零散（程民生等），按 DATA §9.5 暂不给估值（数据不足）',
    exchangeRates: {
      wenPerLiangSilver: {
        lo: 1000,
        hi: 2000,
        yearLabel: '1071–1080',
        source: {
          id: 'peng-xinwei-citation',
          license: 'LicenseRef-citation-only',
          kind: 'secondary-compilation',
          locator:
            'C_economy_prices.md §4.6 北宋银钱比价因地因时差异大（约 1,000–2,000 文/两，待逐条核对彭信威表）',
        },
      },
      wenPerGuanShengmo: {
        lo: 770,
        hi: 770,
        yearLabel: '960–1127',
        source: {
          id: 'songshi-shihuo-shengmo',
          license: 'PD',
          kind: 'primary',
          locator: '《宋史·食货志》钱币：太平兴国以后官制省陌「以七十七为百」（1 贯省陌 = 770 文）',
        },
      },
      tieqianPerCopperWen: {
        lo: 2,
        hi: 3,
        yearLabel: '1071–1085',
        source: {
          id: 'songshi-shihuo-tieqian',
          license: 'PD',
          kind: 'primary',
          locator:
            '《宋史·食货志》川陕铁钱区：北宋中后期常以铁钱 2–3 文当铜钱 1 文（因地因时浮动）',
        },
      },
      wenPerJiaoziGuan: {
        lo: 350,
        hi: 770,
        yearLabel: '1023–1105',
        source: {
          id: 'songshi-shihuo-jiaozi',
          license: 'PD',
          kind: 'primary',
          locator:
            '《宋史·食货志》天圣元年（1023）益州官交子：每贯初以省陌 770 文为本位，熙丰以后渐贬',
        },
      },
      wenPerJuanPi: {
        lo: 1000,
        hi: 1300,
        yearLabel: '1071–1080',
        source: {
          id: 'songshi-shihuo-juan',
          license: 'PD',
          kind: 'primary',
          locator: '《宋史·食货志》北宋中叶和买/折帛绢价常见 1,000–1,300 文/匹',
        },
      },
      liangSilverPerShiRice: {
        lo: (67 * 0.551) / 37.68,
        hi: (67 * 0.551) / 37.68,
        yearLabel: '1071–1080',
        source: {
          id: 'gpih-peng-rice',
          license: 'LicenseRef-citation-only',
          kind: 'secondary-compilation',
          locator:
            '由 1071–1080 米价 0.551 克银/升 × 宋石 67 L ÷ 宋两 37.68 g 导出（约 0.98 两/石）',
        },
      },
    },
    unitChainSummary: '宋 1 两 = 37.68 g ÷ 0.551 g/L ≈ 68.4 L × 0.75–0.85 kg/L（≈ 51–58 kg 米）',
    gapExplanation:
      '北宋熙宁仅有彭信威→GPIH 派生十年米价（由铜钱价折银，低–中置信），缺乏可比非熟练工日工资序列，故工资法返回「数据不足」。',
  },
  {
    id: 'song-yuanyou-1090',
    title: '北宋元祐五年（1090）· Maddison 精确断面',
    eraRange: [1086, 1127],
    representativeYear: 1090,
    yearLabel: '元祐五年（1090，Maddison 断面）',
    region: '北宋全国',
    quote:
      'Maddison 2023（Broadberry–Guan–Li）1090 年中国精确断面：人均 GDP 1,221.711（2011 国际元）；彭信威→GPIH 1081–1090 十年米价 0.3225 克银/升（仅引用派生值）。',
    quoteSource: {
      id: 'maddison-2023',
      license: 'CC-BY-4.0',
      kind: 'secondary-compilation',
      locator: 'data-src/econ/maddison-china-song.yaml year=1090 gdppc_2011intl=1221.711',
    },
    defaultUnit: 'liang_silver',
    unitSpec: {
      shengL: { lo: 0.67, hi: 0.67 },
      douL: { lo: 6.7, hi: 6.7 },
      shiL: { lo: 67, hi: 67 },
      liangG: { lo: 37.68, hi: 37.68 },
      source: {
        id: 'wu-chengluo',
        license: 'LicenseRef-citation-only',
        kind: 'secondary-compilation',
        locator: 'data-src/econ/unitconv-song.yaml：宋升 670 ml、宋两 37.68 g',
      },
    },
    riceQuotes: [
      {
        label: '彭信威→GPIH（1081–1090 十年平均）',
        basis: 'silver_g_per_liter',
        rateLo: 0.3225,
        rateHi: 0.3225,
        yearLabel: '1081–1090',
        confidence: 'low',
        source: {
          id: 'gpih-peng-rice',
          license: 'LicenseRef-citation-only',
          kind: 'secondary-compilation',
          locator: 'derived g_silver_per_liter decade=1081-90 (0.3225 g/L; redistributable: false)',
        },
        redistributable: false,
      },
    ],
    wageQuote: null,
    wageMissingNote: '宋代非熟练工日工资资料零散，按 DATA §9.5 标「数据不足」',
    exchangeRates: {
      wenPerLiangSilver: {
        lo: 1000,
        hi: 2000,
        yearLabel: '1081–1090',
        source: {
          id: 'peng-xinwei-citation',
          license: 'LicenseRef-citation-only',
          kind: 'secondary-compilation',
          locator: 'C_economy_prices.md §4.6 北宋银钱比价约 1,000–2,000 文/两',
        },
      },
      wenPerGuanShengmo: {
        lo: 770,
        hi: 770,
        yearLabel: '960–1127',
        source: {
          id: 'songshi-shihuo-shengmo',
          license: 'PD',
          kind: 'primary',
          locator: '《宋史·食货志》省陌「以七十七为百」（1 贯省陌 = 770 文）',
        },
      },
      tieqianPerCopperWen: {
        lo: 2,
        hi: 3,
        yearLabel: '1081–1100',
        source: {
          id: 'songshi-shihuo-tieqian',
          license: 'PD',
          kind: 'primary',
          locator: '《宋史·食货志》川陕铁钱区：铁钱 2–3 文当铜钱 1 文',
        },
      },
      wenPerJiaoziGuan: {
        lo: 350,
        hi: 770,
        yearLabel: '1081–1105',
        source: {
          id: 'songshi-shihuo-jiaozi',
          license: 'PD',
          kind: 'primary',
          locator: '《宋史·食货志》北宋中后期益州官交子折铜钱区间',
        },
      },
      liangSilverPerShiRice: {
        lo: (67 * 0.3225) / 37.68,
        hi: (67 * 0.3225) / 37.68,
        yearLabel: '1081–1090',
        source: {
          id: 'gpih-peng-rice',
          license: 'LicenseRef-citation-only',
          kind: 'secondary-compilation',
          locator: '由 1081–1090 米价 0.3225 克银/升 × 宋石 67 L ÷ 宋两 37.68 g 导出',
        },
      },
    },
    unitChainSummary: '1090 年 Maddison 精确断面（1,221.711 2011 国际元/人，不插值）；宋两 37.68 g',
    gapExplanation:
      'GDP 份额法仅在 Maddison 2023 中国精确断面年（1000、1090、1150）可用，其余年份绝不插值。',
  },
  {
    id: 'song-nan-huizi-1160',
    title: '南宋绍兴末—乾道（1160–1173）· 会子流通期',
    eraRange: [1127, 1279],
    representativeYear: 1160,
    yearLabel: '南宋绍兴三十年（1160）起',
    region: '南宋行在（临安）/ 东南',
    quote:
      '绍兴三十年（1160）行在始造会子，初以 1 贯铜钱（省陌 770 文）为面额，乾道以后分界发行并随界贬值（《宋史·食货志》）；GPIH/彭信威 1151–1160 十年米价 0.727 克银/升。',
    quoteSource: {
      id: 'songshi-shihuo-huizi',
      license: 'PD',
      kind: 'primary',
      locator:
        '《宋史·食货志》会子（绍兴三十年 1160 始行）；米价参 public/data/econ-nc decade=1151-60',
    },
    defaultUnit: 'huizi',
    unitSpec: {
      shengL: { lo: 0.67, hi: 0.67 },
      douL: { lo: 6.7, hi: 6.7 },
      shiL: { lo: 67, hi: 67 },
      liangG: { lo: 37.68, hi: 37.68 },
      source: {
        id: 'wu-chengluo',
        license: 'LicenseRef-citation-only',
        kind: 'secondary-compilation',
        locator: 'data-src/econ/unitconv-song.yaml：宋升 670 ml、宋两 37.68 g',
      },
    },
    riceQuotes: [
      {
        label: '彭信威→GPIH（1151–1160 十年平均）',
        basis: 'silver_g_per_liter',
        rateLo: 0.727,
        rateHi: 0.727,
        yearLabel: '1151–1160',
        confidence: 'low',
        source: {
          id: 'gpih-peng-rice',
          license: 'LicenseRef-citation-only',
          kind: 'secondary-compilation',
          locator: 'derived g_silver_per_liter decade=1151-60 (0.727 g/L; redistributable: false)',
        },
        redistributable: false,
      },
    ],
    wageQuote: null,
    wageMissingNote: '南宋非熟练工日工资资料零散，按 DATA §9.5 标「数据不足」',
    exchangeRates: {
      wenPerGuanShengmo: {
        lo: 770,
        hi: 770,
        yearLabel: '1127–1279',
        source: {
          id: 'songshi-shihuo-shengmo',
          license: 'PD',
          kind: 'primary',
          locator: '《宋史·食货志》南宋仍沿省陌 770 文/贯',
        },
      },
      wenPerHuiziGuan: {
        lo: 500,
        hi: 770,
        yearLabel: '1160–1173',
        source: {
          id: 'songshi-shihuo-huizi',
          license: 'PD',
          kind: 'primary',
          locator:
            '《宋史·食货志》绍兴末至乾道间新界会子约折铜钱 500–770 文/贯（后期嘉定端平再贬）',
        },
      },
      wenPerLiangSilver: {
        lo: 2000,
        hi: 3000,
        yearLabel: '1160–1173',
        source: {
          id: 'peng-xinwei-citation',
          license: 'LicenseRef-citation-only',
          kind: 'secondary-compilation',
          locator: '彭信威《中国货币史》南宋初至乾道银钱比价约 2,000–3,000 文/两（引用）',
        },
      },
      liangSilverPerShiRice: {
        lo: (67 * 0.727) / 37.68,
        hi: (67 * 0.727) / 37.68,
        yearLabel: '1151–1160',
        source: {
          id: 'gpih-peng-rice',
          license: 'LicenseRef-citation-only',
          kind: 'secondary-compilation',
          locator: '由 1151–1160 米价 0.727 克银/升 × 宋石 67 L ÷ 宋两 37.68 g 导出',
        },
      },
    },
    unitChainSummary: '南宋会子 1 贯（1160–1173 初界）≈ 500–770 文铜钱；宋两 37.68 g',
  },
  {
    id: 'ming-wanli-1590',
    title: '明万历（1573–1620 平均）· 白银与米价',
    eraRange: [1573, 1620],
    representativeYear: 1590,
    yearLabel: '明万历（1573–1620 平均）',
    region: '全国平均（一条鞭法后）',
    quote:
      '彭信威明代各朝平均（经 GPIH）：万历间米价 0.638 两/石；明石 = 100–107.3 L（≈ 75–91 kg 米），明两 = 36.9–37.3 g。',
    quoteSource: {
      id: 'gpih-peng-rice',
      license: 'LicenseRef-citation-only',
      kind: 'secondary-compilation',
      locator:
        'DATA §9.5 / C_economy_prices.md §4.6 彭信威明万历平均米价 0.638 两/石（经 GPIH；redistributable: false）',
    },
    defaultUnit: 'liang_silver',
    unitSpec: {
      shiL: { lo: 100, hi: 107.3 },
      liangG: { lo: 36.9, hi: 37.3 },
      source: {
        id: 'qiuguangming',
        license: 'LicenseRef-citation-only',
        kind: 'secondary-compilation',
        locator: 'DATA §9.5 明石 100–107.3 L、明两 36.9–37.3 g',
      },
    },
    riceQuotes: [
      {
        label: '彭信威明万历平均（经 GPIH）',
        basis: 'silver_liang_per_shi',
        rateLo: 0.638,
        rateHi: 0.638,
        yearLabel: '1573–1620',
        confidence: 'medium',
        source: {
          id: 'gpih-peng-rice',
          license: 'LicenseRef-citation-only',
          kind: 'secondary-compilation',
          locator: 'DATA §9.5 万历米价 0.638 两/石（彭信威，经 GPIH；redistributable: false）',
        },
        redistributable: false,
      },
    ],
    wageQuote: {
      label: '明末雇工日银推定（⚠️ 低置信）',
      basis: 'silver_liang_per_day',
      rateLo: 0.03,
      rateHi: 0.05,
      yearLabel: '1573–1620',
      confidence: 'low',
      explanation: '按雇工日银 0.03–0.05 两估算（⚠️ 低置信，待逐条核对《宛署杂记》工食银记载）',
      source: {
        id: 'wanshu-zaji-citation',
        license: 'LicenseRef-citation-only',
        kind: 'estimate',
        locator:
          'C_economy_prices.md §4.6 明万历雇工日银约 0.03–0.05 两（⚠️ 低置信，待核对《宛署杂记》）',
      },
      redistributable: true,
    },
    exchangeRates: {
      wenPerLiangSilver: {
        lo: 700,
        hi: 1000,
        yearLabel: '1573–1620',
        source: {
          id: 'peng-xinwei-citation',
          license: 'LicenseRef-citation-only',
          kind: 'secondary-compilation',
          locator: '彭信威《中国货币史》明万历银钱比价约 700–1,000 文/两（引用）',
        },
      },
      liangSilverPerShiRice: {
        lo: 0.638,
        hi: 0.638,
        yearLabel: '1573–1620',
        source: {
          id: 'gpih-peng-rice',
          license: 'LicenseRef-citation-only',
          kind: 'secondary-compilation',
          locator: 'DATA §9.5 万历米价 0.638 两/石（彭信威，经 GPIH）',
        },
      },
    },
    unitChainSummary:
      '明 1 石 = 100–107.3 L × 0.75–0.85 kg/L（≈ 75–91 kg 米） · 万历米 0.638 两/石',
    gapExplanation:
      '万历 1 两银按米价法约 590–930 元，按低置信雇工日银（0.03–0.05 两）约 3,500–7,700 元，同样体现前现代粮价与工资的巨大剪刀差。',
  },
  {
    id: 'qing-qianlong-1760',
    title: '清乾隆二十五年（1760）· 北京 vs 江南',
    eraRange: [1736, 1795],
    representativeYear: 1760,
    yearLabel: '清乾隆二十五年（1760）',
    region: '北京（Allen） / 江南全国（彭信威）',
    quote:
      '北京米价 1.345 克银/公斤、北京非熟练工日工资 3.24 克银（Allen 等 2011，经 GPIH）；江南/全国 1751–1760 十年平均 0.6106 克银/升（彭信威→GPIH）；清库平两 = 37.3 g。',
    quoteSource: {
      id: 'gpih-allen-2011',
      license: 'LicenseRef-citation-only',
      kind: 'secondary-compilation',
      locator:
        'DATA §9.5 / C_economy_prices.md §4.6 Allen et al. 2011 & 彭信威→GPIH (1760; redistributable: false)',
    },
    defaultUnit: 'liang_silver',
    unitSpec: {
      shiL: { lo: 103.5, hi: 103.5 },
      liangG: { lo: 37.3, hi: 37.3 },
      source: {
        id: 'qiuguangming',
        license: 'LicenseRef-citation-only',
        kind: 'secondary-compilation',
        locator: 'DATA §9.5 清石 103.5 L、库平两 37.3 g',
      },
    },
    riceQuotes: [
      {
        label: '北京（Allen 等 2011）',
        basis: 'silver_g_per_kg',
        rateLo: 1.345,
        rateHi: 1.345,
        yearLabel: '1760',
        confidence: 'high',
        source: {
          id: 'gpih-allen-2011',
          license: 'LicenseRef-citation-only',
          kind: 'secondary-compilation',
          locator:
            'Allen et al. 2011 (EHR) via GPIH: 北京 1760 米价 1.345 克银/公斤（redistributable: false）',
        },
        redistributable: false,
      },
      {
        label: '江南/全国（彭信威 1751–1760）',
        basis: 'silver_g_per_liter',
        rateLo: 0.6106,
        rateHi: 0.6106,
        yearLabel: '1751–1760',
        confidence: 'medium',
        source: {
          id: 'gpih-peng-rice',
          license: 'LicenseRef-citation-only',
          kind: 'secondary-compilation',
          locator: '彭信威→GPIH 1751–1760 十年平均米价 0.6106 克银/升（redistributable: false）',
        },
        redistributable: false,
      },
    ],
    wageQuote: {
      label: '北京非熟练工日工资（Allen 等 2011）',
      basis: 'silver_g_per_day',
      rateLo: 3.24,
      rateHi: 3.24,
      yearLabel: '1760',
      confidence: 'high',
      explanation: '1760 年北京非熟练工日工资 3.24 克银（1 库平两 ≈ 11.51 日工）',
      source: {
        id: 'gpih-allen-2011',
        license: 'LicenseRef-citation-only',
        kind: 'secondary-compilation',
        locator:
          'Allen et al. 2011 (EHR) via GPIH: 北京 1760 非熟练工日工资 3.24 克银（redistributable: false）',
      },
      redistributable: false,
    },
    exchangeRates: {
      wenPerLiangSilver: {
        lo: 800,
        hi: 950,
        yearLabel: '1760',
        source: {
          id: 'peng-xinwei-citation',
          license: 'LicenseRef-citation-only',
          kind: 'secondary-compilation',
          locator: '清乾隆中期京师/江南银钱比价约 800–950 文/两（引用）',
        },
      },
      liangSilverPerShiRice: {
        lo: (103.5 * 0.6106) / 37.3,
        hi: (103.5 * 0.85 * 1.345) / 37.3,
        yearLabel: '1760',
        source: {
          id: 'gpih-allen-2011',
          license: 'LicenseRef-citation-only',
          kind: 'secondary-compilation',
          locator: '1760 江南（彭 0.6106 克银/升）至北京（Allen 1.345 克银/公斤）折清石 103.5 L',
        },
      },
    },
    unitChainSummary:
      '清库平两 = 37.3 g · 北京（1.345 g/kg）与江南（0.6106 g/L）并列合并区间 · 日工 3.24 g 银',
    gapExplanation:
      '同一两银子在 1760 年北京按米价法约 140–180 元（合并江南 140–340 元），按工资法约 2,000–2,700 元——相差约 14 倍：前现代粮食相对便宜、劳动力相对低廉；关心「干多少天活」看工资法，关心「能买多少口粮」看米价法。',
  },
  {
    id: 'qing-guangxu-1900',
    title: '清光绪二十六年（1900）· 庚子年米价与工资',
    eraRange: [1890, 1911],
    representativeYear: 1900,
    yearLabel: '清光绪二十六年（1900）',
    region: '北京（Allen / 马德斌） / 全国（彭信威）',
    quote:
      '北京米价 2.806 克银/公斤（Allen 等）；彭信威 1891–1900 十年平均 0.8972 克银/升；北京城市非熟练工日工资 7.04 克银（Allen）/ 6.29 克银（马德斌）；清库平两 = 37.3 g。',
    quoteSource: {
      id: 'gpih-allen-2011',
      license: 'LicenseRef-citation-only',
      kind: 'secondary-compilation',
      locator:
        'DATA §9.5 / C_economy_prices.md §4.6 Allen 2011、马德斌、彭信威→GPIH (1900; redistributable: false)',
    },
    defaultUnit: 'liang_silver',
    unitSpec: {
      shiL: { lo: 103.5, hi: 103.5 },
      liangG: { lo: 37.3, hi: 37.3 },
      source: {
        id: 'qiuguangming',
        license: 'LicenseRef-citation-only',
        kind: 'secondary-compilation',
        locator: 'DATA §9.5 清石 103.5 L、库平两 37.3 g',
      },
    },
    riceQuotes: [
      {
        label: '北京（Allen 等 2011）',
        basis: 'silver_g_per_kg',
        rateLo: 2.806,
        rateHi: 2.806,
        yearLabel: '1900',
        confidence: 'high',
        source: {
          id: 'gpih-allen-2011',
          license: 'LicenseRef-citation-only',
          kind: 'secondary-compilation',
          locator:
            'Allen et al. 2011 via GPIH: 北京 1900 米价 2.806 克银/公斤（redistributable: false）',
        },
        redistributable: false,
      },
      {
        label: '全国（彭信威 1891–1900）',
        basis: 'silver_g_per_liter',
        rateLo: 0.8972,
        rateHi: 0.8972,
        yearLabel: '1891–1900',
        confidence: 'medium',
        source: {
          id: 'gpih-peng-rice',
          license: 'LicenseRef-citation-only',
          kind: 'secondary-compilation',
          locator: '彭信威→GPIH 1891–1900 十年平均米价 0.8972 克银/升（redistributable: false）',
        },
        redistributable: false,
      },
    ],
    wageQuote: {
      label: '北京城市非熟练工日工资（Allen / 马德斌）',
      basis: 'silver_g_per_day',
      rateLo: 6.29,
      rateHi: 7.04,
      yearLabel: '1900',
      confidence: 'high',
      explanation:
        '北京城市非熟练工日工资 6.29 克银（马德斌）至 7.04 克银（Allen），1 两 ≈ 5.30–5.93 日工',
      source: {
        id: 'gpih-ma-wages',
        license: 'LicenseRef-citation-only',
        kind: 'secondary-compilation',
        locator: 'Allen 2011 (7.04 g银/日) / 马德斌 GPIH (6.29 g银/日)（redistributable: false）',
      },
      redistributable: false,
    },
    exchangeRates: {
      wenPerLiangSilver: {
        lo: 1200,
        hi: 1500,
        yearLabel: '1900',
        source: {
          id: 'gpih-ma-wages',
          license: 'LicenseRef-citation-only',
          kind: 'secondary-compilation',
          locator: '光绪二十六年前后京津银钱比价区间（约 1,200–1,500 文/两，引用）',
        },
      },
      liangSilverPerShiRice: {
        lo: (103.5 * 0.8972) / 37.3,
        hi: (103.5 * 0.85 * 2.806) / 37.3,
        yearLabel: '1900',
        source: {
          id: 'gpih-allen-2011',
          license: 'LicenseRef-citation-only',
          kind: 'secondary-compilation',
          locator: '1900 全国（彭 0.8972 g/L）至北京（Allen 2.806 g/kg）折清石 103.5 L',
        },
      },
    },
    unitChainSummary:
      '清库平两 = 37.3 g · 北京（2.806 g/kg）与全国（0.8972 g/L）并列合并 · 日工 6.29–7.04 g 银',
    gapExplanation:
      '1900 年同样 1 两银按米价法约 66–230 元、按工资法约 930–1,370 元；例如庚子赔款 4.5 亿两按米价法约 300–1,000 亿元，按工资法约 4,200–6,200 亿元。',
  },
];

export function getPresetById(id: string): HistoricalPricePreset | null {
  return HISTORICAL_PRICE_PRESETS.find((p) => p.id === id) ?? null;
}

/**
 * Find the historical preset whose documented eraRange covers year.
 * Returns null outside documented eras (never extrapolates).
 */
export function selectPresetForYear(year: number): HistoricalPricePreset | null {
  if (!Number.isFinite(year)) return null;
  const exact = HISTORICAL_PRICE_PRESETS.find((p) => p.representativeYear === year);
  if (exact) return exact;
  const hits = HISTORICAL_PRICE_PRESETS.filter(
    (p) => year >= p.eraRange[0] && year <= p.eraRange[1],
  );
  if (hits.length === 0) return null;
  hits.sort((a, b) => a.eraRange[1] - a.eraRange[0] - (b.eraRange[1] - b.eraRange[0]));
  return hits[0] ?? null;
}
