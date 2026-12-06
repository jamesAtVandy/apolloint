package com.apollo.vehicle.dto;

import com.apollo.vehicle.model.Vehicle;
import java.math.BigDecimal;
import java.util.UUID;

/**
 * JSON response representation of a Vehicle, including its system-assigned unique identifier.
 */
public record VehicleResponse(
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
    public static VehicleResponse from(Vehicle vehicle) {
        return new VehicleResponse(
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
}
