package com.apollo.vehicle.exception;

/**
 * Thrown when attempting to persist a VIN that already exists (case-insensitively).
 */
public class DuplicateVinException extends RuntimeException {
    public DuplicateVinException(String vin) {
        super("A vehicle already exists with VIN: " + vin);
    }
}
