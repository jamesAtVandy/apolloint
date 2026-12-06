package com.apollo.vehicle.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;

/**
 * Request payload for creating or updating a Vehicle.
 * Separating input DTO from persistence model ensures clients cannot supply or overwrite system-assigned IDs.
 */
public record VehicleRequest(
        @NotBlank(message = "vin is required")
        @Size(min = 1, max = 17, message = "vin must be between 1 and 17 characters")
        @Pattern(regexp = "^[A-Za-z0-9]+$", message = "vin must contain only alphanumeric characters")
        String vin,

        @NotBlank(message = "manufacturerName is required")
        @Size(max = 100, message = "manufacturerName must be at most 100 characters")
        String manufacturerName,

        @NotBlank(message = "description is required")
        @Size(max = 500, message = "description must be at most 500 characters")
        String description,

        @NotNull(message = "horsePower is required")
        @Positive(message = "horsePower must be greater than 0")
        @Max(value = 5000, message = "horsePower must be 5000 or less")
        Integer horsePower,

        @NotBlank(message = "modelName is required")
        @Size(max = 100, message = "modelName must be at most 100 characters")
        String modelName,

        @NotNull(message = "modelYear is required")
        @Min(value = 1886, message = "modelYear must be 1886 or later")
        @Max(value = 2100, message = "modelYear must be 2100 or earlier")
        Integer modelYear,

        @NotNull(message = "purchasePrice is required")
        @DecimalMin(value = "0.00", inclusive = true, message = "purchasePrice must be 0.00 or greater")
        @Digits(integer = 10, fraction = 2, message = "purchasePrice must have at most 10 integer digits and 2 decimal places")
        BigDecimal purchasePrice,

        @NotBlank(message = "fuelType is required")
        @Size(max = 50, message = "fuelType must be at most 50 characters")
        String fuelType
) {
    /**
     * Trims string attributes before Bean Validation runs so whitespace-only values are rejected cleanly.
     */
    public VehicleRequest {
        vin = trimOrNull(vin);
        manufacturerName = trimOrNull(manufacturerName);
        description = trimOrNull(description);
        modelName = trimOrNull(modelName);
        fuelType = trimOrNull(fuelType);
    }

    private static String trimOrNull(String value) {
        return value == null ? null : value.trim();
    }
}
