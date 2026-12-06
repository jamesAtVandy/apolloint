package com.apollo.vehicle.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import com.apollo.vehicle.dto.VehicleRequest;
import com.apollo.vehicle.dto.VehicleResponse;
import com.apollo.vehicle.exception.DuplicateVinException;
import com.apollo.vehicle.exception.VehicleNotFoundException;
import com.apollo.vehicle.model.Vehicle;
import com.apollo.vehicle.repository.VehicleRepository;
import java.math.BigDecimal;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.dao.DuplicateKeyException;

@ExtendWith(MockitoExtension.class)
class VehicleServiceTest {

    @Mock private VehicleRepository repository;
    private VehicleService service;
    private final Vehicle existing = new Vehicle(UUID.randomUUID(), "VIN01", "BMW", "Sedan", 473,
            "M3", 2025, new BigDecimal("49999.90"), "Gasoline");

    @BeforeEach
    void setUp() {
        service = new VehicleService(repository);
    }

    private VehicleRequest request(String vin) {
        return new VehicleRequest(vin, "BMW", "Sedan", 473, "M3", 2025,
                new BigDecimal("49999.9"), "Gasoline");
    }

    @Test
    void createStoresCanonicalVinAndTwoDecimalPriceWithGeneratedId() {
        VehicleResponse response = service.createVehicle(request("  vin01  "));

        ArgumentCaptor<Vehicle> stored = ArgumentCaptor.forClass(Vehicle.class);
        verify(repository).insert(stored.capture());
        assertNotNull(stored.getValue().id());
        assertEquals("VIN01", stored.getValue().vin());
        assertEquals(new BigDecimal("49999.90"), stored.getValue().purchasePrice());
        assertEquals(VehicleResponse.from(stored.getValue()), response);
    }

    @Test
    void lookupUsesCanonicalVin() {
        when(repository.findByVin("VIN01")).thenReturn(Optional.of(existing));

        assertEquals(existing.id(), service.getVehicleByVin(" vin01 ").id());
    }

    @Test
    void lookupOfMissingVehicleFails() {
        assertThrows(VehicleNotFoundException.class, () -> service.getVehicleByVin("missing"));
        verify(repository).findByVin("MISSING");
    }

    @Test
    void updateOfMissingVehicleFails() {
        assertThrows(VehicleNotFoundException.class, () -> service.updateVehicle("missing", request("NEW")));
        verify(repository).findByVin("MISSING");
        verify(repository, never()).updateByVin(anyString(), any());
    }

    @Test
    void updateFailsIfOriginalRecordDisappearsDuringTheWrite() {
        when(repository.findByVin("VIN01")).thenReturn(Optional.of(existing));
        when(repository.updateByVin(eq("VIN01"), any())).thenReturn(0);

        assertThrows(VehicleNotFoundException.class, () -> service.updateVehicle("vin01", request("NEW")));
    }

    @Test
    void deleteOfMissingVehicleFails() {
        when(repository.deleteByVin("MISSING")).thenReturn(0);

        assertThrows(VehicleNotFoundException.class, () -> service.deleteVehicle(" missing "));
    }

    @Test
    void duplicateOnInsertReportsConflictingVin() {
        doThrow(new DuplicateKeyException("unique constraint")).when(repository).insert(any());

        DuplicateVinException error = assertThrows(DuplicateVinException.class,
                () -> service.createVehicle(request("vin01")));
        assertTrue(error.getMessage().contains("VIN01"));
    }

    @Test
    void duplicateOnUpdateReportsNewVin() {
        when(repository.findByVin("VIN01")).thenReturn(Optional.of(existing));
        when(repository.updateByVin(eq("VIN01"), any())).thenThrow(new DuplicateKeyException("unique constraint"));

        DuplicateVinException error = assertThrows(DuplicateVinException.class,
                () -> service.updateVehicle("vin01", request("taken")));
        assertTrue(error.getMessage().contains("TAKEN"));
    }
}
