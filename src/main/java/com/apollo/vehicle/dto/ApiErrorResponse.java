package com.apollo.vehicle.dto;

import java.time.Instant;
import java.util.List;

/**
 * Standard JSON error envelope returned for 400, 404, 409, 422, and 500 responses.
 */
public record ApiErrorResponse(
        Instant timestamp,
        int status,
        String error,
        String message,
        String path,
        List<FieldValidationError> errors
) {
    public record FieldValidationError(String field, String message) {
    }
}
