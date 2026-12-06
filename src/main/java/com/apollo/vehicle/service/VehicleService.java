package com.apollo.vehicle.service;

import com.apollo.vehicle.dto.VehicleRequest;
import com.apollo.vehicle.dto.VehicleResponse;
import com.apollo.vehicle.exception.DuplicateVinException;
import com.apollo.vehicle.exception.VehicleNotFoundException;
import com.apollo.vehicle.model.Vehicle;
import com.apollo.vehicle.repository.VehicleRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Business logic for Vehicle CRUD operations, VIN canonicalization, and currency scale normalization.
 */
@Service
public class VehicleService {

    private final VehicleRepository repository;

    public VehicleService(VehicleRepository repository) {
        this.repository = repository;
    }

    public List<VehicleResponse> getAllVehicles() {
        return repository.findAll().stream()
                .map(VehicleResponse::from)
                .toList();
    }

    public VehicleResponse getVehicleByVin(String vin) {
        String canonicalVin = normalizeVin(vin);
        Vehicle found = repository.findByVin(canonicalVin)
                .orElseThrow(() -> new VehicleNotFoundException(canonicalVin));
        return VehicleResponse.from(found);
    }

    @Transactional
    public VehicleResponse createVehicle(VehicleRequest request) {
        String canonicalVin = normalizeVin(request.vin());
        Vehicle toCreate = new Vehicle(
                UUID.randomUUID(),
                canonicalVin,
                request.manufacturerName(),
                request.description(),
                request.horsePower(),
                request.modelName(),
                request.modelYear(),
                normalizePrice(request.purchasePrice()),
                request.fuelType()
        );

        try {
            // Rely on the DB unique constraint rather than a pre-check to avoid TOCTOU race conditions.
            repository.insert(toCreate);
        } catch (DuplicateKeyException ex) {
            throw new DuplicateVinException(canonicalVin);
        }
        return VehicleResponse.from(toCreate);
    }

    @Transactional
    public VehicleResponse updateVehicle(String targetVin, VehicleRequest request) {
        String lookupVin = normalizeVin(targetVin);
        Vehicle existing = repository.findByVin(lookupVin)
                .orElseThrow(() -> new VehicleNotFoundException(lookupVin));

        // Preserve the system-assigned UUID even when a PUT request corrects/renames the VIN.
        String updatedVin = normalizeVin(request.vin());
        Vehicle updated = new Vehicle(
                existing.id(),
                updatedVin,
                request.manufacturerName(),
                request.description(),
                request.horsePower(),
                request.modelName(),
                request.modelYear(),
                normalizePrice(request.purchasePrice()),
                request.fuelType()
        );

        try {
            int rows = repository.updateByVin(lookupVin, updated);
            if (rows == 0) {
                throw new VehicleNotFoundException(lookupVin);
            }
        } catch (DuplicateKeyException ex) {
            throw new DuplicateVinException(updatedVin);
        }
        return VehicleResponse.from(updated);
    }

    @Transactional
    public void deleteVehicle(String vin) {
        String canonicalVin = normalizeVin(vin);
        int rows = repository.deleteByVin(canonicalVin);
        if (rows == 0) {
            throw new VehicleNotFoundException(canonicalVin);
        }
    }

    /** Canonicalizes VINs to trimmed uppercase so Java-side lookups match DB values consistently. */
    public static String normalizeVin(String vin) {
        return vin == null ? "" : vin.trim().toUpperCase(Locale.ROOT);
    }

    /** Normalizes prices to 2 decimal places using banker/financial HALF_UP rounding. */
    public static BigDecimal normalizePrice(BigDecimal price) {
        return price.setScale(2, RoundingMode.HALF_UP);
    }
}
