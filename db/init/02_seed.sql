-- Minimal demo seed data for NTR
SET NAMES utf8mb4;

-- Users
INSERT INTO user_mst (user_id, name, email, password_hash)
VALUES
  ('u_demo', 'Demo User', 'demo@example.com', '$2b$10$demo_hash_replace_me')
ON DUPLICATE KEY UPDATE name=VALUES(name);

-- Industries (replace with your real master)
INSERT INTO industry_mst (industry_id, industry_name, display_order)
VALUES
  ('I001', '自動車', 1),
  ('I002', '電機・精密', 2),
  ('I003', '銀行', 3),
  ('I004', '小売', 4),
  ('I005', 'エネルギー', 5)
ON DUPLICATE KEY UPDATE industry_name=VALUES(industry_name), display_order=VALUES(display_order);

-- Scenario
INSERT INTO scenario_trn (scenario_id, user_id, scenario_name, start_ym, current_ym, initial_amount, monthly_amount)
VALUES
  ('s_demo', 'u_demo', 'デモシナリオ', '201005', '201005', 1000000, 50000)
ON DUPLICATE KEY UPDATE scenario_name=VALUES(scenario_name), current_ym=VALUES(current_ym);

-- Target industries for scenario
INSERT INTO scenario_industry_trn (scenario_id, industry_id)
VALUES
  ('s_demo','I001'),
  ('s_demo','I002'),
  ('s_demo','I003'),
  ('s_demo','I004'),
  ('s_demo','I005')
ON DUPLICATE KEY UPDATE created_at=created_at;

-- Stock price index (monthly)
INSERT INTO stock_price_monthly_mst (ym, industry_id, price_index)
VALUES
  ('201005','I001', 100.0000),
  ('201005','I002', 100.0000),
  ('201005','I003', 100.0000),
  ('201005','I004', 100.0000),
  ('201005','I005', 100.0000),
  ('201006','I001', 101.2000),
  ('201006','I002',  99.5000),
  ('201006','I003',  98.9000),
  ('201006','I004', 102.3000),
  ('201006','I005', 103.1000)
ON DUPLICATE KEY UPDATE price_index=VALUES(price_index);

-- Current holdings (start with none)
INSERT INTO portfolio_snapshot_trn (scenario_id, ym, cash_balance, total_value)
VALUES ('s_demo','201005', 1000000, 1000000)
ON DUPLICATE KEY UPDATE cash_balance=VALUES(cash_balance), total_value=VALUES(total_value);

-- Save state
INSERT INTO scenario_save_state_trn (user_id, scenario_id, last_play_ym, last_total_value)
VALUES ('u_demo','s_demo','201005',1000000)
ON DUPLICATE KEY UPDATE last_play_ym=VALUES(last_play_ym), last_total_value=VALUES(last_total_value);
