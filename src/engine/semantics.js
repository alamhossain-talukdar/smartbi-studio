// Semantic understanding of columns: roles (measure / dimension / date / id) and business meaning from names.

const MEASURE_SEMANTICS = [
  { key: 'sales', re: /\b(sales|turnover|gmv)\b/i, agg: 'sum', priority: 100, money: true },
  { key: 'revenue', re: /\b(revenue|income|earning)/i, agg: 'sum', priority: 98, money: true },
  { key: 'actual', re: /\b(actual|achieved|output|produced|production)\b/i, agg: 'sum', priority: 95 },
  { key: 'profit', re: /\b(profit|ebitda|margin amount|net income)\b/i, agg: 'sum', priority: 90, money: true },
  { key: 'target', re: /\b(target|plan|planned|goal|budget|forecast|quota)\b/i, agg: 'sum', priority: 60 },
  { key: 'quantity', re: /\b(qty|quantity|units|pcs|pieces|volume|order qty)\b/i, agg: 'sum', priority: 80 },
  { key: 'amount', re: /\b(amount|value|total|cash|receivable|payable|cogs|cost|expense|expenses|spend|price total)\b/i, agg: 'sum', priority: 70, money: true },
  { key: 'rejection', re: /\b(reject|rejection|defect|defects|rework|alter|wastage|scrap)\b/i, agg: 'sum', priority: 65 },
  { key: 'dhu', re: /\bdhu\b|defects? per hundred/i, agg: 'avg', priority: 64, rate: true },
  { key: 'efficiency', re: /\b(efficiency|eff|utili[sz]ation|productivity|oee)\b/i, agg: 'avg', priority: 75, rate: true },
  { key: 'smv', re: /\b(smv|sam|standard minute)/i, agg: 'avg', priority: 40, rate: true },
  { key: 'manpower', re: /\b(manpower|headcount|operators?|workers?|employees count|man ?power)\b/i, agg: 'avg', priority: 50 },
  { key: 'salary', re: /\b(salary|wage|pay|compensation|ctc)\b/i, agg: 'sum', priority: 72, money: true },
  { key: 'stock', re: /\b(stock|inventory|on ?hand|balance|reorder|consumption)\b/i, agg: 'sum', priority: 62 },
  { key: 'price', re: /\b(price|rate|cost per|unit cost|fob|cm)\b/i, agg: 'avg', priority: 45, rate: true, money: true },
  { key: 'percent', re: /(%|percent|pct|ratio|share|margin|attendance|score|rating|discount)/i, agg: 'avg', priority: 48, rate: true },
  { key: 'age', re: /\b(age|tenure|experience|years|lead ?time|days|duration|hours|overtime)\b/i, agg: 'avg', priority: 35, rate: true },
];

const DIMENSION_SEMANTICS = [
  { key: 'region', re: /\b(region|zone|area|territory|division|district|city|country|state|location|branch|market)\b/i, priority: 90 },
  { key: 'category', re: /\b(category|segment|type|class|group|family|sub-?category|channel)\b/i, priority: 85 },
  { key: 'product', re: /\b(product|item|sku name|article|model|style|brand|item name)\b/i, priority: 82 },
  { key: 'customer', re: /\b(customer|client|account name|buyer|retailer|distributor)\b/i, priority: 80 },
  { key: 'factory', re: /\b(factory|plant|mill|site|warehouse|store|business unit|unit[-\s]?\d+|units? name)\b/i, priority: 84 },
  { key: 'line', re: /\b(line|machine|section|floor|table|shift)\b/i, priority: 78 },
  { key: 'department', re: /\b(department|dept|team|function|division)\b/i, priority: 76 },
  { key: 'status', re: /\b(status|stage|state|condition|priority|result|returned)\b/i, priority: 70 },
  { key: 'person', re: /\b(employee|staff|sales ?rep|agent|manager|supervisor|operator name|name)\b/i, priority: 55 },
  { key: 'designation', re: /\b(designation|title|role|position|grade|level)\b/i, priority: 60 },
  { key: 'supplier', re: /\b(supplier|vendor)\b/i, priority: 65 },
  { key: 'gender', re: /\b(gender|sex)\b/i, priority: 50 },
  { key: 'order', re: /\b(order|po|invoice|ticket|transaction)\b/i, priority: 40 },
];

const ID_NAME = /(\bid\b|_id\b|\bids?$|\bcode\b|\bsku\b|\bno\.?$|\bnumber\b|\bnum\b|#|serial|uuid|email|phone|mobile)/i;
const NUMERIC_DIM_NAME = /\b(line|year|grade|level|floor|week|zone|no|number|rank|shift|month|quarter|code|id)\b/i;
const DATE_PRIORITY = [/order|transaction|sales|invoice/i, /production|prod/i, /date/i, /month/i];

export function measureSemantic(name) {
  // percent / rate words win over generic sum words when both present (e.g., "Gross Margin %")
  if (/%|percent|pct/i.test(name)) return MEASURE_SEMANTICS.find((s) => s.key === 'percent');
  if (/\bdhu\b/i.test(name)) return MEASURE_SEMANTICS.find((s) => s.key === 'dhu');
  if (/unit (price|cost)|price|rate\b/i.test(name) && !/total|amount|value/i.test(name)) return MEASURE_SEMANTICS.find((s) => s.key === 'price');
  for (const key of ['target', 'rejection', 'efficiency', 'manpower', 'smv']) {
    const sem = MEASURE_SEMANTICS.find((s) => s.key === key);
    if (sem.re.test(name)) return sem;
  }
  return MEASURE_SEMANTICS.find((s) => s.re.test(name)) || null;
}

export function dimensionSemantic(name) {
  return DIMENSION_SEMANTICS.find((s) => s.re.test(name)) || null;
}

/**
 * Analyse columns → enriched metadata used by the recommendation engine, visual studio and filters.
 */
export function analyzeColumns(columns, profile) {
  const rowCount = profile.rowCount || 0;
  const pmap = Object.fromEntries(profile.columns.map((p) => [p.name, p]));
  return columns.map((c) => {
    const p = pmap[c.name] || {};
    const unique = p.unique || 0;
    const uniqueRatio = p.count ? unique / p.count : 0;
    const meta = { name: c.name, type: c.type, unique, uniqueRatio, nullPct: p.nullPct || 0, profile: p };
    if (c.type === 'date') {
      meta.role = 'date';
      meta.priority = DATE_PRIORITY.findIndex((re) => re.test(c.name));
      if (meta.priority < 0) meta.priority = 9;
      // "attribute" dates describe an entity (joining date, last restock) rather than when a transaction happened
      meta.attribute = /(last|restock|joining|join|hire|birth|dob|expiry|expire|updated|created|ship|delivery|due)/i.test(c.name);
      if (meta.attribute) meta.priority += 20;
      return meta;
    }
    if (c.type === 'boolean') {
      meta.role = 'dimension';
      meta.semantic = 'flag';
      meta.dimPriority = 40;
      return meta;
    }
    if (c.type === 'number') {
      const integer = p.isInteger;
      if ((NUMERIC_DIM_NAME.test(c.name) && integer && unique <= 60) || (ID_NAME.test(c.name) && uniqueRatio > 0.9)) {
        meta.role = ID_NAME.test(c.name) && uniqueRatio > 0.9 ? 'id' : 'dimension';
        meta.semantic = dimensionSemantic(c.name)?.key || 'code';
        meta.dimPriority = dimensionSemantic(c.name)?.priority || 30;
        return meta;
      }
      if (unique <= 1) { meta.role = 'constant'; return meta; }
      const sem = measureSemantic(c.name);
      meta.role = 'measure';
      meta.semantic = sem?.key || 'number';
      meta.defaultAgg = sem?.agg || (p.max <= 100 && p.min >= 0 && !integer && unique > 20 ? 'avg' : 'sum');
      meta.rate = !!sem?.rate || meta.defaultAgg === 'avg';
      meta.money = !!sem?.money;
      meta.measurePriority = (sem?.priority || 30) + Math.min(10, Math.log10(Math.abs(p.sum || 1) + 1));
      return meta;
    }
    // text
    const sem = dimensionSemantic(c.name);
    if ((uniqueRatio > 0.9 && rowCount > 20) || (ID_NAME.test(c.name) && uniqueRatio > 0.5 && !sem)) {
      meta.role = 'id';
      meta.semantic = sem?.key || 'id';
      return meta;
    }
    if (unique <= 1) { meta.role = 'constant'; return meta; }
    meta.role = 'dimension';
    meta.semantic = sem?.key || 'text';
    // dimensions with very many values are less useful for charts
    meta.dimPriority = (sem?.priority || 45) - (unique > 60 ? 35 : unique > 25 ? 10 : 0) - (unique < 2 ? 50 : 0);
    if (/\bid\b|number|code|no\b/i.test(c.name) && sem?.key === 'order') meta.dimPriority = 20;
    return meta;
  });
}

export function rolesSummary(meta) {
  return {
    measures: meta.filter((m) => m.role === 'measure').sort((a, b) => b.measurePriority - a.measurePriority),
    dimensions: meta.filter((m) => m.role === 'dimension').sort((a, b) => b.dimPriority - a.dimPriority),
    dates: meta.filter((m) => m.role === 'date').sort((a, b) => a.priority - b.priority),
    ids: meta.filter((m) => m.role === 'id'),
  };
}

export const SEMANTIC_LABELS = {
  region: 'Regional', category: 'Category', product: 'Product', customer: 'Customer', factory: 'Factory', line: 'Line',
  department: 'Department', status: 'Status', person: 'People', designation: 'Designation', supplier: 'Supplier', gender: 'Gender', order: 'Order',
};
