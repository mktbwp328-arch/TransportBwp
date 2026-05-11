const SUPABASE_URL = 'https://xlnhgsemreqweqkislqd.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inhsbmhnc2VtcmVxd2Vxa2lzbHFkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzg0NjYyNzUsImV4cCI6MjA5NDA0MjI3NX0.KK3ANCCg9pWprCjo7ta0t8hLQwWNiZVQlUIr5wsVXWE';
const sb = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// ===== DATA =====
const MONTHS = ['มกราคม','กุมภาพันธ์','มีนาคม','เมษายน','พฤษภาคม','มิถุนายน','กรกฎาคม','สิงหาคม','กันยายน','ตุลาคม','พฤศจิกายน','ธันวาคม'];
const MONTHS_SHORT = ['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'];
const COLORS = ['#6366f1','#22d3ee','#34d399','#fbbf24','#fb7185','#fb923c','#a78bfa'];
const COLORS_BG = COLORS.map(c => c + '33');

let vehicles = [];
let rawData = [];


// Keys: cost, km, liters, trips, weight, costPerKg, costPerKm, costPerLiter, costPerTrip

const metricLabels = {
  cost:'ค่าน้ำมัน (บาท)', km:'ระยะทาง (กม.)', liters:'น้ำมัน (ลิตร)',
  trips:'จำนวนเที่ยว', weight:'น้ำหนัก (กก.)',
  costPerKg:'บาท/กก.', costPerKm:'บาท/กม.', costPerLiter:'บาท/ลิตร', costPerTrip:'บาท/เที่ยว'
};

// ===== STATE =====
let selectedVehicle = 'all';
let selectedDriver = 'all';
let selectedMetric = 'cost';
let selectedYear = 2569;
let mainChartType = 'line';
let chartMain, chartPie, chartCompare, chartEfficiency;

// ===== INIT =====
document.addEventListener('DOMContentLoaded', async () => {
  showToast('🔄 กำลังเชื่อมต่อ Supabase...', 'info');
  await fetchData();
  initFilters();
  initDate();
  initUpload();
  render();
  
  document.getElementById('vehicle-filter').addEventListener('change', e => { selectedVehicle = e.target.value; syncDriverFilter(); render(); });
  document.getElementById('driver-filter').addEventListener('change', e => { selectedDriver = e.target.value; syncVehicleFilter(); render(); });
  document.getElementById('metric-filter').addEventListener('change', e => { selectedMetric = e.target.value; render(); });
  document.getElementById('reset-btn').addEventListener('click', () => {
    selectedVehicle = 'all'; selectedDriver = 'all'; selectedMetric = 'cost';
    document.getElementById('vehicle-filter').value = 'all';
    document.getElementById('driver-filter').value = 'all';
    document.getElementById('metric-filter').value = 'cost';
    render();
  });
});

async function fetchData() {
  try {
    // 1. Fetch active vehicles
    const { data: vData, error: vError } = await sb
      .from('vehicles')
      .select('plate_number, driver_name, label')
      .eq('is_active', true)
      .order('plate_number');

    if (vError) throw vError;
    vehicles = vData.map(v => ({ plate: v.plate_number, driver: v.driver_name, label: v.label }));

    // 2. Fetch monthly data
    const { data: mData, error: mError } = await sb
      .from('v_monthly_detail')
      .select('*')
      .eq('year', selectedYear) 
      .order('month');

    if (mError) throw mError;
    
    // Update Dashboard Title
    document.title = `Dashboard ขนส่ง - สรุปยอดเติมน้ำมันประจำปี ${selectedYear}`;
    document.querySelector('header h1').textContent = 'Transport Dashboard';
    document.querySelector('header p').textContent = `สรุปยอดการเติมน้ำมัน ประจำปี ${selectedYear}`;

    // Initialize rawData structure
    rawData = vehicles.map(() => new Array(12).fill(null));

    // Map DB rows to our rawData structure
    mData.forEach(row => {
      const vIdx = vehicles.findIndex(v => v.plate === row.plate_number);
      const mIdx = row.month - 1;
      if (vIdx !== -1 && mIdx >= 0 && mIdx < 12) {
        rawData[vIdx][mIdx] = {
          cost: parseFloat(row.fuel_cost),
          km: parseFloat(row.distance_km),
          liters: parseFloat(row.fuel_liters),
          trips: parseInt(row.trip_count),
          weight: parseFloat(row.weight_kg),
          costPerKg: parseFloat(row.cost_per_kg),
          costPerKm: parseFloat(row.cost_per_km),
          costPerLiter: parseFloat(row.cost_per_liter),
          costPerTrip: parseFloat(row.cost_per_trip)
        };
      }
    });
    
    showToast('✅ โหลดข้อมูลสำเร็จ', 'success');
  } catch (err) {
    console.error('Supabase Fetch Error Details:', err);
    const errorMsg = err.message || JSON.stringify(err);
    showToast(`❌ Database Error: ${errorMsg}`, 'error');
  }
}

function initDate() {
  const d = new Date();
  document.getElementById('header-date').textContent = d.toLocaleDateString('th-TH', { weekday:'long', year:'numeric', month:'long', day:'numeric' });
}

function initFilters() {
  const vf = document.getElementById('vehicle-filter');
  const df = document.getElementById('driver-filter');
  vehicles.forEach((v, i) => {
    vf.innerHTML += `<option value="${i}">🚛 ${v.label}</option>`;
    df.innerHTML += `<option value="${v.driver}">👤 ${v.driver}</option>`;
  });
}

function syncDriverFilter() {
  if (selectedVehicle !== 'all') {
    const v = vehicles[parseInt(selectedVehicle)];
    selectedDriver = v.driver;
    document.getElementById('driver-filter').value = v.driver;
  }
}
function syncVehicleFilter() {
  if (selectedDriver !== 'all') {
    const idx = vehicles.findIndex(v => v.driver === selectedDriver);
    if (idx >= 0) { selectedVehicle = String(idx); document.getElementById('vehicle-filter').value = String(idx); }
  } else { selectedVehicle = 'all'; document.getElementById('vehicle-filter').value = 'all'; }
}

// ===== HELPERS =====
function getActiveVehicleIndices() {
  if (selectedVehicle !== 'all') return [parseInt(selectedVehicle)];
  if (selectedDriver !== 'all') { const i = vehicles.findIndex(v => v.driver === selectedDriver); return i >= 0 ? [i] : []; }
  return vehicles.map((_, i) => i);
}

function fmt(n, dec = 0) {
  if (n == null || isNaN(n)) return '-';
  return n.toLocaleString('th-TH', { minimumFractionDigits: dec, maximumFractionDigits: dec });
}

function getVal(d, key) { return d ? (d[key] || 0) : 0; }

// ===== RENDER =====
function render() {
  const indices = getActiveVehicleIndices();
  renderKPIs(indices);
  renderMainChart(indices);
  renderPieChart(indices);
  renderCompareChart(indices);
  renderEfficiencyChart(indices);
  renderTable(indices);
}

function renderKPIs(indices) {
  let totalCost=0, totalKm=0, totalLiters=0, totalTrips=0, totalWeight=0;
  indices.forEach(vi => {
    rawData[vi].forEach(d => {
      if (!d) return;
      totalCost += d.cost; totalKm += d.km; totalLiters += d.liters;
      totalTrips += d.trips; totalWeight += d.weight;
    });
  });
  const avgKm = totalKm > 0 ? (totalCost / totalKm) : 0;
  const setKpi = (id, val) => {
    const el = document.getElementById(id);
    el.textContent = val;
    el.classList.remove('animate');
    void el.offsetWidth;
    el.classList.add('animate');
  };
  setKpi('kpi-cost-val', fmt(totalCost));
  setKpi('kpi-km-val', fmt(totalKm));
  setKpi('kpi-liters-val', fmt(totalLiters, 1));
  setKpi('kpi-trips-val', fmt(totalTrips));
  setKpi('kpi-weight-val', fmt(totalWeight));
  setKpi('kpi-avg-val', fmt(avgKm, 2));
}

// ===== CHARTS =====
function chartDefaults() {
  return {
    responsive: true, maintainAspectRatio: false,
    plugins: { legend: { labels: { color: '#94a3b8', font: { family: "'Noto Sans Thai','Inter',sans-serif", size: 12 }, usePointStyle: true, pointStyle: 'circle', padding: 16 } },
      tooltip: { backgroundColor: 'rgba(15,23,42,0.95)', titleColor: '#f1f5f9', bodyColor: '#e2e8f0', borderColor: 'rgba(99,102,241,0.3)', borderWidth: 1, padding: 12, cornerRadius: 8,
        titleFont: { family: "'Noto Sans Thai','Inter',sans-serif", weight: '600' },
        bodyFont: { family: "'Noto Sans Thai','Inter',sans-serif" },
        callbacks: { label: ctx => ` ${ctx.dataset.label}: ${fmt(ctx.parsed.y || ctx.parsed, 2)}` }
      }
    },
    scales: {
      x: { ticks: { color: '#64748b', font: { family: "'Noto Sans Thai','Inter',sans-serif", size: 11 } }, grid: { color: 'rgba(148,163,184,0.06)' } },
      y: { ticks: { color: '#64748b', font: { family: "'Noto Sans Thai','Inter',sans-serif", size: 11 }, callback: v => v.toLocaleString() }, grid: { color: 'rgba(148,163,184,0.06)' } }
    }
  };
}

function renderMainChart(indices) {
  const ctx = document.getElementById('chart-main').getContext('2d');
  if (chartMain) chartMain.destroy();
  const datasets = indices.map((vi, di) => {
    const data = rawData[vi].map(d => getVal(d, selectedMetric));
    const color = COLORS[vi % COLORS.length];
    return {
      label: vehicles[vi].label, data,
      borderColor: color, backgroundColor: mainChartType === 'bar' ? color + '99' : color + '22',
      pointBackgroundColor: color, pointBorderColor: color, pointRadius: 5, pointHoverRadius: 8,
      borderWidth: 2.5, tension: 0.4, fill: mainChartType === 'line'
    };
  });
  const opts = chartDefaults();
  opts.plugins.legend.display = indices.length > 1;
  opts.animation = { duration: 700, easing: 'easeOutQuart' };
  chartMain = new Chart(ctx, { type: mainChartType, data: { labels: MONTHS_SHORT, datasets }, options: opts });
  document.getElementById('chart-main-title').textContent = '📈 แนวโน้ม' + metricLabels[selectedMetric] + 'รายเดือน';
}

window.switchMainChart = function(type) {
  mainChartType = type;
  document.querySelectorAll('.chart-btn').forEach(b => b.classList.toggle('active', b.dataset.chartType === type));
  render();
};

function renderPieChart(indices) {
  const ctx = document.getElementById('chart-pie').getContext('2d');
  if (chartPie) chartPie.destroy();
  const totals = indices.map(vi => {
    let sum = 0;
    rawData[vi].forEach(d => { sum += getVal(d, selectedMetric); });
    return sum;
  });
  const labels = indices.map(vi => vehicles[vi].label);
  const colors = indices.map(vi => COLORS[vi % COLORS.length]);
  chartPie = new Chart(ctx, {
    type: 'doughnut',
    data: { labels, datasets: [{ data: totals, backgroundColor: colors, borderColor: '#0a0e1a', borderWidth: 3, hoverBorderWidth: 0 }] },
    options: {
      responsive: true, maintainAspectRatio: false, cutout: '55%',
      plugins: {
        legend: { position: 'bottom', labels: { color: '#94a3b8', font: { family: "'Noto Sans Thai','Inter',sans-serif", size: 11 }, usePointStyle: true, padding: 12 } },
        tooltip: { backgroundColor: 'rgba(15,23,42,0.95)', titleColor: '#f1f5f9', bodyColor: '#e2e8f0', borderColor: 'rgba(99,102,241,0.3)', borderWidth: 1, padding: 12, cornerRadius: 8,
          callbacks: { label: ctx => ` ${ctx.label}: ${fmt(ctx.parsed, 2)}` }
        }
      },
      animation: { animateRotate: true, duration: 800 }
    }
  });
  document.getElementById('chart-pie-title').textContent = '🍩 สัดส่วน' + metricLabels[selectedMetric];
}

function renderCompareChart(indices) {
  const ctx = document.getElementById('chart-compare').getContext('2d');
  if (chartCompare) chartCompare.destroy();
  const labels = indices.map(vi => vehicles[vi].driver);
  const totals = indices.map(vi => { let s = 0; rawData[vi].forEach(d => { s += getVal(d, selectedMetric); }); return s; });
  const colors = indices.map(vi => COLORS[vi % COLORS.length]);
  chartCompare = new Chart(ctx, {
    type: 'bar',
    data: { labels, datasets: [{ label: metricLabels[selectedMetric], data: totals, backgroundColor: colors.map(c => c + 'bb'), borderColor: colors, borderWidth: 2, borderRadius: 8, barPercentage: 0.6 }] },
    options: { ...chartDefaults(), indexAxis: 'y', plugins: { ...chartDefaults().plugins, legend: { display: false } }, animation: { duration: 700 } }
  });
  document.getElementById('chart-compare-title').textContent = '📊 เปรียบเทียบ' + metricLabels[selectedMetric];
}

function renderEfficiencyChart(indices) {
  const ctx = document.getElementById('chart-efficiency').getContext('2d');
  if (chartEfficiency) chartEfficiency.destroy();
  const datasets = indices.map(vi => {
    const data = rawData[vi].map(d => getVal(d, 'costPerTrip'));
    return { label: vehicles[vi].driver, data, borderColor: COLORS[vi], backgroundColor: COLORS[vi] + '22', pointRadius: 4, borderWidth: 2, tension: 0.4, fill: false };
  });
  const opts = chartDefaults();
  opts.plugins.legend.display = indices.length > 1;
  opts.animation = { duration: 700 };
  chartEfficiency = new Chart(ctx, { type: 'line', data: { labels: MONTHS_SHORT, datasets }, options: opts });
}

// ===== TABLE =====
function renderTable(indices) {
  const thead = document.getElementById('table-head');
  const tbody = document.getElementById('table-body');
  const tfoot = document.getElementById('table-foot');
  thead.innerHTML = '<th>เดือน</th>';
  indices.forEach(vi => { thead.innerHTML += `<th>${vehicles[vi].label}</th>`; });
  if (indices.length > 1) thead.innerHTML += '<th>รวม</th>';

  tbody.innerHTML = '';
  const colTotals = new Array(indices.length).fill(0);
  let grandTotal = 0;
  const activeMonths = [];

  for (let m = 0; m < 12; m++) {
    const vals = indices.map(vi => getVal(rawData[vi][m], selectedMetric));
    const hasData = vals.some(v => v > 0);
    if (!hasData) continue;
    activeMonths.push(m);
    let rowSum = 0;
    let tr = `<td>${MONTHS[m]}</td>`;
    vals.forEach((v, i) => { colTotals[i] += v; rowSum += v; tr += `<td>${v > 0 ? fmt(v, 2) : '-'}</td>`; });
    grandTotal += rowSum;
    if (indices.length > 1) tr += `<td style="font-weight:600;color:#fbbf24">${fmt(rowSum, 2)}</td>`;
    tbody.innerHTML += `<tr>${tr}</tr>`;
  }

  tfoot.innerHTML = '';
  if (activeMonths.length > 0) {
    let ft = '<td>รวมทั้งหมด</td>';
    colTotals.forEach(t => { ft += `<td>${fmt(t, 2)}</td>`; });
    if (indices.length > 1) ft += `<td>${fmt(grandTotal, 2)}</td>`;
    tfoot.innerHTML = `<tr>${ft}</tr>`;
  }
}

// ===== CSV UPLOAD =====
function initUpload() {
  const fileInput = document.getElementById('csv-file-input');
  const uploadBar = document.querySelector('.upload-bar');
  const dropOverlay = document.getElementById('drop-overlay');

  uploadBar.addEventListener('click', (e) => {
    if (e.target.closest('.upload-btn')) return;
    fileInput.click();
  });

  fileInput.addEventListener('change', (e) => {
    if (e.target.files.length > 0) handleFile(e.target.files[0]);
    e.target.value = '';
  });

  let dragCounter = 0;
  document.addEventListener('dragenter', (e) => {
    e.preventDefault();
    dragCounter++;
    dropOverlay.classList.add('active');
  });
  document.addEventListener('dragleave', (e) => {
    e.preventDefault();
    dragCounter--;
    if (dragCounter <= 0) { dragCounter = 0; dropOverlay.classList.remove('active'); }
  });
  document.addEventListener('dragover', (e) => e.preventDefault());
  document.addEventListener('drop', (e) => {
    e.preventDefault();
    dragCounter = 0;
    dropOverlay.classList.remove('active');
    const files = e.dataTransfer.files;
    if (files.length > 0) {
      if (files[0].name.endsWith('.csv')) handleFile(files[0]);
      else showToast('กรุณาเลือกไฟล์ .csv เท่านั้น', 'error');
    }
  });
}

function handleFile(file) {
  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      parseCSV(e.target.result);
      showToast(`✅ อัปโหลดสำเร็จ: ${file.name} (${vehicles.length} คัน)`, 'success');
      setUploadBarState('success', `✅ ${file.name}`);
    } catch (err) {
      console.error('CSV Parse Error:', err);
      showToast('❌ ไม่สามารถอ่านไฟล์ได้: ' + err.message, 'error');
      setUploadBarState('error', '❌ อ่านไฟล์ไม่สำเร็จ');
    }
  };
  reader.readAsText(file, 'UTF-8');
}

async function parseCSV(text) {
  function parseRow(line) {
    const result = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') { inQuotes = !inQuotes; }
      else if (ch === ',' && !inQuotes) { result.push(current.trim()); current = ''; }
      else { current += ch; }
    }
    result.push(current.trim());
    return result;
  }

  const lines = text.split(/\r?\n/).filter(l => l.trim());
  if (lines.length < 4) throw new Error('ไฟล์มีข้อมูลไม่เพียงพอ (ต้องมีอย่างน้อย 4 แถว)');

  const headerRow = parseRow(lines[1]);
  const subHeaderRow = parseRow(lines[2]);

  const dataStartCols = [];
  for (let c = 1; c < subHeaderRow.length; c++) {
    if (subHeaderRow[c].trim() === 'บาท') {
      dataStartCols.push(c);
    }
  }

  const vehiclePattern = /([\d\u0E01-\u0E59a-zA-Z\-]+)\s*\(([^)]+)\)/;
  const vehicleInfos = [];
  for (let c = 1; c < headerRow.length; c++) {
    const match = headerRow[c].match(vehiclePattern);
    if (match) {
      vehicleInfos.push({ plate: match[1], driver: match[2], label: `${match[1]} (${match[2]})` });
    }
  }

  const numVehicles = Math.min(
    dataStartCols.length || Infinity,
    vehicleInfos.length || Infinity
  );
  if (numVehicles === 0 || numVehicles === Infinity) throw new Error('ไม่พบข้อมูลรถในไฟล์ CSV');

  const uploadVehicles = vehicleInfos.slice(0, numVehicles);
  const uploadStartCols = dataStartCols.slice(0, numVehicles);

  const monthNames = ['มกราคม','กุมภาพันธ์','มีนาคม','เมษายน','พฤษภาคม','มิถุนายน','กรกฎาคม','สิงหาคม','กันยายน','ตุลาคม','พฤศจิกายน','ธันวาคม'];
  
  showToast('📤 กำลังบันทึกลง Supabase...', 'info');
  
  // Extract year from first line (e.g., "สรุปยอดการเติมน้ำมัน (บาท) ประจำปี 2569")
  let currentYear = 2569;
  const yearMatch = lines[0].match(/\d{4}/);
  if (yearMatch) {
    currentYear = parseInt(yearMatch[0]);
    selectedYear = currentYear; // Update global state to show this year after upload
    console.log(`Detected Year: ${currentYear}`);
  }

  for (let r = 3; r < lines.length; r++) {
    const row = parseRow(lines[r]);
    if (!row[0]) continue;
    const monthIdx = monthNames.indexOf(row[0].trim());
    if (monthIdx < 0) continue;

    for (let vi = 0; vi < numVehicles; vi++) {
      const sc = uploadStartCols[vi];
      const plate = uploadVehicles[vi].plate;
      const driver = uploadVehicles[vi].driver;

      // 1. Check if vehicle exists, if not, create it first
      let vIdx = vehicles.findIndex(v => v.plate === plate);
      if (vIdx === -1) {
        console.log(`Creating new vehicle: ${plate}`);
        const { data: newV, error: vErr } = await sb
          .from('vehicles')
          .insert([{ plate_number: plate, driver_name: driver }])
          .select()
          .single();
        
        if (vErr) throw new Error(`สร้างรถทะเบียน ${plate} ไม่สำเร็จ: ${vErr.message}`);
        
        // Add to local list to avoid re-creating
        vehicles.push({ plate: newV.plate_number, driver: newV.driver_name, label: newV.label });
      }

      const parseNum = (idx) => {
        if (idx >= row.length) return 0;
        let v = row[idx];
        if (!v || v === '-' || v.trim() === '-' || v.trim() === '') return 0;
        v = v.replace(/,/g, '').trim();
        const n = parseFloat(v);
        return isNaN(n) ? 0 : n;
      };

      const record = {
        p_plate_number: plate,
        p_year: currentYear,
        p_month: monthIdx + 1,
        p_fuel_cost: parseNum(sc),
        p_distance_km: parseNum(sc + 1),
        p_fuel_liters: parseNum(sc + 2),
        p_trip_count: parseInt(parseNum(sc + 3)),
        p_weight_kg: parseNum(sc + 4),
        p_cost_per_kg: parseNum(sc + 5),
        p_cost_per_km: parseNum(sc + 6),
        p_cost_per_liter: parseNum(sc + 7),
        p_cost_per_trip: parseNum(sc + 8)
      };

      // 2. Only upsert fuel record if there's actual data
      if (record.p_fuel_cost > 0 || record.p_distance_km > 0) {
        const { error } = await sb.rpc('upsert_fuel_record', record);
        if (error) {
          console.error(`Error uploading ${plate} month ${monthIdx+1}:`, error);
          throw new Error(`บันทึกข้อมูลรถ ${plate} ไม่สำเร็จ: ${error.message}`);
        }
      }
    }
  }

  // Reload data from Supabase to refresh dashboard
  await fetchData();
  rebuildFilters();
  render();
}

function rebuildFilters() {
  const vf = document.getElementById('vehicle-filter');
  const df = document.getElementById('driver-filter');
  vf.innerHTML = '<option value="all">🚛 รถทุกคัน</option>';
  df.innerHTML = '<option value="all">👤 คนขับทุกคน</option>';
  vehicles.forEach((v, i) => {
    vf.innerHTML += `<option value="${i}">🚛 ${v.label}</option>`;
    df.innerHTML += `<option value="${v.driver}">👤 ${v.driver}</option>`;
  });
}

function setUploadBarState(state, msg) {
  const bar = document.querySelector('.upload-bar');
  const status = document.getElementById('upload-status');
  bar.classList.remove('success', 'error');
  if (state) bar.classList.add(state);
  status.textContent = msg || '';
  status.style.color = state === 'error' ? 'var(--accent-rose)' : 'var(--accent-emerald)';
  setTimeout(() => { bar.classList.remove('success', 'error'); }, 5000);
}

function showToast(msg, type) {
  const toast = document.getElementById('toast');
  toast.textContent = msg;
  toast.className = 'toast ' + type;
  requestAnimationFrame(() => { toast.classList.add('show'); });
  setTimeout(() => { toast.classList.remove('show'); }, 3500);
}
