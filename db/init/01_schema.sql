-- NTR MySQL schema (News is NOT persisted)
-- Character set: utf8mb4

SET NAMES utf8mb4;
SET time_zone = '+00:00';

-- ---------------------------
-- Master tables
-- ---------------------------

CREATE TABLE IF NOT EXISTS user_mst (
  user_id        VARCHAR(64)  NOT NULL,
  name           VARCHAR(100) NOT NULL,
  email          VARCHAR(255) NOT NULL,
  password_hash  VARCHAR(255) NOT NULL,
  created_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id),
  UNIQUE KEY uq_user_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS industry_mst (
  industry_id    VARCHAR(15)  NOT NULL,
  industry_name  VARCHAR(100) NOT NULL,
  display_order  INT          NOT NULL DEFAULT 0,
  created_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (industry_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS message_mst (
  message_code   VARCHAR(50)  NOT NULL,
  message_text   VARCHAR(255) NOT NULL,
  severity       VARCHAR(20)  NOT NULL,
  created_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (message_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Optional: topics shown in app (not news articles)
CREATE TABLE IF NOT EXISTS topic_trn (
  topic_id       VARCHAR(64)  NOT NULL,
  title          VARCHAR(200) NOT NULL,
  body           TEXT         NOT NULL,
  publish_from   DATETIME     NULL,
  publish_to     DATETIME     NULL,
  created_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (topic_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------------------------
-- Scenario / simulation tables
-- ---------------------------

CREATE TABLE IF NOT EXISTS scenario_trn (
  scenario_id     VARCHAR(64) NOT NULL,
  user_id         VARCHAR(64) NOT NULL,
  scenario_name   VARCHAR(120) NOT NULL,
  start_ym        CHAR(6)     NOT NULL,  -- YYYYMM
  current_ym      CHAR(6)     NOT NULL,  -- YYYYMM
  initial_amount  BIGINT      NOT NULL,
  monthly_amount  BIGINT      NOT NULL,
  created_at      DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (scenario_id),
  KEY idx_scenario_user (user_id),
  CONSTRAINT fk_scenario_user
    FOREIGN KEY (user_id) REFERENCES user_mst(user_id)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS scenario_save_state_trn (
  user_id        VARCHAR(64) NOT NULL,
  scenario_id    VARCHAR(64) NOT NULL,
  last_play_ym   CHAR(6)     NOT NULL,
  last_total_value BIGINT    NOT NULL,
  last_update_ts DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, scenario_id),
  KEY idx_save_state_scenario (scenario_id),
  CONSTRAINT fk_save_state_user
    FOREIGN KEY (user_id) REFERENCES user_mst(user_id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_save_state_scenario
    FOREIGN KEY (scenario_id) REFERENCES scenario_trn(scenario_id)
    ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS scenario_industry_trn (
  scenario_id   VARCHAR(64) NOT NULL,
  industry_id   VARCHAR(15) NOT NULL,
  created_at    DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (scenario_id, industry_id),
  CONSTRAINT fk_scenario_industry_scenario
    FOREIGN KEY (scenario_id) REFERENCES scenario_trn(scenario_id)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_scenario_industry_industry
    FOREIGN KEY (industry_id) REFERENCES industry_mst(industry_id)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS stock_price_monthly_mst (
  ym           CHAR(6)      NOT NULL,  -- YYYYMM
  industry_id  VARCHAR(15)  NOT NULL,
  price_index  DECIMAL(12,4) NOT NULL,
  created_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (ym, industry_id),
  KEY idx_stock_price_industry (industry_id),
  CONSTRAINT fk_stock_price_industry
    FOREIGN KEY (industry_id) REFERENCES industry_mst(industry_id)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS portfolio_holding_trn (
  scenario_id  VARCHAR(64) NOT NULL,
  ym           CHAR(6)     NOT NULL,
  industry_id  VARCHAR(15) NOT NULL,
  shares       INT         NOT NULL,
  PRIMARY KEY (scenario_id, ym, industry_id),
  KEY idx_holding_industry (industry_id),
  CONSTRAINT fk_holding_scenario
    FOREIGN KEY (scenario_id) REFERENCES scenario_trn(scenario_id)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_holding_industry
    FOREIGN KEY (industry_id) REFERENCES industry_mst(industry_id)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS portfolio_snapshot_trn (
  scenario_id   VARCHAR(64) NOT NULL,
  ym            CHAR(6)     NOT NULL,
  cash_balance  BIGINT      NOT NULL,
  total_value   BIGINT      NOT NULL,
  created_at    DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (scenario_id, ym),
  CONSTRAINT fk_snapshot_scenario
    FOREIGN KEY (scenario_id) REFERENCES scenario_trn(scenario_id)
    ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS order_trn (
  order_id            VARCHAR(64)  NOT NULL,
  scenario_id         VARCHAR(64)  NOT NULL,
  ym                  CHAR(6)      NOT NULL,
  industry_id         VARCHAR(15)  NOT NULL,
  shares              INT          NOT NULL,
  price_index_at_order DECIMAL(12,4) NOT NULL,
  created_at          DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (order_id),
  KEY idx_order_scenario_ym (scenario_id, ym),
  KEY idx_order_industry (industry_id),
  CONSTRAINT fk_order_scenario
    FOREIGN KEY (scenario_id) REFERENCES scenario_trn(scenario_id)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_order_industry
    FOREIGN KEY (industry_id) REFERENCES industry_mst(industry_id)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS simulation_result_trn (
  scenario_id  VARCHAR(64) NOT NULL,
  ym           CHAR(6)     NOT NULL,
  total_value  BIGINT      NOT NULL,
  principal    BIGINT      NOT NULL,
  profit_loss  BIGINT      NOT NULL,
  created_at   DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (scenario_id, ym),
  CONSTRAINT fk_result_scenario
    FOREIGN KEY (scenario_id) REFERENCES scenario_trn(scenario_id)
    ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
