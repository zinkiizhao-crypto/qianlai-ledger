const CATEGORY_KEYWORDS = [
  {
    names: ['奶粉辅食'],
    keywords: ['奶粉', '辅食', '米粉', '果泥', '爱他美', '美素', '飞鹤', '启赋', 'a2', 'dha', '钙铁锌'],
  },
  {
    names: ['纸尿裤洗护'],
    keywords: ['纸尿裤', '拉拉裤', '尿不湿', '棉柔巾', '湿巾', '好奇', '帮宝适', '花王', '尤妮佳', '护臀膏', '婴儿洗'],
  },
  {
    names: ['婴儿用品车床'],
    keywords: ['婴儿车', '推车', '婴儿床', '安全座椅', '奶瓶', '温奶器', '吸奶器', '背带', '腰凳'],
  },
  {
    names: ['宝宝服饰'],
    keywords: ['连体衣', '包屁衣', '爬服', '口水巾', '睡袋', '童装', '学步鞋', '宝宝'],
  },
  {
    names: ['儿保疫苗医疗'],
    keywords: ['儿保', '疫苗', '五联', '13价', '轮状', '儿科', '儿童医院'],
  },
  {
    names: ['产检生产月子'],
    keywords: ['产检', '月子', '月嫂', '分娩', '妇产', '待产', '胎心'],
  },
  {
    names: ['早教玩具绘本'],
    keywords: ['绘本', '早教', '玩具', '积木', '爬行垫', '黑白卡', '故事机'],
  },
  {
    names: ['全屋定制'],
    keywords: ['全屋定制', '橱柜', '衣柜', '翻新门板', '柜门', '榻榻米', '酒柜', '玄关柜', '生态板', '颗粒板', '欧松板'],
  },
  {
    names: ['卫浴五金'],
    keywords: ['五金', '不锈钢', '马桶', '智能马桶', '花洒', '浴室柜', '龙头', '地漏', '角阀', '铰链', '合页', '拉手', '开关', '插座', '公牛', '九牧', '箭牌', 'toto'],
  },
  {
    names: ['主材建材'],
    keywords: ['瓷砖', '地砖', '木地板', '乳胶漆', '立邦', '多乐士', '门窗', '封窗', '石膏线', '美缝', '板材', '实木'],
  },
  {
    names: ['硬装施工'],
    keywords: ['水电', '瓦工', '木工', '油漆', '拆改', '半包', '全包', '装修款', '工长', '腻子'],
  },
  {
    names: ['家具软装'],
    keywords: ['沙发', '床垫', '实木床', '餐桌', '餐椅', '窗帘', '灯具', '吸顶灯', '茶几', '地毯'],
  },
  {
    names: ['家用电器'],
    keywords: ['空调', '冰箱', '洗衣机', '烘干机', '电视', '油烟机', '燃气灶', '洗碗机', '净水器', '格力', '美的', '海尔', '西门子'],
  },
  {
    names: ['设计验房'],
    keywords: ['设计费', '验房', '监理', '开荒保洁', '除甲醛'],
  },
  {
    names: ['新家装修'],
    keywords: ['装修', '定制', '建材', '家居'],
  },
  {
    names: ['餐饮美食'],
    keywords: [
      '餐饮', '美团', '饿了么', '麦当劳', '肯德基', '星巴克', '瑞幸', '喜茶', '霸王茶姬',
      '奶茶', '咖啡', '牛肉面', '火锅', '烧烤', '早餐', '午餐', '晚餐', '外卖', '饭店', '餐厅', '面馆',
    ],
  },
  {
    names: ['买菜日用'],
    keywords: [
      '超市', '盒马', '山姆', '永辉', '大润发', '沃尔玛', '朴朴', '叮咚', '菜市场',
      '生鲜', '水果', '蔬菜', '牛奶', '鸡蛋', '猪肉', '纸巾', '洗衣液', '日用', '便利店', '711', '罗森',
    ],
  },
  {
    names: ['交通出行'],
    keywords: ['滴滴', '打车', '高德', '地铁', '公交', '高铁', '12306', '机票', '加油', '中石化', '中石油', '高速', '停车'],
  },
  {
    names: ['水电燃气'],
    keywords: ['水费', '电费', '燃气费', '天然气', '国家电网', '物业水电'],
  },
  {
    names: ['医疗健康'],
    keywords: ['医院', '药店', '大药房', '体检', '挂号', '门诊', '医保'],
  },
  {
    names: ['服饰购物'],
    keywords: ['优衣库', 'zara', 'nike', 'adidas', '衣服', '外套', '裤子', '鞋子', '羽绒服'],
  },
  {
    names: ['休闲娱乐'],
    keywords: ['电影', '猫眼', '淘票票', '门票', '乐园', '旅游', '酒店', 'ktv'],
  },
];

const SUMMARY_LINE_RE = /^(合计|总计|实付|实付款|应付|应付款|总金额|小计|优惠|折扣|找零|满减|配送费合计|付款金额|交易金额|支付成功|当前状态)/;
const IGNORE_TITLE_RE = /^(微信支付|支付宝|我的订单|订单详情|账单详情|支付成功|交易成功|已签收|待付款|待发货|待收货|评价|全部|更多|申请退款|查看物流|确认收货|欢迎光临|谢谢惠顾|收银台|门店|单号|流水号|时间|日期|方式|免运费)/;

function groupIntoLines(observations) {
  const lines = [];
  for (const obs of observations) {
    const text = String(obs.text || '').trim();
    if (!text) continue;
    const last = lines[lines.length - 1];
    if (last && Math.abs(last.y - obs.y) <= 0.018) {
      last.parts.push(obs);
    } else {
      lines.push({ y: obs.y, parts: [obs] });
    }
  }
  return lines.map((line) => {
    line.parts.sort((a, b) => a.x - b.x);
    return line.parts.map((p) => p.text).join(' ').trim();
  });
}

function matchCategory(text, categories, type = 'expense') {
  const lower = text.toLowerCase();
  const pool = categories.filter((c) => c.type === type);

  for (const rule of CATEGORY_KEYWORDS) {
    if (rule.keywords.some((kw) => lower.includes(kw))) {
      const found = pool.find((c) => rule.names.includes(c.name));
      if (found) return found;
    }
  }

  const direct = pool.find(
    (c) => lower.includes(c.name.toLowerCase()) || c.name.toLowerCase().includes(lower)
  );
  if (direct) return direct;

  return (
    pool.find((c) => c.name === '买菜日用') ||
    pool.find((c) => c.name === '餐饮美食') ||
    pool.find((c) => c.name === '其他支出') ||
    pool[0]
  );
}

function extractDate(lines) {
  const joined = lines.join('\n');
  const m1 = joined.match(/(20\d{2})[-/.年](\d{1,2})[-/.月](\d{1,2})/);
  if (m1) {
    return `${m1[1]}-${String(Number(m1[2])).padStart(2, '0')}-${String(Number(m1[3])).padStart(2, '0')}`;
  }
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
}

function parseAmountCents(str) {
  const cleaned = str.replace(/[,，\s]/g, '');
  const val = Number(cleaned);
  if (!Number.isFinite(val) || val <= 0 || val > 10000000) return null;
  return Math.round(val * 100);
}

function isUsefulTitle(line) {
  if (!line || line.length < 3) return false;
  if (IGNORE_TITLE_RE.test(line)) return false;
  if (/^[¥￥\-+]?\d+(\.\d{1,2})?$/.test(line)) return false;
  if (/^\d{4}[-/.]/.test(line)) return false;
  if (/^(7天无理由|假一赔|极速退款|晚发赔|退换货|官方立减|官方补贴)/.test(line)) return false;
  if (/^(已签收|运输中|派送中|快递)/.test(line)) return false;
  return true;
}

/**
 * Parse OCR observations from payment, shopping receipt, or multi-order list screenshots.
 */
export function parseReceiptObservations(observations, categories) {
  const lines = groupIntoLines(observations);
  const date = extractDate(lines);
  const fullText = lines.join('\n');

  const multiOrderItems = [];
  const itemized = [];
  let currentOrderTitle = '';
  let merchantOrTitle = '';

  for (const line of lines.slice(0, 10)) {
    if (isUsefulTitle(line) && line.length <= 40) {
      merchantOrTitle = line;
      break;
    }
  }

  for (const line of lines) {
    // 1. Detect payment / order total lines (e.g., "实付 ¥160", "实付 ¥70.56 (免运费)", "合计 597.90")
    const summaryMatch = line.match(
      /(?:实付(?:款)?|合计|总计|应付(?:款)?|付款金额|交易金额|总金额)\s*[:：]?\s*[¥￥\-]?\s*(\d[\d,]*(?:\.\d{1,2})?)/
    );
    if (summaryMatch) {
      const cents = parseAmountCents(summaryMatch[1]);
      if (cents) {
        const title = currentOrderTitle || merchantOrTitle || '订单消费';
        const cat = matchCategory(`${title} ${line}`, categories, 'expense');
        multiOrderItems.push({
          note: title.slice(0, 80),
          amountCents: cents,
          type: 'expense',
          categoryId: cat?.id || '',
          categoryName: cat?.name || '',
        });
        currentOrderTitle = '';
      }
      continue;
    }

    if (SUMMARY_LINE_RE.test(line)) continue;

    // 2. Detect itemized receipt line: "<item name> ... <price>"
    const itemMatch = line.match(/^(.+?)\s+[¥￥\-]?\s*(\d{1,6}(?:\.\d{1,2}))$/);
    if (itemMatch) {
      const name = itemMatch[1].replace(/[×x*]\s*\d+$/i, '').trim();
      const cents = parseAmountCents(itemMatch[2]);
      if (
        cents &&
        name.length >= 2 &&
        !IGNORE_TITLE_RE.test(name) &&
        !/^(数量|单价|金额|小计|折扣|运费|税费)/.test(name)
      ) {
        const cat = matchCategory(`${merchantOrTitle} ${name}`, categories, 'expense');
        itemized.push({
          note: name.slice(0, 80),
          amountCents: cents,
          type: 'expense',
          categoryId: cat?.id || '',
          categoryName: cat?.name || '',
        });
        continue;
      }
    }

    // 3. Track candidate product/order title for multi-order lists
    if (isUsefulTitle(line) && !currentOrderTitle) {
      currentOrderTitle = line.replace(/[>›]+$/, '').trim();
    } else if (isUsefulTitle(line) && currentOrderTitle.length < 10 && line.length > currentOrderTitle.length) {
      // Prefer longer product title over short shop name
      currentOrderTitle = `${currentOrderTitle} · ${line}`.slice(0, 80);
    }
  }

  // If multiple orders were detected (e.g., Taobao "我的订单" with 2+ "实付" lines)
  if (multiOrderItems.length >= 2) {
    return { rawText: fullText, date, items: multiOrderItems };
  }

  // If itemized receipt (2+ product lines)
  if (itemized.length >= 2) {
    return { rawText: fullText, date, items: itemized };
  }

  // Single order / payment screenshot
  if (multiOrderItems.length === 1) {
    return { rawText: fullText, date, items: multiOrderItems };
  }
  if (itemized.length === 1) {
    return { rawText: fullText, date, items: itemized };
  }

  // Fallback: look for standalone prominent amount
  let singleCents = null;
  for (const line of lines) {
    const m = line.match(/^[¥￥\-+]\s*(\d[\d,]*(?:\.\d{1,2})?)$/);
    if (m) {
      const c = parseAmountCents(m[1]);
      if (c) {
        singleCents = c;
        break;
      }
    }
  }
  if (!singleCents) {
    const m = fullText.match(/[¥￥\-]\s*(\d{1,6}(?:\.\d{1,2})?)/);
    if (m) singleCents = parseAmountCents(m[1]);
  }

  const note = merchantOrTitle || '截图识别消费';
  const cat = matchCategory(`${fullText} ${note}`, categories, 'expense');

  return {
    rawText: fullText,
    date,
    items: singleCents
      ? [
          {
            note: note.slice(0, 80),
            amountCents: singleCents,
            type: 'expense',
            categoryId: cat?.id || '',
            categoryName: cat?.name || '',
          },
        ]
      : [],
  };
}
