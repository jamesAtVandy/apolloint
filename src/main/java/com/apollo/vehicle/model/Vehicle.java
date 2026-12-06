package com.apollo.vehicle.model;

import java.math.BigDecimal;
import java.util.UUID;

/**
 * Immutable domain representation of a Vehicle record persisted in the database.
 */
public record Vehicle(
        UUID id,
        String vin,
        String manufacturerName,
        String description,
        Integer horsePower,
        String modelName,
        Integer modelYear,
        BigDecimal purchasePrice,
        String fuelType
) {
}
