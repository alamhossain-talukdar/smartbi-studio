// Realistic, deterministic sample datasets generated in the browser (seeded random numbers).
// They are processed through exactly the same pipeline as uploaded files.

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (r, arr) => arr[Math.floor(r() * arr.length)];
const between = (r, a, b) => a + r() * (b - a);
const int = (r, a, b) => Math.floor(between(r, a, b + 1));
const round = (v, d = 0) => Math.round(v * 10 ** d) / 10 ** d;
const pad = (n, w = 2) => String(n).padStart(w, '0');
const iso = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const addDays = (d, n) => new Date(d.getTime() + n * 86400000);
function gauss(r) { let u = 0; let v = 0; while (u === 0) u = r(); while (v === 0) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }

// ---------------------------------------------------------------- Garments production
function garments() {
  const r = rng(71);
  const factories = [
    { name: 'Unit-1 Gazipur', eff: 64, lines: 10 },
    { name: 'Unit-2 Ashulia', eff: 58, lines: 8 },
    { name: 'Unit-3 Narayanganj', eff: 69, lines: 8 },
    { name: 'Unit-4 Chattogram', eff: 54, lines: 6 },
  ];
  const buyers = ['H&M', 'Primark', 'Zara', 'Walmart', 'Tesco', 'C&A', 'Next', 'Uniqlo'];
  const styles = [
    { style: 'Basic Crew Neck Tee', smv: 8.5 }, { style: 'Polo Shirt', smv: 14.2 }, { style: 'Ladies Blouse', smv: 18.6 },
    { style: 'Kids Hoodie', smv: 21.4 }, { style: 'Denim Jeans', smv: 26.8 }, { style: 'Cargo Shorts', smv: 17.3 },
    { style: 'Sweatshirt', smv: 19.9 }, { style: 'Formal Shirt', smv: 24.5 }, { style: 'Leggings', smv: 9.8 }, { style: 'Jogger Pant', smv: 15.6 },
  ];
  // Orders
  const orders = [];
  for (let i = 0; i < 40; i++) {
    const st = pick(r, styles);
    orders.push({ no: `PO-${24100 + i * 7}`, buyer: pick(r, buyers), style: st.style, smv: round(st.smv * between(r, 0.95, 1.05), 2), ship: addDays(new Date(Date.UTC(2026, 8, 20)), int(r, 5, 110)) });
  }
  const rows = [];
  const start = new Date(Date.UTC(2026, 8, 1));
  for (const f of factories) {
    const lineOrders = [];
    for (let l = 1; l <= f.lines; l++) lineOrders.push(pick(r, orders));
    for (let day = 0; day < 75; day++) {
      const date = addDays(start, day);
      if (date.getUTCDay() === 5) continue; // Friday weekly holiday
      for (let l = 1; l <= f.lines; l++) {
        if (r() < 0.06) lineOrders[l - 1] = pick(r, orders); // style change-over
        const o = lineOrders[l - 1];
        const dept = l <= f.lines - 2 ? 'Sewing' : l === f.lines - 1 ? 'Finishing' : 'Cutting';
        const manpower = dept === 'Sewing' ? int(r, 32, 48) : dept === 'Finishing' ? int(r, 18, 28) : int(r, 10, 16);
        const minutes = manpower * 600; // 10 working hours
        const trendBoost = day * 0.06; // slow learning-curve improvement
        const eff = Math.max(28, Math.min(92, f.eff + trendBoost + gauss(r) * 6 + (o.smv > 22 ? -4 : 2)));
        const target = Math.round((minutes * (f.eff + 8) / 100) / o.smv / 10) * 10;
        let actual = Math.round((minutes * eff) / 100 / o.smv);
        if (r() < 0.015) actual = Math.round(actual * 0.35); // machine breakdown / power cut anomaly
        const checked = actual;
        const defects = Math.max(0, Math.round(checked * Math.max(0.6, between(r, 2, 7.5) + (f.name.includes('Chattogram') ? 2 : 0)) / 100));
        const rejection = Math.max(0, Math.round(defects * between(r, 0.08, 0.3)));
        const dhu = checked ? round((defects / checked) * 100, 2) : 0;
        const realEff = round((actual * o.smv) / minutes * 100, 1);
        const daysToShip = (o.ship - date) / 86400000;
        let status = 'Running';
        if (daysToShip < 0) status = r() < 0.85 ? 'Completed' : 'Delayed';
        else if (daysToShip < 12 && realEff < 50) status = 'At Risk';
        else if (r() < 0.03) status = 'On Hold';
        rows.push({
          Factory: f.name,
          Buyer: o.buyer,
          'Order Number': o.no,
          Style: o.style,
          Department: dept,
          'Production Date': iso(date),
          'Line Number': `Line-${pad(l)}`,
          'Target Quantity': target,
          'Actual Production': actual,
          'Rejection Quantity': rejection,
          'Defect Quantity': defects,
          DHU: dhu,
          Efficiency: realEff,
          SMV: o.smv,
          Manpower: manpower,
          'Shipment Date': iso(o.ship),
          'Production Status': status,
        });
      }
    }
  }
  return rows;
}

// ---------------------------------------------------------------- Sales performance
function sales() {
  const r = rng(42);
  const regions = { Dhaka: 1.6, Chattogram: 1.2, Khulna: 0.8, Rajshahi: 0.75, Sylhet: 0.7, Barishal: 0.5, Rangpur: 0.55, Mymensingh: 0.6 };
  const catalog = {
    Electronics: [['Smartphone', 22000], ['Laptop', 78000], ['Headphones', 3500], ['Smart Watch', 9000]],
    Apparel: [['Panjabi', 2800], ['Saree', 5500], ['T-Shirt', 650], ['Denim Jeans', 1900]],
    'Home & Kitchen': [['Rice Cooker', 4200], ['Blender', 3600], ['Dinner Set', 6200]],
    Grocery: [['Basmati Rice 5kg', 950], ['Soybean Oil 5L', 890], ['Tea 500g', 320]],
    Beauty: [['Face Wash', 450], ['Perfume', 2600], ['Hair Oil', 280]],
  };
  const customers = ['Aarong Retail', 'Shwapno', 'Agora', 'Meena Bazar', 'Unimart', 'Daraz Seller Hub', 'Bengal Traders', 'Rahman Enterprise', 'Karim & Sons', 'Lotus Distribution', 'Sunrise Corp', 'Green Mart', 'City Super Store', 'Delta Wholesale', 'Padma Retail'];
  const reps = ['Tanvir Ahmed', 'Nusrat Jahan', 'Rafiq Islam', 'Sadia Rahman', 'Imran Hossain', 'Farzana Akter', 'Mahmud Hasan'];
  const channels = ['Retail', 'Online', 'Wholesale', 'Corporate'];
  const rows = [];
  const start = new Date(Date.UTC(2025, 0, 1));
  const regionNames = Object.keys(regions);
  for (let i = 0; i < 1600; i++) {
    const day = int(r, 0, 699);
    const date = addDays(start, day);
    const month = date.getUTCMonth();
    const seasonal = 1 + 0.25 * Math.sin(((month - 2) / 12) * 2 * Math.PI) + (month === 3 || month === 5 ? 0.25 : 0); // Eid peaks
    const growth = 1 + day / 1400;
    const region = r() < 0.4 ? 'Dhaka' : pick(r, regionNames);
    const cat = pick(r, Object.keys(catalog));
    const [product, basePrice] = pick(r, catalog[cat]);
    const qty = Math.max(1, Math.round(between(r, 1, 30) * regions[region] * seasonal * growth));
    const price = round(basePrice * between(r, 0.9, 1.1), 0);
    const discount = pick(r, [0, 0, 0, 5, 10, 15]);
    const salesAmt = round(qty * price * (1 - discount / 100), 2);
    const cost = round(salesAmt * between(r, 0.62, 0.84), 2);
    rows.push({
      'Order ID': `SO-${100000 + i}`,
      'Order Date': iso(date),
      Region: region,
      Customer: pick(r, customers),
      'Sales Rep': pick(r, reps),
      Channel: pick(r, channels),
      Category: cat,
      Product: product,
      Quantity: qty,
      'Unit Price': price,
      'Discount %': discount,
      Sales: salesAmt,
      Cost: cost,
      Profit: round(salesAmt - cost, 2),
      Returned: r() < 0.04 ? 'Yes' : 'No',
    });
  }
  // inject some data-quality issues on purpose
  rows[10].Customer = '';
  rows[57]['Sales Rep'] = '';
  rows[300].Region = '';
  rows.push({ ...rows[5] }, { ...rows[99] }, { ...rows[420] });
  return rows;
}

// ---------------------------------------------------------------- Inventory
function inventory() {
  const r = rng(9);
  const cats = {
    Fabric: ['Single Jersey 160 GSM', 'Pique 220 GSM', 'Fleece 280 GSM', 'Denim 12oz', 'Poplin 120 GSM', 'Rib 1x1'],
    Yarn: ['Cotton 30/1 Combed', 'Cotton 24/1 Carded', 'Polyester 150D', 'Spandex 40D'],
    Trims: ['Main Label', 'Care Label', 'Hang Tag', 'Sewing Thread', 'Elastic 1"'],
    Accessories: ['Button 18L', 'Metal Zipper', 'Snap Button', 'Drawcord', 'Rivet'],
    Packaging: ['Poly Bag', 'Carton 5-ply', 'Tissue Paper', 'Hanger', 'Barcode Sticker'],
    Chemicals: ['Reactive Dye Black', 'Softener', 'Enzyme', 'Detergent'],
  };
  const units = { Fabric: 'KG', Yarn: 'KG', Trims: 'PCS', Accessories: 'PCS', Packaging: 'PCS', Chemicals: 'KG' };
  const warehouses = ['Central Store Gazipur', 'Ashulia Store', 'Narayanganj Store', 'Chattogram Bonded WH'];
  const suppliers = ['Square Textiles', 'Beximco', 'YKK Bangladesh', 'Avery Dennison', 'Coats Bangladesh', 'Paxar', 'Local Vendor A', 'Huntsman'];
  const rows = [];
  let n = 1;
  for (const [cat, items] of Object.entries(cats)) {
    for (const item of items) {
      for (const wh of warehouses) {
        if (r() < 0.2) continue;
        const cost = cat === 'Fabric' ? between(r, 3.5, 9) : cat === 'Yarn' ? between(r, 2.8, 5.5) : cat === 'Chemicals' ? between(r, 4, 18) : between(r, 0.01, 0.6);
        const consumption = Math.round(cat === 'Fabric' || cat === 'Yarn' ? between(r, 800, 9000) : cat === 'Chemicals' ? between(r, 50, 600) : between(r, 5000, 90000));
        const reorder = Math.round(consumption * between(r, 0.4, 0.8));
        const stock = r() < 0.08 ? 0 : Math.round(consumption * between(r, 0.1, 2.6));
        const status = stock === 0 ? 'Out of Stock' : stock < reorder ? 'Low Stock' : stock > consumption * 2.2 ? 'Overstock' : 'In Stock';
        rows.push({
          SKU: `SKU-${pad(n++, 4)}`,
          'Item Name': item,
          Category: cat,
          Unit: units[cat],
          Warehouse: wh,
          Supplier: pick(r, suppliers),
          'Stock Qty': stock,
          'Reorder Level': reorder,
          'Monthly Consumption': consumption,
          'Unit Cost (USD)': round(cost, 3),
          'Stock Value (USD)': round(stock * cost, 2),
          'Lead Time (Days)': int(r, 7, 60),
          'Last Restock Date': iso(addDays(new Date(Date.UTC(2026, 5, 1)), int(r, 0, 180))),
          'Stock Status': status,
        });
      }
    }
  }
  return rows;
}

// ---------------------------------------------------------------- HR employees
function hr() {
  const r = rng(5);
  const first = { Male: ['Rahim', 'Karim', 'Hasan', 'Sakib', 'Arif', 'Jamal', 'Fahim', 'Rakib', 'Shuvo', 'Tariq', 'Nayeem', 'Sohel', 'Mamun'], Female: ['Ayesha', 'Fatema', 'Nusrat', 'Sumaiya', 'Tania', 'Rupa', 'Mitu', 'Shirin', 'Lima', 'Jannat', 'Shapla', 'Moushumi'] };
  const last = ['Ahmed', 'Hossain', 'Islam', 'Rahman', 'Khan', 'Chowdhury', 'Akter', 'Begum', 'Sarker', 'Uddin', 'Miah', 'Talukder'];
  const depts = {
    Production: [['Sewing Operator', 'G-7', 12500], ['Line Supervisor', 'G-4', 24000], ['Production Manager', 'M-2', 95000]],
    Quality: [['QC Inspector', 'G-5', 17000], ['QA Executive', 'S-3', 38000], ['Quality Manager', 'M-2', 90000]],
    Merchandising: [['Merchandiser', 'S-3', 45000], ['Sr. Merchandiser', 'S-1', 70000], ['Merchandising Manager', 'M-1', 130000]],
    'HR & Admin': [['HR Executive', 'S-3', 36000], ['Admin Officer', 'S-4', 30000], ['HR Manager', 'M-2', 95000]],
    Finance: [['Accounts Officer', 'S-4', 32000], ['Sr. Accountant', 'S-2', 52000], ['Finance Manager', 'M-1', 120000]],
    IT: [['IT Support', 'S-4', 30000], ['ERP Developer', 'S-2', 65000], ['IT Manager', 'M-1', 125000]],
    Maintenance: [['Mechanic', 'G-5', 16000], ['Electrician', 'G-5', 17500], ['Maintenance Engineer', 'S-2', 55000]],
  };
  const weights = { Production: 0.5, Quality: 0.12, Merchandising: 0.08, 'HR & Admin': 0.06, Finance: 0.05, IT: 0.04, Maintenance: 0.15 };
  const locations = ['Gazipur', 'Ashulia', 'Narayanganj', 'Chattogram', 'Head Office Dhaka'];
  const rows = [];
  const deptNames = Object.keys(depts);
  for (let i = 0; i < 520; i++) {
    let x = r();
    let dept = deptNames[0];
    for (const d of deptNames) { x -= weights[d]; if (x <= 0) { dept = d; break; } }
    const roleIdx = r() < 0.78 ? 0 : r() < 0.85 ? 1 : 2;
    const [title, grade, base] = depts[dept][roleIdx];
    const gender = dept === 'Production' ? (r() < 0.62 ? 'Female' : 'Male') : r() < 0.3 ? 'Female' : 'Male';
    const join = addDays(new Date(Date.UTC(2012, 0, 1)), int(r, 0, 5300));
    const tenure = (Date.UTC(2026, 11, 1) - join) / (365 * 86400000);
    const age = Math.round(Math.max(19, Math.min(58, 20 + tenure + between(r, 0, 14) + roleIdx * 6)));
    const salary = Math.round(base * (1 + tenure * 0.045) * between(r, 0.92, 1.1) / 10) * 10;
    rows.push({
      'Employee ID': `EMP-${10000 + i}`,
      'Employee Name': `${pick(r, first[gender])} ${pick(r, last)}`,
      Gender: gender,
      Department: dept,
      Designation: title,
      Grade: grade,
      Location: dept === 'Merchandising' || dept === 'Finance' ? 'Head Office Dhaka' : pick(r, locations.slice(0, 4)),
      'Joining Date': iso(join),
      Age: age,
      'Monthly Salary (BDT)': salary,
      'Attendance %': round(Math.min(100, between(r, 86, 100)), 1),
      'Overtime Hours': dept === 'Production' || dept === 'Maintenance' ? int(r, 10, 52) : int(r, 0, 12),
      'Performance Score': round(Math.max(1, Math.min(5, 3.4 + gauss(r) * 0.7)), 1),
      Status: r() < 0.1 ? 'Resigned' : 'Active',
    });
  }
  rows[33]['Performance Score'] = '';
  rows[120]['Attendance %'] = '';
  return rows;
}

// ---------------------------------------------------------------- Financial performance
function finance() {
  const r = rng(13);
  const units = { 'Knit Division': 4.2, 'Woven Division': 3.1, 'Denim Division': 2.4, 'Sweater Division': 1.5 };
  const rows = [];
  for (let m = 0; m < 36; m++) {
    const date = new Date(Date.UTC(2024, m, 1));
    const season = 1 + 0.18 * Math.sin(((m % 12) - 1) / 12 * 2 * Math.PI);
    for (const [bu, scale] of Object.entries(units)) {
      const revenue = round(scale * 1e6 * season * (1 + m * 0.012) * between(r, 0.9, 1.1), 0);
      const budget = round(scale * 1e6 * season * (1 + m * 0.014), 0);
      const cogs = round(revenue * between(r, 0.66, 0.76), 0);
      const opex = round(revenue * between(r, 0.1, 0.15), 0);
      const ebitda = revenue - cogs - opex;
      const dep = round(scale * 42000, 0);
      const interest = round(scale * 25000 * between(r, 0.8, 1.2), 0);
      const tax = round(Math.max(0, (ebitda - dep - interest) * 0.12), 0);
      rows.push({
        Month: iso(date),
        'Business Unit': bu,
        Revenue: revenue,
        'Budget Revenue': budget,
        COGS: cogs,
        'Gross Profit': revenue - cogs,
        'Operating Expenses': opex,
        EBITDA: ebitda,
        'Net Profit': ebitda - dep - interest - tax,
        'Gross Margin %': round(((revenue - cogs) / revenue) * 100, 1),
        'Cash Flow': round((ebitda - tax) * between(r, 0.6, 1.1), 0),
        'Accounts Receivable': round(revenue * between(r, 0.9, 1.6), 0),
        'Export Orders': int(r, 8, 30) * Math.round(scale),
      });
    }
  }
  return rows;
}

export const SAMPLE_DATASETS = [
  { id: 'garments', name: 'Garments Production', description: 'Line-wise daily production of 4 RMG factories: target vs actual, efficiency, DHU, rejection, SMV, manpower and shipments.', icon: 'Shirt', color: 'from-brand-500 to-violet-500', generate: garments },
  { id: 'sales', name: 'Sales Performance', description: 'Two years of orders across Bangladesh regions, customers, products, channels with sales, cost and profit.', icon: 'TrendingUp', color: 'from-emerald-500 to-teal-500', generate: sales },
  { id: 'inventory', name: 'Inventory Management', description: 'Fabric, yarn, trims and accessories stock by warehouse with reorder levels, consumption and stock value.', icon: 'Boxes', color: 'from-amber-500 to-orange-500', generate: inventory },
  { id: 'hr', name: 'HR Employee Data', description: '520 employees with department, designation, salary, attendance, overtime and performance.', icon: 'Users', color: 'from-pink-500 to-rose-500', generate: hr },
  { id: 'finance', name: 'Financial Performance', description: 'Monthly P&L by business unit: revenue vs budget, COGS, gross profit, EBITDA, net profit and cash flow.', icon: 'Landmark', color: 'from-sky-500 to-indigo-500', generate: finance },
];
