-- Vehicle table initialized on startup. Add new columns and DB-level CHECK constraints here,
-- then mirror them across Vehicle, VehicleRequest, VehicleResponse, and VehicleRepository.
CREATE TABLE IF NOT EXISTS vehicle (
    id UUID PRIMARY KEY,
    -- H2 VARCHAR_IGNORECASE enforces case-insensitive uniqueness + builds a B-Tree index.
    vin VARCHAR_IGNORECASE(17) NOT NULL UNIQUE,
    manufacturer_name VARCHAR(100) NOT NULL,
    description VARCHAR(500) NOT NULL,
    horse_power INTEGER NOT NULL CHECK (horse_power > 0),
    model_name VARCHAR(100) NOT NULL,
    model_year INTEGER NOT NULL CHECK (model_year >= 1886),
    -- Fixed-point DECIMAL avoids binary floating-point rounding drift on prices.
    purchase_price DECIMAL(12, 2) NOT NULL CHECK (purchase_price >= 0),
    fuel_type VARCHAR(50) NOT NULL
);
