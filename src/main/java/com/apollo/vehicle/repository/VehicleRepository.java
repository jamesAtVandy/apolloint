package com.apollo.vehicle.repository;

import com.apollo.vehicle.model.Vehicle;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

/**
 * Explicit SQL persistence layer backed by JdbcTemplate and parameterized queries ('?' placeholders
 * prevent SQL injection). When adding a new column, update BASE_SELECT, insert, updateByVin, and mapRow.
 */
@Repository
public class VehicleRepository {

    private static final String BASE_SELECT = """
            SELECT id, vin, manufacturer_name, description, horse_power,
                   model_name, model_year, purchase_price, fuel_type
            FROM vehicle
            """;

    private static final RowMapper<Vehicle> VEHICLE_ROW_MAPPER = VehicleRepository::mapRow;

    private final JdbcTemplate jdbcTemplate;

    public VehicleRepository(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public List<Vehicle> findAll() {
        String sql = BASE_SELECT + " ORDER BY manufacturer_name ASC, model_name ASC, vin ASC";
        return jdbcTemplate.query(sql, VEHICLE_ROW_MAPPER);
    }

    public Optional<Vehicle> findByVin(String vin) {
        String sql = BASE_SELECT + " WHERE vin = ?";
        return jdbcTemplate.query(sql, VEHICLE_ROW_MAPPER, vin).stream().findFirst();
    }

    public void insert(Vehicle vehicle) {
        String sql = """
                INSERT INTO vehicle (
                    id, vin, manufacturer_name, description, horse_power,
                    model_name, model_year, purchase_price, fuel_type
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """;
        jdbcTemplate.update(
                sql,
                vehicle.id(),
                vehicle.vin(),
                vehicle.manufacturerName(),
                vehicle.description(),
                vehicle.horsePower(),
                vehicle.modelName(),
                vehicle.modelYear(),
                vehicle.purchasePrice(),
                vehicle.fuelType()
        );
    }

    public int updateByVin(String existingVin, Vehicle updated) {
        // A concurrent delete and re-registration can reuse the VIN with a different ID.
        String sql = """
                UPDATE vehicle
                SET vin = ?,
                    manufacturer_name = ?,
                    description = ?,
                    horse_power = ?,
                    model_name = ?,
                    model_year = ?,
                    purchase_price = ?,
                    fuel_type = ?
                WHERE vin = ? AND id = ?
                """;
        return jdbcTemplate.update(
                sql,
                updated.vin(),
                updated.manufacturerName(),
                updated.description(),
                updated.horsePower(),
                updated.modelName(),
                updated.modelYear(),
                updated.purchasePrice(),
                updated.fuelType(),
                existingVin,
                updated.id()
        );
    }

    public int deleteByVin(String vin) {
        return jdbcTemplate.update("DELETE FROM vehicle WHERE vin = ?", vin);
    }

    public void ping() {
        jdbcTemplate.queryForObject("SELECT 1", Integer.class);
    }

    private static Vehicle mapRow(ResultSet rs, int rowNum) throws SQLException {
        return new Vehicle(
                rs.getObject("id", UUID.class),
                rs.getString("vin"),
                rs.getString("manufacturer_name"),
                rs.getString("description"),
                rs.getInt("horse_power"),
                rs.getString("model_name"),
                rs.getInt("model_year"),
                rs.getBigDecimal("purchase_price"),
                rs.getString("fuel_type")
        );
    }
}
