package com.apollo.vehicle.exception;

/**
 * Thrown when no vehicle matches the requested VIN.
 */
public class VehicleNotFoundException extends RuntimeException {
    public VehicleNotFoundException(String vin) {
        super("Vehicle not found for VIN: " + vin);
    }
}
