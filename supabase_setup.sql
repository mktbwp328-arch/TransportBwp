-- ==========================================
-- SUPABASE SQL SETUP - ระบบขนส่ง Dashboard
-- รันทั้งหมดใน SQL Editor ครั้งเดียว
-- ==========================================

-- 1. ตาราง vehicles (ข้อมูลรถ)
CREATE TABLE vehicles (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    plate_number TEXT NOT NULL UNIQUE,
    driver_name TEXT NOT NULL,
    label TEXT GENERATED ALWAYS AS (plate_number || ' (' || driver_name || ')') STORED,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_vehicles_plate ON vehicles (plate_number);
CREATE INDEX idx_vehicles_driver ON vehicles (driver_name);

-- 2. ตาราง fuel_records (ข้อมูลเติมน้ำมันรายเดือน)
CREATE TABLE fuel_records (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    vehicle_id UUID NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
    year INT NOT NULL,
    month INT NOT NULL CHECK (month BETWEEN 1 AND 12),
    fuel_cost NUMERIC(12,2) DEFAULT 0,
    distance_km NUMERIC(10,2) DEFAULT 0,
    fuel_liters NUMERIC(10,3) DEFAULT 0,
    trip_count INT DEFAULT 0,
    weight_kg NUMERIC(12,2) DEFAULT 0,
    cost_per_kg NUMERIC(8,2) DEFAULT 0,
    cost_per_km NUMERIC(8,2) DEFAULT 0,
    cost_per_liter NUMERIC(8,2) DEFAULT 0,
    cost_per_trip NUMERIC(10,2) DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now(),
    UNIQUE (vehicle_id, year, month)
);

CREATE INDEX idx_fuel_vehicle ON fuel_records (vehicle_id);
CREATE INDEX idx_fuel_year_month ON fuel_records (year, month);
CREATE INDEX idx_fuel_vehicle_year ON fuel_records (vehicle_id, year);

-- 3. Trigger อัปเดต updated_at อัตโนมัติ
CREATE OR REPLACE FUNCTION update_modified_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER set_fuel_records_updated
    BEFORE UPDATE ON fuel_records
    FOR EACH ROW
    EXECUTE FUNCTION update_modified_column();

-- 4. View สรุปรายปี
CREATE OR REPLACE VIEW v_yearly_summary AS
SELECT
    v.id AS vehicle_id,
    v.plate_number,
    v.driver_name,
    v.label,
    fr.year,
    SUM(fr.fuel_cost) AS total_cost,
    SUM(fr.distance_km) AS total_km,
    SUM(fr.fuel_liters) AS total_liters,
    SUM(fr.trip_count) AS total_trips,
    SUM(fr.weight_kg) AS total_weight,
    ROUND(AVG(fr.cost_per_kg), 2) AS avg_cost_per_kg,
    ROUND(AVG(fr.cost_per_km), 2) AS avg_cost_per_km,
    ROUND(AVG(fr.cost_per_liter), 2) AS avg_cost_per_liter,
    ROUND(AVG(fr.cost_per_trip), 2) AS avg_cost_per_trip
FROM fuel_records fr
JOIN vehicles v ON v.id = fr.vehicle_id
WHERE fr.fuel_cost > 0
GROUP BY v.id, v.plate_number, v.driver_name, v.label, fr.year
ORDER BY fr.year, v.plate_number;

-- 5. View สรุปรายเดือน
CREATE OR REPLACE VIEW v_monthly_detail AS
SELECT
    v.id AS vehicle_id,
    v.plate_number,
    v.driver_name,
    v.label,
    fr.year,
    fr.month,
    fr.fuel_cost,
    fr.distance_km,
    fr.fuel_liters,
    fr.trip_count,
    fr.weight_kg,
    fr.cost_per_kg,
    fr.cost_per_km,
    fr.cost_per_liter,
    fr.cost_per_trip
FROM fuel_records fr
JOIN vehicles v ON v.id = fr.vehicle_id
ORDER BY fr.year, fr.month, v.plate_number;

-- 6. RLS (Row Level Security)
ALTER TABLE vehicles ENABLE ROW LEVEL SECURITY;
ALTER TABLE fuel_records ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow public read vehicles" ON vehicles FOR SELECT USING (true);
CREATE POLICY "Allow public read fuel_records" ON fuel_records FOR SELECT USING (true);
CREATE POLICY "Allow anon insert vehicles" ON vehicles FOR INSERT TO anon WITH CHECK (true);
CREATE POLICY "Allow anon update vehicles" ON vehicles FOR UPDATE TO anon USING (true);
CREATE POLICY "Allow anon delete vehicles" ON vehicles FOR DELETE TO anon USING (true);
CREATE POLICY "Allow anon insert fuel_records" ON fuel_records FOR INSERT TO anon WITH CHECK (true);
CREATE POLICY "Allow anon update fuel_records" ON fuel_records FOR UPDATE TO anon USING (true);
CREATE POLICY "Allow anon delete fuel_records" ON fuel_records FOR DELETE TO anon USING (true);

-- 7. Function: Upsert ข้อมูลเติมน้ำมัน
CREATE OR REPLACE FUNCTION upsert_fuel_record(
    p_plate_number TEXT,
    p_year INT,
    p_month INT,
    p_fuel_cost NUMERIC,
    p_distance_km NUMERIC,
    p_fuel_liters NUMERIC,
    p_trip_count INT,
    p_weight_kg NUMERIC,
    p_cost_per_kg NUMERIC,
    p_cost_per_km NUMERIC,
    p_cost_per_liter NUMERIC,
    p_cost_per_trip NUMERIC
) RETURNS void AS $$
DECLARE
    v_vehicle_id UUID;
BEGIN
    SELECT id INTO v_vehicle_id FROM vehicles WHERE plate_number = p_plate_number;
    IF v_vehicle_id IS NULL THEN
        RAISE EXCEPTION 'ไม่พบรถทะเบียน %', p_plate_number;
    END IF;
    INSERT INTO fuel_records (vehicle_id, year, month, fuel_cost, distance_km, fuel_liters, trip_count, weight_kg, cost_per_kg, cost_per_km, cost_per_liter, cost_per_trip)
    VALUES (v_vehicle_id, p_year, p_month, p_fuel_cost, p_distance_km, p_fuel_liters, p_trip_count, p_weight_kg, p_cost_per_kg, p_cost_per_km, p_cost_per_liter, p_cost_per_trip)
    ON CONFLICT (vehicle_id, year, month) DO UPDATE SET
        fuel_cost = EXCLUDED.fuel_cost, distance_km = EXCLUDED.distance_km, fuel_liters = EXCLUDED.fuel_liters,
        trip_count = EXCLUDED.trip_count, weight_kg = EXCLUDED.weight_kg, cost_per_kg = EXCLUDED.cost_per_kg,
        cost_per_km = EXCLUDED.cost_per_km, cost_per_liter = EXCLUDED.cost_per_liter, cost_per_trip = EXCLUDED.cost_per_trip;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 8. Insert ข้อมูลเริ่มต้น (รถ 7 คัน)
INSERT INTO vehicles (plate_number, driver_name) VALUES
    ('84-0450', 'เดชณรงค์'),
    ('84-1908', 'อาทิตย์'),
    ('83-4582', 'ปณิธาน'),
    ('83-7362', 'เอกชัย'),
    ('1ฒม-2089', 'กฤษดา'),
    ('3ฒจ-1864', 'ปริญญา'),
    ('4ฒฆ-6131', 'ชัยณรงค์');

-- 9. Insert ข้อมูลเติมน้ำมัน (ม.ค. - พ.ค. 2569)
INSERT INTO fuel_records (vehicle_id, year, month, fuel_cost, distance_km, fuel_liters, trip_count, weight_kg, cost_per_kg, cost_per_km, cost_per_liter, cost_per_trip)
SELECT v.id, d.year, d.month, d.fuel_cost, d.distance_km, d.fuel_liters, d.trip_count, d.weight_kg, d.cost_per_kg, d.cost_per_km, d.cost_per_liter, d.cost_per_trip
FROM (VALUES
    ('84-0450', 2569, 1, 35150.00, 5638.00, 1165.140, 26, 107825.17, 0.33, 6.23, 30.17, 1351.92),
    ('84-0450', 2569, 2, 39869.98, 6040.00, 1323.760, 28, 154156.41, 0.26, 6.60, 30.12, 1423.93),
    ('84-0450', 2569, 3, 39909.85, 4935.00, 1223.660, 22, 123985.74, 0.32, 8.09, 32.62, 1814.08),
    ('84-0450', 2569, 4, 44900.01, 5568.00, 1005.460, 29, 182387.53, 0.25, 8.06, 44.66, 1548.28),
    ('84-0450', 2569, 5, 12099.98, 0.00, 0.000, 0, 0.00, 0.00, 0.00, 0.00, 0.00),
    ('84-1908', 2569, 1, 42725.62, 7304.00, 1413.990, 33, 122609.17, 0.35, 5.85, 30.22, 1294.72),
    ('84-1908', 2569, 2, 31500.00, 5620.00, 1047.750, 27, 117575.69, 0.27, 5.60, 30.06, 1166.67),
    ('84-1908', 2569, 3, 43150.06, 6913.00, 1338.980, 30, 116309.22, 0.37, 6.24, 32.23, 1438.34),
    ('84-1908', 2569, 4, 49939.76, 5991.00, 1144.730, 29, 113044.88, 0.44, 8.34, 43.63, 1722.06),
    ('83-4582', 2569, 1, 29766.29, 4711.00, 986.840, 24, 107869.36, 0.28, 6.32, 30.16, 1240.26),
    ('83-4582', 2569, 2, 29529.88, 5359.00, 982.300, 23, 92041.15, 0.32, 5.51, 30.06, 1283.91),
    ('83-4582', 2569, 3, 38413.81, 6150.00, 1235.020, 30, 104164.57, 0.37, 6.25, 31.10, 1280.46),
    ('83-4582', 2569, 4, 54723.61, 6046.00, 1234.200, 32, 111304.13, 0.49, 9.05, 44.34, 1710.11),
    ('83-7362', 2569, 1, 25070.00, 5082.00, 830.013, 25, 59784.56, 0.42, 4.93, 30.20, 1002.80),
    ('83-7362', 2569, 2, 28120.10, 6392.00, 933.412, 29, 60088.18, 0.47, 4.40, 30.13, 969.66),
    ('83-7362', 2569, 3, 35509.91, 6736.00, 1104.350, 33, 85976.14, 0.41, 5.27, 32.15, 1076.06),
    ('83-7362', 2569, 4, 44980.20, 6163.00, 1031.170, 32, 114394.77, 0.39, 7.30, 43.62, 1405.63),
    ('83-7362', 2569, 5, 2769.99, 0.00, 0.000, 0, 0.00, 0.00, 0.00, 0.00, 0.00),
    ('1ฒม-2089', 2569, 1, 14593.13, 5339.00, 484.498, 36, 23713.48, 0.62, 2.73, 30.12, 405.36),
    ('1ฒม-2089', 2569, 2, 14047.23, 4537.00, 467.250, 29, 25188.03, 0.56, 3.10, 30.06, 484.39),
    ('1ฒม-2089', 2569, 3, 19110.29, 5683.00, 594.235, 35, 30766.20, 0.62, 3.36, 32.16, 546.01),
    ('1ฒม-2089', 2569, 4, 22049.93, 5543.00, 493.771, 33, 23757.23, 0.93, 3.98, 44.66, 668.18),
    ('3ฒจ-1864', 2569, 1, 20370.35, 6499.00, 675.076, 33, 26056.76, 1.28, 3.13, 30.17, 617.28),
    ('3ฒจ-1864', 2569, 2, 16369.60, 4158.00, 544.556, 28, 27663.50, 1.69, 3.94, 30.06, 584.63),
    ('3ฒจ-1864', 2569, 3, 18320.01, 5562.00, 575.087, 33, 27136.11, 1.48, 3.29, 31.86, 555.15),
    ('3ฒจ-1864', 2569, 4, 26495.15, 5077.00, 601.959, 29, 35762.43, 1.35, 5.22, 44.01, 913.63),
    ('4ฒฆ-6131', 2569, 1, 9380.01, 3014.00, 311.967, 22, 15375.27, 0.61, 3.11, 30.07, 426.36),
    ('4ฒฆ-6131', 2569, 2, 10920.06, 3435.00, 363.463, 24, 18267.06, 0.60, 3.18, 30.04, 455.00),
    ('4ฒฆ-6131', 2569, 3, 15550.06, 4559.00, 492.783, 29, 22187.70, 0.70, 3.41, 31.56, 536.21),
    ('4ฒฆ-6131', 2569, 4, 21439.98, 4283.00, 495.591, 26, 24899.59, 0.86, 5.01, 43.26, 824.61)
) AS d(plate, year, month, fuel_cost, distance_km, fuel_liters, trip_count, weight_kg, cost_per_kg, cost_per_km, cost_per_liter, cost_per_trip)
JOIN vehicles v ON v.plate_number = d.plate;

-- ==========================================
-- เสร็จ! ตรวจสอบผลลัพธ์:
-- ==========================================
-- SELECT * FROM vehicles;
-- SELECT * FROM v_monthly_detail WHERE year = 2569;
-- SELECT * FROM v_yearly_summary WHERE year = 2569;
