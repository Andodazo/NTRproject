-- NTR MySQL schema (News is NOT persisted)
-- Character set: utf8mb4

SET NAMES utf8mb4;
SET time_zone = '+00:00';

-- ---------------------------
-- Master tables
-- ---------------------------


CREATE TABLE IF NOT EXISTS industry_mst (
  industry_id    INT(10)      NOT NULL,
  industry_name  VARCHAR(15)  NOT NULL,
  PRIMARY KEY (industry_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------------------------
-- Scenario / simulation tables
-- ---------------------------

CREATE TABLE IF NOT EXISTS scenario_trn (
  scenario_id     INT           NOT NULL,
  user_id         INT(20)       NOT NULL,
  years_start     CHAR(6)       NOT NULL,  -- YYYYMM
  initial_investment  INT       NOT NULL,
  monthly_savings_amount  INT   NOT NULL,
  PRIMARY KEY (scenario_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;


CREATE TABLE IF NOT EXISTS stock_price_monthly_mst (
  years        CHAR(6)        NOT NULL,  -- YYYYMM
  industry_id  INT(10)        NOT NULL,
  stock_price  DECIMAL(12,4)  NOT NULL,
  rate_change  DECIMAL(9,6)   NOT NULL,
  PRIMARY KEY (years, industry_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;



CREATE TABLE IF NOT EXISTS user_log_trn (
  industry_id    INT(10)      NOT NULL,
  user_id        INT(20)      NOT NULL,
  scenario_id    INT          NOT NULL,
  years          CHAR(6)      NOT NULL,
  number_shares  BIGINT       NOT NULL,
  PRIMARY KEY (user_id, scenario_id, industry_id, years)
)ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;