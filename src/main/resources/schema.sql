CREATE TABLE IF NOT EXISTS vehicle (
    id UUID PRIMARY KEY,
    vin VARCHAR_IGNORECASE(17) NOT NULL UNIQUE,
    manufacturer_name VARCHAR(100) NOT NULL,
    description VARCHAR(500) NOT NULL,
    horse_power INTEGER NOT NULL CHECK (horse_power > 0),
    model_name VARCHAR(100) NOT NULL,
    model_year INTEGER NOT NULL CHECK (model_year >= 1886),
    purchase_price DECIMAL(12, 2) NOT NULL CHECK (purchase_price >= 0),
    fuel_type VARCHAR(50) NOT NULL
);
